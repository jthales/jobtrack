// @ts-check
/**
 * `npm start`: runs the JSON database server (API only, port 4300) and
 * `ng serve` (port 4200, proxies /api to the server) side by side.
 * Ctrl+C stops both. Extra arguments are passed to `ng serve`.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const ngBin = require.resolve('@angular/cli/bin/ng.js', { paths: [root] });

/** @type {import('node:child_process').ChildProcess[]} */
const children = [];
let stopping = false;

/** @param {string} name @param {string[]} args */
function run(name, args) {
  const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit', env: process.env });
  children.push(child);
  child.on('exit', (code) => {
    if (stopping) return;
    console.log(`[dev] ${name} terminou (código ${code ?? 0}). Encerrando...`);
    stop(code ?? 0);
  });
  return child;
}

/** @param {number} code */
function stop(code) {
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

run('banco de dados JSON', [resolve(root, 'server', 'jobtrack-server.mjs'), '--api-only']);
run('ng serve', [ngBin, 'serve', ...process.argv.slice(2)]);
