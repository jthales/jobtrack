import { createEmptyData } from '../domain/op-context';
import { SyncConflictError } from './data-repository';
import { detectServer, EventSourceLike, ServerRepository } from './server.repository';

interface Call {
  url: string;
  init?: RequestInit;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Fake fetch answering from a queue of responses and recording each call. */
function fakeFetch(responses: (Response | Error)[]) {
  const calls: Call[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error('unexpected call');
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof fetch;
  return { fn, calls };
}

class FakeEventSource implements EventSourceLike {
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  closed = false;
  private listeners: ((event: MessageEvent<string>) => void)[] = [];

  addEventListener(_type: string, listener: (event: MessageEvent<string>) => void): void {
    this.listeners.push(listener);
  }

  emit(revision: number): void {
    for (const listener of this.listeners) {
      listener(new MessageEvent('revision', { data: JSON.stringify({ revision }) }));
    }
  }

  close(): void {
    this.closed = true;
  }
}

describe('ServerRepository', () => {
  const data = createEmptyData('2026-12-01T12:00:00.000Z');

  it('loads the data and remembers its revision', async () => {
    const { fn, calls } = fakeFetch([jsonResponse(200, { revision: 4, data })]);
    const repo = new ServerRepository(fn, '/api', null);

    expect(await repo.load()).toEqual(data);
    expect(repo.revision).toBe(4);
    expect(repo.backend).toBe('server');
    expect(calls[0].url).toBe('/api/data');
  });

  it('returns null for an empty database', async () => {
    const { fn } = fakeFetch([jsonResponse(200, { revision: 0, data: null })]);
    const repo = new ServerRepository(fn, '/api', null);
    expect(await repo.load()).toBeNull();
    expect(repo.revision).toBe(0);
  });

  it('saves with the base revision and keeps the new one', async () => {
    const { fn, calls } = fakeFetch([
      jsonResponse(200, { revision: 4, data }),
      jsonResponse(200, { revision: 5, savedAt: 'now' }),
    ]);
    const repo = new ServerRepository(fn, '/api', null);
    await repo.load();
    await repo.save(data);

    expect(calls[1].init?.method).toBe('PUT');
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({ baseRevision: 4, data });
    expect(repo.revision).toBe(5);
  });

  it('loads the revision first when saving without having loaded', async () => {
    const { fn, calls } = fakeFetch([
      jsonResponse(200, { revision: 9, data }),
      jsonResponse(200, { revision: 10 }),
    ]);
    const repo = new ServerRepository(fn, '/api', null);
    await repo.save(data);
    expect(JSON.parse(String(calls[1].init?.body)).baseRevision).toBe(9);
    expect(repo.revision).toBe(10);
  });

  it('raises a conflict with the current data when another browser saved first', async () => {
    const remote = { ...data, updatedAt: '2026-12-02T00:00:00.000Z' };
    const { fn } = fakeFetch([
      jsonResponse(200, { revision: 1, data }),
      jsonResponse(409, { revision: 2, data: remote }),
    ]);
    const repo = new ServerRepository(fn, '/api', null);
    await repo.load();

    const error = await repo.save(data).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SyncConflictError);
    expect((error as SyncConflictError).remote).toEqual(remote);
    expect(repo.revision).toBe(2);
  });

  it('explains when the server is not running', async () => {
    const offline = new ServerRepository(fakeFetch([new TypeError('fetch failed')]).fn, '/api');
    await expect(offline.load()).rejects.toThrow(/servidor está rodando/);
    // The dev-server proxy answers 502 when the database server is off.
    const proxied = new ServerRepository(fakeFetch([new Response('', { status: 502 })]).fn, '/api');
    await expect(proxied.load()).rejects.toThrow(/servidor está rodando/);
  });

  it('notifies changes from other browsers and re-syncs after reconnecting', async () => {
    const source = new FakeEventSource();
    const { fn } = fakeFetch([jsonResponse(200, { revision: 3, data })]);
    const repo = new ServerRepository(fn, '/api', () => source);
    await repo.load();
    const onChange = vi.fn();
    const stop = repo.watch(onChange);

    source.emit(3); // our own revision: nothing to do
    expect(onChange).not.toHaveBeenCalled();
    source.emit(4);
    expect(onChange).toHaveBeenCalledTimes(1);

    source.onopen?.(new Event('open')); // first connection: no re-sync
    expect(onChange).toHaveBeenCalledTimes(1);
    source.onerror?.(new Event('error'));
    source.onopen?.(new Event('open')); // reconnected
    expect(onChange).toHaveBeenCalledTimes(2);

    stop();
    expect(source.closed).toBe(true);
  });
});

describe('detectServer', () => {
  it('recognizes the JobTrack JSON database server', async () => {
    const { fn } = fakeFetch([
      jsonResponse(200, {
        app: 'jobtrack',
        file: 'C:\\jobtrack\\data\\jobtrack-db.json',
        revision: 2,
      }),
    ]);
    expect(await detectServer(fn)).toEqual({
      file: 'C:\\jobtrack\\data\\jobtrack-db.json',
      revision: 2,
    });
  });

  it('ignores static hosts that answer every path with the app page', async () => {
    const html = new Response('<!doctype html><title>JobTrack</title>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
    expect(await detectServer(fakeFetch([html]).fn)).toBeNull();
    expect(await detectServer(fakeFetch([jsonResponse(200, { app: 'other' })]).fn)).toBeNull();
    expect(await detectServer(fakeFetch([new TypeError('offline')]).fn)).toBeNull();
  });
});
