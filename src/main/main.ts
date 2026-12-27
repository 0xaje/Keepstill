import './checkProfile.ts';
import { app, BrowserWindow, ipcMain, powerMonitor, session, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { keyStatus, removeKey, saveKeyFromClipboard } from './keyStore.ts';
import { deleteEverything, keepPicture, listPictures, readSettings, savePictureAs, writeSettings } from './localData.ts';
import { sensing, startSensing, stopSensing } from './camera.ts';
import { record, recordLine, closeRecord } from './recording.ts';
import { smokeCheck } from './smoke.ts';

export let win: BrowserWindow | null = null;
/** Only our own bundled page may use the bridge. */
function fromOurPage(e: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return !!win && e.sender === win.webContents && (e.senderFrame?.url ?? '').startsWith('file://');
}
function createWindow(): void {
  win = new BrowserWindow({
    width: 1200,
    height: 860,
    minWidth: 720,
    minHeight: 600,
    backgroundColor: '#15110E',
    title: 'Keepstill',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  // No navigation away from our page, and no new windows.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Stop even if a crashed or reloaded interface cannot send its own Stop request.
  win.webContents.on('render-process-gone', () => stopSensing());
  win.webContents.on('did-start-loading', () => stopSensing());
  win.on('closed', () => { win = null; stopSensing(); });
  void win.loadFile(join(__dirname, '..', 'renderer', 'index.html'), process.env.KEEPSTILL_SMOKE === 'sound' ? { hash: 'check-sound' } : {});
  if (process.env.KEEPSTILL_SMOKE) smokeCheck(win);
}
app.on('will-quit', () => closeRecord());

app.whenReady().then(() => {
  if (process.env.KEEPSTILL_SMOKE === 'keystatus' || process.env.KEEPSTILL_SMOKE === 'keypersist') return;
  // The interface needs no camera, microphone or other permission: the sensing process owns the camera.
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);

  // Computer sleeps or is locked (spec section 17): end the session safely and free the camera.
  const sleeping = () => stopSensing('sleep');
  powerMonitor.on('suspend', sleeping);
  powerMonitor.on('lock-screen', sleeping);
  ipcMain.handle('ks:start', (e) => { if (fromOurPage(e) && process.env.KEEPSTILL_SMOKE !== 'keyboard') void startSensing(); });
  ipcMain.handle('ks:stop', (e) => { if (fromOurPage(e)) stopSensing(); });
  ipcMain.handle('ks:key-status', (e) => (fromOurPage(e) ? keyStatus() : null));
  ipcMain.handle('ks:settings-get', (e) => (fromOurPage(e) ? readSettings() : null));
  ipcMain.handle('ks:settings-set', (e, s: unknown) => (fromOurPage(e) ? writeSettings(s) : null));
  ipcMain.handle('ks:delete-everything', (e) => (fromOurPage(e) ? deleteEverything() : null));
  ipcMain.handle('ks:picture-keep', (e, meta: unknown, png: unknown) => (fromOurPage(e) ? keepPicture(meta, png) : false));
  ipcMain.handle('ks:pictures-list', (e) => (fromOurPage(e) ? listPictures() : []));
  ipcMain.handle('ks:picture-save-as', (e, png: unknown) => (fromOurPage(e) ? savePictureAs(win, png) : false));
  ipcMain.handle('ks:key-paste', (e) => (fromOurPage(e) ? saveKeyFromClipboard() : null));
  ipcMain.handle('ks:key-remove', async (e) => { if (!fromOurPage(e)) return null; removeKey(); return keyStatus(); });
  ipcMain.on('ks:rebase', (e) => { if (fromOurPage(e)) sensing?.postMessage({ k: 'rebase' }); });
  ipcMain.on('ks:note', (e, n: unknown) => {
    if (!fromOurPage(e) || !record || typeof n !== 'object' || n === null) return;
    // Keep numbers, booleans, short lists of numbers and the note kind only.
    const clean: Record<string, number | boolean | string | number[]> = {};
    for (const [k, v] of Object.entries(n)) {
      if (typeof v === 'number' || typeof v === 'boolean') clean[k] = v;
      if (Array.isArray(v) && v.length <= 4096 && v.every((x) => typeof x === 'number')) clean[k] = v;
      if (k === 'k' && (v === 'now_hold' || v === 'hold_read' || v === 'result')) clean[k] = v;
    }
    recordLine({ note: clean });
  });

  createWindow();
});

app.on('window-all-closed', () => {
  stopSensing();
  app.quit();
});
app.on('before-quit', () => stopSensing());
