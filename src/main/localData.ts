import { app, dialog, type BrowserWindow } from 'electron';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_SETTINGS, type Settings } from '../shared/messages.ts';
import { isPng } from './savedPictures.ts';

export * from './savedPictures.ts';

const dir = () => app.getPath('userData');

export const picturesDir = () => join(dir(), 'pictures');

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
