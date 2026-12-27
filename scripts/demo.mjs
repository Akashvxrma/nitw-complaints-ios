// `pnpm demo`: the whole app on this computer with sample data, for showing to people. Nothing leaves the machine.
// `pnpm demo:fresh` starts over: it deletes only the demonstration's own database (apps/api/.wrangler/demo).
import { spawn, spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';

const api = fileURLToPath(new URL('../apps/api', import.meta.url));
const web = fileURLToPath(new URL('../apps/web', import.meta.url));
const STATE = '.wrangler/demo';
const SECRETS = '.dev.vars.example'; // placeholders, good enough for made-up data
const say = (text) => process.stdout.write(`${text}\n`);

const busy = (port) => new Promise((done) => {
  const socket = connect({ port, host: 'localhost' }, () => { socket.destroy(); done(true); });
  socket.on('error', () => done(false));
});
for (const port of [8787, 5173]) {
  if (await busy(port)) {
    say(`Port ${port} is in use. The app may already be open at http://localhost:5173; otherwise stop that program first.`);
    process.exit(1);
  }
}

if (process.argv.includes('--fresh')) rmSync(`${api}/${STATE}`, { recursive: true, force: true });

const prepare = (...args) => {
  const run = spawnSync('pnpm', ['exec', ...args], { cwd: api, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  if (run.status !== 0) {
    say(`${run.stdout}${run.stderr}\nThe demonstration could not be prepared.`);
    process.exit(1);
  }
};
say('Preparing the sample data…');
prepare('wrangler', 'd1', 'migrations', 'apply', 'nitw-complaints', '--local', '--persist-to', STATE);
prepare('tsx', 'scripts/seed.ts', '--demo', '--env-file', SECRETS, '--persist-to', STATE);

const servers = [
  spawn('pnpm', ['exec', 'wrangler', 'dev', '--port', '8787', '--env-file', SECRETS, '--persist-to', STATE, '--log-level', 'error', '--show-interactive-dev-session=false'], { cwd: api, stdio: ['ignore', 'ignore', 'ignore'] }),
  spawn('pnpm', ['exec', 'vite', '--port', '5173', '--strictPort', '--logLevel', 'error'], { cwd: web, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, VITE_API_URL: 'http://localhost:8787' } }),
];
let stopping = false;
const stop = (code) => {
  if (stopping) return;
  stopping = true;
  for (const server of servers) server.kill('SIGTERM');
  process.exitCode = code;
};
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
for (const server of servers) server.on('exit', () => { if (!stopping) say('A part of the app stopped, so the demonstration is closing.'); stop(1); });

for (let i = 0; i < 60 && !stopping; i++) {
  if ((await busy(8787)) && (await busy(5173))) {
    say('\nReady: http://localhost:5173\nKeep this window open. Press Ctrl+C to stop.');
    break;
  }
  await new Promise((done) => setTimeout(done, 500));
}
