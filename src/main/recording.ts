import { app } from 'electron';
import { createWriteStream, mkdirSync, type WriteStream } from 'node:fs';
import { join } from 'node:path';

// ---------- test switch: numbers-only body record (KEEPSTILL_RECORD=1) ----------------------
// Saves only chest values, quality codes and hold times to recordings/ (git-ignored). No video, no
// face points, no key. Off unless the switch is set.
const RECORD = process.env.KEEPSTILL_RECORD === '1';
export let record: WriteStream | null = null;

export function recordLine(o: object): void {
  record?.write(`${JSON.stringify({ ...o, at: Date.now() })}\n`);
}

export function openRecord(): void {
  if (!RECORD || record) return;
  const dir = join(app.getAppPath(), 'recordings');
  mkdirSync(dir, { recursive: true });
  const name = `body-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`;
  record = createWriteStream(join(dir, name));
  console.log(`Test switch on: saving numbers to recordings/${name}`);
}

export function closeRecord(): void {
  record?.end();
  record = null;
}
