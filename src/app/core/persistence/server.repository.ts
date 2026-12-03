import { AppData } from '../models';
import { DataRepository, StorageBackend, SyncConflictError } from './data-repository';

export const SERVER_API_BASE = '/api';

/** What `GET /api/health` answers when the JobTrack JSON database server is running. */
export interface ServerInfo {
  /** Absolute path of the JSON file on the computer running the server. */
  file: string;
  revision: number;
}

interface DataResponse {
  revision: number;
  data: unknown | null;
}

type FetchFn = typeof fetch;

/** Minimal EventSource surface, so tests can provide a fake. */
export interface EventSourceLike {
  onopen: ((event: Event) => void) | null;
  onerror: ((event: Event) => void) | null;
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void;
  close(): void;
}
export type EventSourceFactory = (url: string) => EventSourceLike;

const UNREACHABLE =
  'Não foi possível conectar ao banco de dados JSON. Verifique se o servidor está rodando (npm start ou npm run app).';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asDataResponse(value: unknown): DataResponse {
  if (!isRecord(value) || typeof value['revision'] !== 'number' || !('data' in value)) {
    throw new Error('Resposta inesperada do banco de dados JSON.');
  }
  return { revision: value['revision'], data: value['data'] ?? null };
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body['error'] === 'string') return body['error'];
  } catch {
    /* not JSON */
  }
  return `Erro ${response.status} no banco de dados JSON.`;
}

function defaultEventSource(): EventSourceFactory | null {
  return typeof EventSource === 'undefined'
    ? null
    : (url) => new EventSource(url) as unknown as EventSourceLike;
}

/**
 * Checks whether the JobTrack JSON database server answers on this origin.
 * A static host (Vercel, Netlify...) answers `/api/health` with the SPA's
 * index.html, which is not JSON, so it is correctly reported as unavailable.
 */
export async function detectServer(
  fetchFn: FetchFn = fetch,
  base = SERVER_API_BASE,
  timeoutMs = 2000,
): Promise<ServerInfo | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(`${base}/health`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    if (!isRecord(body) || body['app'] !== 'jobtrack') return null;
    return {
      file: typeof body['file'] === 'string' ? body['file'] : '',
      revision: typeof body['revision'] === 'number' ? body['revision'] : 0,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Persists the dataset in the local JSON database server, shared by every
 * browser that opens the app through it. Writes carry the revision they were
 * based on; when another browser saved first the server answers 409 and
 * {@link SyncConflictError} lets the store merge both sides.
 */
export class ServerRepository extends DataRepository {
  readonly mode = 'local' as const;
  readonly label = 'Banco de dados JSON (servidor local)';
  readonly available = true;
  /** Revision of the data this browser last loaded or saved (`null` = unknown). */
  revision: number | null = null;

  constructor(
    private readonly fetchFn: FetchFn = (...args) => fetch(...args),
    private readonly base = SERVER_API_BASE,
    private readonly eventSourceFactory: EventSourceFactory | null = defaultEventSource(),
  ) {
    super();
  }

  override readonly backend: StorageBackend = 'server';

  async load(): Promise<unknown | null> {
    const result = await this.fetchData();
    this.revision = result.revision;
    return result.data;
  }

  async save(data: AppData): Promise<void> {
    if (this.revision === null) await this.load();
    const response = await this.request(`${this.base}/data`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseRevision: this.revision, data }),
    });
    if (response.status === 409) {
      const current = asDataResponse(await response.json());
      this.revision = current.revision;
      throw new SyncConflictError(current.data);
    }
    if (!response.ok) throw new Error(await errorMessage(response));
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body['revision'] === 'number') this.revision = body['revision'];
  }

  async clear(): Promise<void> {
    const response = await this.request(`${this.base}/data`, { method: 'DELETE' });
    if (!response.ok) throw new Error(await errorMessage(response));
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body['revision'] === 'number') this.revision = body['revision'];
  }

  /**
   * Live updates: the server pushes its revision after every change (and right
   * after each (re)connection, so changes made while offline are not missed).
   */
  override watch(onChange: () => void): () => void {
    if (!this.eventSourceFactory) return () => undefined;
    const source = this.eventSourceFactory(`${this.base}/events`);
    let lostConnection = false;
    source.onerror = () => {
      lostConnection = true;
    };
    source.onopen = () => {
      // Back online: re-sync (also retries changes that failed to save meanwhile).
      if (lostConnection) onChange();
      lostConnection = false;
    };
    source.addEventListener('revision', (event) => {
      try {
        const body: unknown = JSON.parse(event.data);
        if (isRecord(body) && body['revision'] !== this.revision) onChange();
      } catch {
        /* ignore malformed events */
      }
    });
    return () => source.close();
  }

  private async fetchData(): Promise<DataResponse> {
    const response = await this.request(`${this.base}/data`, { cache: 'no-store' });
    if (!response.ok) throw new Error(await errorMessage(response));
    try {
      return asDataResponse(await response.json());
    } catch (error) {
      throw error instanceof SyntaxError
        ? new Error('O banco de dados JSON respondeu com dados inválidos.')
        : error;
    }
  }

  private async request(url: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchFn(url, init);
    } catch {
      throw new Error(UNREACHABLE);
    }
    // The dev-server proxy answers 502/504 when the database server is not running.
    if ([502, 503, 504].includes(response.status)) throw new Error(UNREACHABLE);
    return response;
  }
}
