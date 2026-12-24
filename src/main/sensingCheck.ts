import { app, BrowserWindow } from 'electron';
import { type SensingEvent, type SensingState } from '../shared/messages.ts';
import { startSensing, stopSensing } from './camera.ts';

export function checkSensing(w: BrowserWindow) {
  // Sensing self-check: 3 cycles. Each waits until face data flows (or 45 s), runs 3 s more, then times Stop.
  const wc = w.webContents;
  const origSend = wc.send.bind(wc);
  let cycle = 0;
  let counts: Record<string, number> = {};
  let stopTimer: NodeJS.Timeout | null = null;
  const begin = () => {
    cycle++;
    counts = {};
    startSensing();
    stopTimer = setTimeout(() => stopSensing(), 45_000);
  };
  wc.send = (channel: string, ...args: unknown[]) => {
    if (channel === 'ks:event') {
      const k = (args[0] as SensingEvent).k;
      counts[k] = (counts[k] ?? 0) + 1;
      if (k === 'pose' && counts[k] === 1 && stopTimer) { clearTimeout(stopTimer); stopTimer = setTimeout(() => stopSensing(), 3000); }
    }
    if (channel === 'ks:state') {
      const st = args[0] as SensingState;
      if (st.state === 'stopped') {
        console.log(`smoke: cycle ${cycle}: ${st.reason}${st.ms !== undefined ? `, process ended ${Math.round(st.ms)} ms after Stop` : ''}${st.detail ? ` (${st.detail})` : ''}; events ${JSON.stringify(counts)}`);
        if (cycle < 3) setTimeout(begin, 1500); else setTimeout(() => app.quit(), 300);
      }
    }
    origSend(channel, ...args);
  };
  begin();
}
