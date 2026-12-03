// @ts-check
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createJobtrackServer } from './jobtrack-server.mjs';

const dataset = (name) => ({
  schemaVersion: 4,
  applications: [],
  companies: [],
  contacts: [],
  settings: { candidateName: name },
});

/**
 * @param {number} port
 * @param {string} method
 * @param {string} path
 * @param {{ body?: unknown, headers?: Record<string, string> }} [options]
 * @returns {Promise<{ status: number, body: any }>}
 */
function call(port, method, path, options = {}) {
  return new Promise((done, fail) => {
    const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
    const req = request(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers,
        },
      },
      (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (text += chunk));
        res.on('end', () =>
          done({ status: res.statusCode ?? 0, body: text ? JSON.parse(text) : null }),
        );
      },
    );
    req.on('error', fail);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('jobtrack JSON database server', () => {
  /** @type {string} */
  let dir;
  /** @type {Awaited<ReturnType<typeof createJobtrackServer>>} */
  let srv;

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), 'jobtrack-test-'));
    srv = await createJobtrackServer({
      port: 0,
      host: '127.0.0.1',
      dbFile: join(dir, 'db.json'),
      staticDir: null,
      log: () => undefined,
    });
  });

  after(async () => {
    await srv.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('starts empty and identifies itself', async () => {
    const health = await call(srv.port, 'GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.app, 'jobtrack');
    const data = await call(srv.port, 'GET', '/api/data');
    assert.deepEqual(data.body, { revision: 0, savedAt: null, data: null });
  });

  it('saves to the JSON file and bumps the revision', async () => {
    const saved = await call(srv.port, 'PUT', '/api/data', {
      body: { baseRevision: 0, data: dataset('Ana') },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.revision, 1);

    const file = JSON.parse(await readFile(srv.dbFile, 'utf8'));
    assert.equal(file.app, 'jobtrack');
    assert.equal(file.revision, 1);
    assert.equal(file.data.settings.candidateName, 'Ana');

    const loaded = await call(srv.port, 'GET', '/api/data');
    assert.equal(loaded.body.revision, 1);
    assert.equal(loaded.body.data.settings.candidateName, 'Ana');
  });

  it('rejects a stale write with 409 and returns the current data', async () => {
    const stale = await call(srv.port, 'PUT', '/api/data', {
      body: { baseRevision: 0, data: dataset('Bia') },
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.revision, 1);
    assert.equal(stale.body.data.settings.candidateName, 'Ana');
  });

  it('validates the payload', async () => {
    const noRevision = await call(srv.port, 'PUT', '/api/data', { body: { data: dataset('X') } });
    assert.equal(noRevision.status, 400);
    const notDataset = await call(srv.port, 'PUT', '/api/data', {
      body: { baseRevision: 1, data: { foo: 1 } },
    });
    assert.equal(notDataset.status, 400);
  });

  it('refuses other hosts and cross-site origins', async () => {
    const rebinding = await call(srv.port, 'GET', '/api/data', {
      headers: { Host: 'evil.example:4300' },
    });
    assert.equal(rebinding.status, 403);
    const crossSite = await call(srv.port, 'PUT', '/api/data', {
      body: { baseRevision: 1, data: dataset('X') },
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(crossSite.status, 403);
    const sameMachine = await call(srv.port, 'PUT', '/api/data', {
      body: { baseRevision: 1, data: dataset('Caio') },
      headers: { Origin: 'http://localhost:4200' },
    });
    assert.equal(sameMachine.status, 200);
    assert.equal(sameMachine.body.revision, 2);
  });

  it('notifies listeners about new revisions', async () => {
    const received = await new Promise((done, fail) => {
      const req = request({ host: '127.0.0.1', port: srv.port, path: '/api/events' }, (res) => {
        assert.match(String(res.headers['content-type']), /text\/event-stream/);
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          text += chunk;
          const revisions = [...text.matchAll(/"revision":(\d+)/g)].map((m) => Number(m[1]));
          if (revisions.length === 1) {
            void call(srv.port, 'PUT', '/api/data', {
              body: { baseRevision: revisions[0], data: dataset('Duda') },
            });
          }
          if (revisions.length === 2) {
            req.destroy();
            done(revisions);
          }
        });
      });
      req.on('error', fail);
      req.end();
    });
    assert.deepEqual(received, [2, 3]);
  });

  it('clears the data and keeps a daily backup of the previous file', async () => {
    const cleared = await call(srv.port, 'DELETE', '/api/data');
    assert.equal(cleared.status, 200);
    const loaded = await call(srv.port, 'GET', '/api/data');
    assert.equal(loaded.body.data, null);
    assert.equal(loaded.body.revision, cleared.body.revision);
    const backups = await readdir(join(dir, 'backups'));
    assert.equal(backups.length, 1);
    assert.match(backups[0], /^jobtrack-db-\d{4}-\d{2}-\d{2}\.json$/);
  });
});

describe('jobtrack JSON database file', () => {
  it('refuses to start over a corrupted file instead of overwriting it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jobtrack-test-'));
    const file = join(dir, 'db.json');
    await writeFile(file, '{ not json', 'utf8');
    await assert.rejects(
      createJobtrackServer({ port: 0, dbFile: file, staticDir: null, log: () => undefined }),
      /não é um JSON válido/,
    );
    assert.equal(await readFile(file, 'utf8'), '{ not json');
    await rm(dir, { recursive: true, force: true });
  });

  it('restores the revision from the file after a restart', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jobtrack-test-'));
    const file = join(dir, 'db.json');
    await writeFile(
      file,
      JSON.stringify({ app: 'jobtrack', revision: 7, savedAt: null, data: dataset('Eva') }),
      'utf8',
    );
    const srv = await createJobtrackServer({
      port: 0,
      dbFile: file,
      staticDir: null,
      log: () => undefined,
    });
    const loaded = await call(srv.port, 'GET', '/api/data');
    assert.equal(loaded.body.revision, 7);
    assert.equal(loaded.body.data.settings.candidateName, 'Eva');
    await srv.close();
    await rm(dir, { recursive: true, force: true });
  });
});
