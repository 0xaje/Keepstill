// What Keepstill keeps on this computer (spec section 16), all in the app's own folder:
//   settings.json      display and sound settings, until reset
//   pictures/          saved practice pictures, only if the person turned "Keep my pictures" on
// No video, no face points, no chest trace and no key are ever written here.

import { app, dialog, type BrowserWindow } from 'electron';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, type SavedPicture, type SavedPictureMeta, type Settings } from '../shared/messages.ts';

const dir = () => app.getPath('userData');
const picturesDir = () => join(dir(), 'pictures');
const settingsPath = () => join(dir(), 'settings.json');

/** Keeps only known settings with the right types, so a damaged file can never break the app. */
export function cleanSettings(raw: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS };
  if (typeof raw !== 'object' || raw === null) return s;
  const r = raw as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (typeof r[k] === typeof DEFAULT_SETTINGS[k]) (s as Record<string, unknown>)[k] = r[k];
  }
  if (!['full', 'soft', 'silent'].includes(s.soundMode)) s.soundMode = DEFAULT_SETTINGS.soundMode;
  s.volume = Math.max(0, Math.min(100, Math.round(s.volume)));
  return s;
}

export function readSettings(): Settings {
  try {
    return existsSync(settingsPath()) ? cleanSettings(JSON.parse(readFileSync(settingsPath(), 'utf8'))) : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettings(raw: unknown): Settings {
  const s = cleanSettings(raw);
  writeFileSync(settingsPath(), JSON.stringify(s, null, 2));
  if (!s.keepPictures) rmSync(picturesDir(), { recursive: true, force: true });
  return s;
}

const PNG = [0x89, 0x50, 0x4e, 0x47];
function isPng(b: unknown): b is Uint8Array {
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

/** Delete everything (spec section 16): saved pictures and settings. The Presage key is separate. */
export function deleteEverything(): Settings {
  rmSync(picturesDir(), { recursive: true, force: true });
  rmSync(settingsPath(), { force: true });
  return { ...DEFAULT_SETTINGS };
}

/** Save picture (spec feature 18): the person picks where; nothing is written without that choice. */
export async function savePictureAs(win: BrowserWindow | null, png: unknown): Promise<boolean> {
  if (!isPng(png)) return false;
  const day = new Date().toISOString().slice(0, 10);
  const opts = { title: 'Save practice picture', defaultPath: join(app.getPath('pictures'), `keepstill-practice-${day}.png`), filters: [{ name: 'PNG image', extensions: ['png'] }] };
  const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
  if (r.canceled || !r.filePath) return false;
  writeFileSync(r.filePath, png);
  return true;
}
