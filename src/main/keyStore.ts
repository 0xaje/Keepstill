// The Presage key, kept in Windows' own secure storage (spec section 16).
//
// The key never enters the interface process (rule 7). The person copies it, and main reads it
// straight from the clipboard, encrypts it with Electron safeStorage (Windows DPAPI: only this
// Windows user can decrypt it) and then clears the clipboard. The interface only ever learns
// whether a key is saved. Nothing here prints or logs the key.

import { app, clipboard, safeStorage } from 'electron';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { keyShapeProblem } from '../core/session/keyShape.ts';
import type { KeyStatus, KeySaveResult } from '../shared/messages.ts';

function storePath(): string {
  return join(app.getPath('userData'), 'presage-key.bin');
}

function envKey(): string {
  const path = join(app.getAppPath(), '.env');
  if (!existsSync(path)) return '';
  try {
    return (parseEnv(readFileSync(path, 'utf8')).SMARTSPECTRA_API_KEY ?? '').trim();
  } catch {
    return '';
  }
}

async function savedKey(): Promise<string> {
  const path = storePath();
  if (!existsSync(path) || !(await safeStorage.isAsyncEncryptionAvailable())) return '';
  let bytes: Buffer;
  try { bytes = readFileSync(path); } catch { return ''; }
  try {
    const r = await safeStorage.decryptStringAsync(bytes);
    if (r.shouldReEncrypt) writeFileSync(path, await safeStorage.encryptStringAsync(r.result));
    return r.result.trim();
  } catch {
    // A key saved by an earlier Keepstill (older safeStorage call): open it the old way once,
    // then save it again the new way. The key is never shown or logged.
    try {
      const old = safeStorage.decryptString(bytes).trim();
      if (old) writeFileSync(path, await safeStorage.encryptStringAsync(old));
      return old;
    } catch {
      return '';
    }
  }
}

/** The key to give the sensing process: the saved one first, then a developer .env file. */
export async function readKey(): Promise<string> {
  return (await savedKey()) || envKey();
}

export async function keyStatus(): Promise<KeyStatus> {
  const saved = await savedKey();
  const unreadable = !saved && existsSync(storePath());
  const source = saved ? 'saved' : envKey() ? 'env' : 'none';
  return { source, unreadable, canSave: await safeStorage.isAsyncEncryptionAvailable() };
}

/** Reads the key from the clipboard, saves it encrypted and clears the clipboard. */
export async function saveKeyFromClipboard(): Promise<KeySaveResult> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return { ok: false, problem: 'no_secure_storage' };
  const text = (await clipboard.readText()).trim();
  const problem = keyShapeProblem(text);
  if (problem) return { ok: false, problem };
  writeFileSync(storePath(), await safeStorage.encryptStringAsync(text));
  await clipboard.clear();
  return { ok: true };
}

export function removeKey(): void {
  rmSync(storePath(), { force: true });
}
