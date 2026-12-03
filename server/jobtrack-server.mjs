// @ts-check
/**
 * JobTrack — local JSON database server (no dependencies, Node >= 22).
 *
 * Stores the whole dataset in a single JSON file so every browser that opens
 * the app through this server (Chrome, Edge, Firefox...) sees the same data.
 *
 *   GET    /api/health   → { app, file, revision }
 *   GET    /api/data     → { revision, savedAt, data }        (data is null when empty)
 *   PUT    /api/data     ← { baseRevision, data } → { revision, savedAt }
 *                          409 { revision, savedAt, data } when another browser saved first
 *   DELETE /api/data     → { revision, savedAt }               (keeps a backup of the old file)
 *   GET    /api/events   → Server-Sent Events: `revision` after every change
 *
 * Any other path serves the built app (dist/jobtrack/browser) with SPA fallback.
 *
 * Environment: JOBTRACK_PORT (4300), JOBTRACK_HOST (127.0.0.1),
 * JOBTRACK_DB (data/jobtrack-db.json), JOBTRACK_STATIC (dist/jobtrack/browser).
 */
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAX_BODY_BYTES = 25 * 1024 * 1024;
const BACKUPS_TO_KEEP = 30;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
};

class HttpError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * @typedef {{ app: 'jobtrack', revision: number, savedAt: string | null, data: unknown }} DbDocument
 * @typedef {{ port?: number, host?: string, dbFile?: string, staticDir?: string | null, log?: (msg: string) => void }} ServerOptions
 */

/** @param {string} hostHeader */
function hostnameOf(hostHeader) {
  if (hostHeader.startsWith('[')) return hostHeader.slice(0, hostHeader.indexOf(']') + 1);
  return hostHeader.split(':')[0];
}

/** @param {unknown} value */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Minimal shape check: the app itself validates and repairs every record when loading. */
function assertDataset(/** @type {unknown} */ data) {
  if (!isRecord(data)) throw new HttpError(400, 'O campo "data" precisa ser um objeto.');
  if (typeof data['schemaVersion'] !== 'number') {
    throw new HttpError(400, 'Conjunto de dados sem "schemaVersion".');
  }
  for (const key of ['applications', 'companies', 'contacts']) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      throw new HttpError(400, `O campo "${key}" precisa ser uma lista.`);
    }
  }
}

/** @param {number} ms */
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** JSON file with atomic writes (temp file + rename) and one backup per day. */
class JsonFileDatabase {
  /** @param {string} file */
  constructor(file) {
    this.file = file;
    this.backupDir = join(dirname(file), 'backups');
    /** @type {DbDocument} */
    this.doc = { app: 'jobtrack', revision: 0, savedAt: null, data: null };
    /** @type {Promise<unknown>} */
    this.queue = Promise.resolve();
  }

  async open() {
    await mkdir(dirname(this.file), { recursive: true });
    let text;
    try {
      text = await readFile(this.file, 'utf8');
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') return;
      throw error;
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      // Never overwrite a file we could not read.
      throw new Error(
        `O arquivo ${this.file} não é um JSON válido. Corrija-o ou mova-o antes de iniciar o servidor.`,
      );
    }
    if (isRecord(parsed) && parsed['app'] === 'jobtrack' && 'data' in parsed) {
      this.doc = {
        app: 'jobtrack',
        revision: Number.isInteger(parsed['revision']) ? Number(parsed['revision']) : 0,
        savedAt: typeof parsed['savedAt'] === 'string' ? parsed['savedAt'] : null,
        data: parsed['data'] ?? null,
      };
    } else {
      // A raw dataset (e.g. a file copied by hand): adopt it.
      this.doc = { app: 'jobtrack', revision: 1, savedAt: null, data: parsed };
    }
  }

  /**
   * Serializes writes so concurrent requests never interleave.
   * @template T @param {() => Promise<T>} task @returns {Promise<T>}
   */
  exclusive(task) {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** @param {unknown} data @returns {Promise<DbDocument>} */
  async write(data) {
    await this.backupOncePerDay();
    const next = {
      app: /** @type {const} */ ('jobtrack'),
      revision: this.doc.revision + 1,
      savedAt: new Date().toISOString(),
      data,
    };
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, JSON.stringify(next, null, 2), 'utf8');
    // Windows may briefly lock the target (antivirus, indexer): retry the rename.
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(tmp, this.file);
        break;
      } catch (error) {
        if (attempt >= 5) throw error;
        await sleep(50 * (attempt + 1));
      }
    }
    this.doc = next;
    return next;
  }

  async backupOncePerDay() {
    if (this.doc.data === null) return;
    const day = new Date().toISOString().slice(0, 10);
    const target = join(this.backupDir, `jobtrack-db-${day}.json`);
    try {
      await stat(target);
      return;
    } catch {
      /* no backup for today yet */
    }
    try {
      await mkdir(this.backupDir, { recursive: true });
      await copyFile(this.file, target);
      const files = (await readdir(this.backupDir))
        .filter((name) => /^jobtrack-db-\d{4}-\d{2}-\d{2}\.json$/.test(name))
        .sort();
      for (const old of files.slice(0, Math.max(0, files.length - BACKUPS_TO_KEEP))) {
        await rm(join(this.backupDir, old), { force: true });
      }
    } catch {
      /* a failed backup must not block saving */
    }
  }
}

/** @param {import('node:http').IncomingMessage} req @returns {Promise<unknown>} */
async function readJsonBody(req) {
  const type = req.headers['content-type'] ?? '';
  if (!type.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Envie o corpo como application/json.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Dados grandes demais (limite de 25 MB).');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'JSON inválido.');
  }
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 */
function sendJson(res, status, body) {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

/** @param {ServerOptions} [options] */
export async function createJobtrackServer(options = {}) {
  const port = options.port ?? Number(process.env['JOBTRACK_PORT'] ?? 4300);
  const host = options.host ?? process.env['JOBTRACK_HOST'] ?? '127.0.0.1';
  const dbFile = resolve(
    ROOT,
    options.dbFile ?? process.env['JOBTRACK_DB'] ?? join('data', 'jobtrack-db.json'),
  );
  const staticDir =
    options.staticDir === null
      ? null
      : resolve(
          ROOT,
          options.staticDir ??
            process.env['JOBTRACK_STATIC'] ??
            join('dist', 'jobtrack', 'browser'),
        );
  const log = options.log ?? ((msg) => console.log(msg));
  const loopbackOnly = LOOPBACK_HOSTS.has(host);

  const db = new JsonFileDatabase(dbFile);
  await db.open();

  /** @type {Set<import('node:http').ServerResponse>} */
  const listeners = new Set();
  const broadcast = () => {
    const payload = `event: revision\ndata: ${JSON.stringify({ revision: db.doc.revision })}\n\n`;
    for (const res of listeners) res.write(payload);
  };
  const heartbeat = setInterval(() => {
    for (const res of listeners) res.write(': ping\n\n');
  }, 25_000);
  heartbeat.unref();

  /**
   * Blocks DNS-rebinding and cross-site writes: only this machine (or, when the
   * server is bound to the network on purpose, the same host) may talk to the API.
   * @param {import('node:http').IncomingMessage} req
   */
  const assertTrustedRequest = (req) => {
    const hostHeader = req.headers.host ?? '';
    if (loopbackOnly && !LOOPBACK_HOSTS.has(hostnameOf(hostHeader))) {
      throw new HttpError(403, 'Acesso permitido apenas a partir deste computador.');
    }
    const origin = req.headers.origin;
    if (!origin || req.method === 'GET') return;
    let originHost;
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new HttpError(403, 'Origem inválida.');
    }
    const trusted = LOOPBACK_HOSTS.has(hostnameOf(originHost)) || originHost === hostHeader;
    if (!trusted) throw new HttpError(403, 'Origem não autorizada.');
  };

  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res @param {URL} url */
  const handleApi = async (req, res, url) => {
    assertTrustedRequest(req);
    const route = `${req.method} ${url.pathname}`;

    if (route === 'GET /api/health') {
      return sendJson(res, 200, { app: 'jobtrack', file: dbFile, revision: db.doc.revision });
    }
    if (route === 'GET /api/data') {
      const { revision, savedAt, data } = db.doc;
      return sendJson(res, 200, { revision, savedAt, data });
    }
    if (route === 'PUT /api/data') {
      const body = await readJsonBody(req);
      if (!isRecord(body) || !Number.isInteger(body['baseRevision'])) {
        throw new HttpError(400, 'Informe "baseRevision" e "data".');
      }
      assertDataset(body['data']);
      const result = await db.exclusive(async () => {
        if (body['baseRevision'] !== db.doc.revision) return null;
        return db.write(body['data']);
      });
      if (!result) {
        const { revision, savedAt, data } = db.doc;
        return sendJson(res, 409, { revision, savedAt, data });
      }
      broadcast();
      return sendJson(res, 200, { revision: result.revision, savedAt: result.savedAt });
    }
    if (route === 'DELETE /api/data') {
      const result = await db.exclusive(() => db.write(null));
      broadcast();
      return sendJson(res, 200, { revision: result.revision, savedAt: result.savedAt });
    }
    if (route === 'GET /api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(
        `retry: 3000\nevent: revision\ndata: ${JSON.stringify({ revision: db.doc.revision })}\n\n`,
      );
      listeners.add(res);
      req.on('close', () => listeners.delete(res));
      return;
    }
    throw new HttpError(404, 'Rota não encontrada.');
  };

  /** @param {import('node:http').ServerResponse} res @param {string} pathname */
  const serveStatic = async (res, pathname) => {
    if (!staticDir) {
      res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Servidor iniciado só com a API do banco de dados JSON.');
    }
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      decoded = '/';
    }
    const candidate = normalize(join(staticDir, decoded));
    const insideRoot = candidate === staticDir || candidate.startsWith(staticDir + sep);
    let file =
      insideRoot && !isAbsolute(decoded.slice(1)) ? candidate : join(staticDir, 'index.html');
    try {
      if (!(await stat(file)).isFile()) file = join(staticDir, 'index.html');
    } catch {
      file = join(staticDir, 'index.html'); // SPA fallback: Angular's router handles the path
    }
    try {
      await stat(file);
    } catch {
      res.writeHead(503, { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(
        '<!doctype html><meta charset="utf-8"><title>JobTrack</title>' +
          '<p>O app ainda não foi compilado. Rode <code>npm run app</code> (ou <code>npm run build</code>) e recarregue.</p>',
      );
    }
    const ext = extname(file).toLowerCase();
    const isIndex = file.endsWith(`${sep}index.html`);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME[/** @type {keyof typeof MIME} */ (ext)] ?? 'application/octet-stream',
      'Cache-Control': isIndex
        ? 'no-cache'
        : /\.(js|css)$/.test(ext)
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600',
    });
    createReadStream(file).pipe(res);
  };

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const task = url.pathname.startsWith('/api/')
      ? handleApi(req, res, url)
      : req.method === 'GET' || req.method === 'HEAD'
        ? serveStatic(res, url.pathname)
        : Promise.reject(new HttpError(405, 'Método não permitido.'));
    task.catch((error) => {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) log(`[jobtrack] erro: ${error instanceof Error ? error.stack : error}`);
      if (!res.headersSent) {
        sendJson(res, status, {
          error: status === 500 ? 'Erro interno ao acessar o banco de dados JSON.' : error.message,
        });
      } else {
        res.end();
      }
    });
  });

  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => {
      server.off('error', fail);
      done(undefined);
    });
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;

  return {
    server,
    port: actualPort,
    dbFile,
    /** Closes open event streams and stops listening. */
    close: () =>
      new Promise((done) => {
        clearInterval(heartbeat);
        for (const res of listeners) res.end();
        listeners.clear();
        server.close(() => done(undefined));
      }),
  };
}

// ---- CLI -------------------------------------------------------------------
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const apiOnly = process.argv.includes('--api-only');
  try {
    const { port, dbFile } = await createJobtrackServer(apiOnly ? { staticDir: null } : {});
    const host = process.env['JOBTRACK_HOST'] ?? '127.0.0.1';
    const shown = LOOPBACK_HOSTS.has(host) ? 'localhost' : host;
    console.log(`[jobtrack] Banco de dados JSON: ${dbFile}`);
    console.log(
      apiOnly
        ? `[jobtrack] API em http://${shown}:${port}/api`
        : `[jobtrack] Abra http://${shown}:${port} em qualquer navegador deste computador.`,
    );
  } catch (error) {
    const code = /** @type {NodeJS.ErrnoException} */ (error).code;
    console.error(
      code === 'EADDRINUSE'
        ? '[jobtrack] A porta já está em uso. Feche o outro servidor ou defina JOBTRACK_PORT.'
        : `[jobtrack] ${error instanceof Error ? error.message : error}`,
    );
    process.exit(1);
  }
}
