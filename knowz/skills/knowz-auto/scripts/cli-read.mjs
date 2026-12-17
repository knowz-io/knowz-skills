// Bound CLI output, suppress stderr and stop the launcher process group on timeout.
import { spawn } from 'node:child_process';

const maxBytes = 256 * 1024;
export function runCli(args, deadline, decode, cwd) {
  if (performance.now() >= deadline) return Promise.resolve({ status: 'timeout', hits: [] });
  return new Promise((resolve) => {
    const group = process.platform !== 'win32';
    const child = spawn('knowz', args, { cwd, detached: group, stdio: ['ignore', 'pipe', 'ignore'] });
    const chunks = [];
    let bytes = 0;
    const timer = setTimeout(() => stop('timeout'), Math.max(1, deadline - performance.now()));
    function stop(status) {
      clearTimeout(timer);
      child.stdout.destroy();
      if (child.pid) {
        try {
          if (group) process.kill(-child.pid, 'SIGKILL');
          else child.kill('SIGKILL');
        } catch { /* already exited */ }
      }
      resolve({ status, hits: [] });
    }
    child.stdout.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) return stop('oversize');
      chunks.push(chunk);
    });
    child.stdout.on('error', () => stop('failed'));
    child.on('error', () => stop('unavailable'));
    child.on('close', code => {
      clearTimeout(timer);
      if (code !== 0) return resolve({ status: code === 3 ? 'auth' : 'failed', hits: [] });
      try {
        resolve(decode(JSON.parse(Buffer.concat(chunks).toString())));
      } catch {
        resolve({ status: 'invalid', hits: [] });
      }
    });
  });
}
