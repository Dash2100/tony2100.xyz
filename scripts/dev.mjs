#!/usr/bin/env node
// Run both dev servers side by side with prefixed output:
//   web   → http://localhost:5188   (about page at /about)
//   admin → http://localhost:5199   (Access check bypassed on localhost)
import { spawn } from 'node:child_process';

const apps = [
  { name: 'web  ', workspace: '@tony2100/web', color: 36 },
  { name: 'admin', workspace: '@tony2100/admin', color: 35 },
];

const children = apps.map(({ name, workspace, color }) => {
  const child = spawn('npm', ['run', 'dev', '-w', workspace], {
    stdio: ['inherit', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
  });
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (chunk) => {
      buf += chunk;
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) out.write(prefix + line + '\n');
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    process.stdout.write(`${prefix}exited with code ${code}\n`);
    shutdown(code ?? 0);
  });
  return child;
});

let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const c of children) if (c.exitCode === null) c.kill('SIGTERM');
  setTimeout(() => process.exit(code), 300);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
