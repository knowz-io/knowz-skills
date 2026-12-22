// Bound CLI output, suppress stderr and stop the launcher process group on timeout.
import { spawn } from 'node:child_process';

const maxBytes = 256 * 1024;
export function runCli(args, deadline, decode, cwd, signal) {
  if (signal?.aborted) return Promise.resolve({ status: 'cancelled', hits: [] });
  if (performance.now() >= deadline) return Promise.resolve({ status: 'timeout', hits: [] });
  return new Promise((resolve) => {
    const group = process.platform !== 'win32';
    const explain = args[0] === 'search' && ['--agent','--unified','--research'].includes(args[1]) && args[2] === '--explain';
    const child = spawn('knowz', args, { cwd, detached: group, stdio: ['ignore', 'pipe', explain ? 'pipe' : 'ignore'] });
    // Discard stderr except for the CLI's bounded, non-content routing fields.
    let diagnostic = '';
    child.stderr?.on('data', chunk => {
      if (diagnostic.length < 1024) diagnostic += chunk.toString().slice(0, 1024 - diagnostic.length);
    });
    child.stderr?.on('error', () => { diagnostic = ''; });
    const chunks = [];
    let bytes = 0;
    const timer = setTimeout(() => stop('timeout'), Math.max(1, deadline - performance.now()));
    let stopped = false;
    const cancel = () => stop('cancelled');
    signal?.addEventListener('abort', cancel, { once: true });
    function stop(status) {
      if (stopped) return;
      stopped = true;
      signal?.removeEventListener('abort', cancel);
      clearTimeout(timer);
      child.stdout.destroy();
      child.stderr?.destroy();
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
      if (stopped) return;
      stopped = true;
      signal?.removeEventListener('abort', cancel);
      clearTimeout(timer);
      if (code !== 0) {
        const reason = /^failure=(denied|auth|network|api|not-found|index|policy-or-usage|failed)$/m.exec(diagnostic);
        return resolve({ status: reason?.[1] ?? (code === 3 ? 'auth' : 'failed'), hits: [] });
      }
      try {
        const match = /^source=(cache|cloud) ageMs=(none|\d{1,9}) refresh=(idle|queued|deferred|unavailable)$/m.exec(diagnostic);
        const route = match ? { source: match[1], ageMs: match[2] === 'none' ? null : Number(match[2]), refresh: match[3] } : undefined;
        const scope = /^vaultId=([a-f0-9-]{36})$/im.exec(diagnostic)?.[1];
        resolve(decode(JSON.parse(Buffer.concat(chunks).toString()), route, scope));
      } catch {
        resolve({ status: 'invalid', hits: [] });
      }
    });
  });
}
