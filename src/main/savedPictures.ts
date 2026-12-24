import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type SavedPicture, type SavedPictureMeta } from '../shared/messages.ts';
import { picturesDir, readSettings } from './localData.ts';

const PNG = [0x89, 0x50, 0x4e, 0x47];

export function isPng(b: unknown): b is Uint8Array {
  return b instanceof Uint8Array && b.length > 8 && b.length < 8_000_000 && PNG.every((x, i) => b[i] === x);
}

function cleanMeta(raw: unknown): SavedPictureMeta | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.object !== 'string' || !/^[a-z_]{1,32}$/.test(r.object)) return null;
  if (r.kind !== 'head' && r.kind !== 'body') return null;
  const moments = typeof r.moments === 'number' && Number.isFinite(r.moments) ? Math.max(0, Math.min(999, Math.round(r.moments))) : 0;
  return { object: r.object, kind: r.kind, moments, demo: r.demo === true };
}

/** Saves one picture for the contact sheet, only when the person has turned it on. */
export function keepPicture(rawMeta: unknown, png: unknown): boolean {
  const meta = cleanMeta(rawMeta);
  if (!readSettings().keepPictures || !meta || !isPng(png)) return false;
  mkdirSync(picturesDir(), { recursive: true });
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  writeFileSync(join(picturesDir(), `${id}.png`), png);
  writeFileSync(join(picturesDir(), `${id}.json`), JSON.stringify({ ...meta, savedAt: new Date().toISOString() }));
  return true;
}

export function listPictures(): SavedPicture[] {
  if (!existsSync(picturesDir())) return [];
  const out: SavedPicture[] = [];
  for (const f of readdirSync(picturesDir()).filter((x) => /^[0-9TZ-]+\.json$/.test(x)).sort().reverse()) {
    try {
      const id = f.slice(0, -5);
      const meta = JSON.parse(readFileSync(join(picturesDir(), f), 'utf8')) as Record<string, unknown>;
      const clean = cleanMeta(meta);
      const png = readFileSync(join(picturesDir(), `${id}.png`));
      if (!clean || !isPng(new Uint8Array(png))) continue;
      out.push({ id, ...clean, savedAt: typeof meta.savedAt === 'string' ? meta.savedAt : '', png: `data:image/png;base64,${png.toString('base64')}` });
    } catch {
      // A damaged entry is skipped, never shown.
    }
  }
  return out;
}
