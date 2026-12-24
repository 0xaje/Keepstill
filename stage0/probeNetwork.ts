import { spawn } from 'node:child_process';
import { write, nowUs } from './probeFile.ts';
import { isWindows } from './probeAudio.ts';

// ---------- network log (optional) -------------------------------------------------

export const remotes = new Set<string>();

export function sampleNetwork(): void {
  if (!isWindows) return;
  const ps = spawn('powershell', ['-NoProfile', '-Command',
    `Get-NetTCPConnection -OwningProcess ${process.pid} -ErrorAction SilentlyContinue | ` +
    `Where-Object { $_.RemoteAddress -notin @('0.0.0.0','::','127.0.0.1','::1') } | ` +
    `ForEach-Object { "$($_.RemoteAddress):$($_.RemotePort)" }`],
  { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  let text = '';
  ps.stdout.on('data', (d) => { text += d; });
  ps.on('close', () => {
    const found = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const fresh = found.filter((r) => !remotes.has(r));
    fresh.forEach((r) => remotes.add(r));
    if (fresh.length) write({ k: 'net', rx: nowUs(), remote: fresh });
  });
}
