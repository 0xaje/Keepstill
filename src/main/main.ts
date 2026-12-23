// Main process: one window, the sensing process, and nothing the interface does not need.
// Spec section 8 security rules: context isolation, sandbox, a small typed bridge.
// The Presage key is read here and handed only to the sensing process. It never reaches the interface.

import { app, BrowserWindow, ipcMain, powerMonitor, session, utilityProcess, type IpcMainEvent, type IpcMainInvokeEvent, type UtilityProcess } from 'electron';
import { createWriteStream, existsSync, mkdirSync, writeFileSync, type WriteStream } from 'node:fs';
import { join } from 'node:path';
import { keyStatus, readKey, removeKey, saveKeyFromClipboard } from './keyStore.ts';
import { deleteEverything, keepPicture, listPictures, readSettings, savePictureAs, writeSettings } from './localData.ts';
import type { SensingEvent, SensingState } from '../shared/messages.ts';

let win: BrowserWindow | null = null;
let sensing: UtilityProcess | null = null;
let stopRequestedAt: number | null = null;
/** Why the current stop was asked for: the person, or the computer going to sleep. */
let stopReason: 'stop' | 'sleep' = 'stop';

function sendState(s: SensingState): void {
  win?.webContents.send('ks:state', s);
  // Test switch: the state and reason only (no detail text), so stops can be explained afterwards.
  if (record) recordLine({ k: 'state', state: s.state, reason: 'reason' in s ? s.reason : undefined, at: Date.now() });
}

/** Only our own bundled page may use the bridge. */
function fromOurPage(e: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return !!win && e.sender === win.webContents && (e.senderFrame?.url ?? '').startsWith('file://');
}

// ---------- test switch: numbers-only body record (KEEPSTILL_RECORD=1) ----------------------
// Saves only chest values, quality codes and hold times to recordings/ (git-ignored). No video, no
// face points, no key. Off unless the switch is set.
const RECORD = process.env.KEEPSTILL_RECORD === '1';
let record: WriteStream | null = null;

function recordLine(o: object): void {
  record?.write(`${JSON.stringify({ ...o, at: Date.now() })}\n`);
}

function openRecord(): void {
  if (!RECORD || record) return;
  const dir = join(app.getAppPath(), 'recordings');
  mkdirSync(dir, { recursive: true });
  const name = `body-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`;
  record = createWriteStream(join(dir, name));
  console.log(`Test switch on: saving numbers to recordings/${name}`);
}

function closeRecord(): void {
  record?.end();
  record = null;
}

let starting = false;

async function startSensing(): Promise<void> {
  if (sensing || starting) return;
  starting = true;
  openRecord();
  let key = '';
  try { key = await readKey(); } finally { starting = false; }
  if (sensing) return;
  if (!key) {
    sendState({ state: 'stopped', reason: 'no_key' });
    return;
  }
  sendState({ state: 'starting' });
  stopRequestedAt = null;
  const child = utilityProcess.fork(join(__dirname, 'sensing.cjs'), [], {
    serviceName: 'Keepstill sensing',
    env: { ...process.env, SMARTSPECTRA_API_KEY: key },
    // The SDK's own console output is dropped, so nothing it prints can reach a log.
    stdio: 'ignore',
  });
  sensing = child;
  child.on('message', (e: SensingEvent) => {
    if (e.k === 'ready') child.postMessage({ k: 'start' });
    if (e.k === 'running') sendState({ state: 'running' });
    // Numbers only: chest values, head pose (derived; raw face points never leave sensing), talking, quality.
    if (record && (e.k === 'chest' || e.k === 'quality' || e.k === 'pose' || e.k === 'frozen' || e.k === 'talking' || e.k === 'talking_available')) recordLine(e);
    // Error code only: the SDK's message text is never saved.
    if (record && e.k === 'error') recordLine({ k: 'error', code: e.code, retryable: e.retryable });
    win?.webContents.send('ks:event', e);
  });
  child.on('exit', (code) => {
    if (sensing === child) sensing = null;
    // The record stays open: the results screen's numbers are saved after the camera stops.
    if (stopRequestedAt !== null) {
      sendState({ state: 'stopped', reason: stopReason, ms: performance.now() - stopRequestedAt });
    } else {
      sendState({ state: 'stopped', reason: 'crash', detail: `exit code ${code}` });
    }
    stopRequestedAt = null;
    stopReason = 'stop';
  });
}

/** End the sensing process at once. The operating system frees the camera when it ends. */
function stopSensing(): void {
  if (!sensing) {
    sendState({ state: 'stopped', reason: 'stop', ms: 0 });
    return;
  }
  stopRequestedAt = performance.now();
  // Hard kill: the operating system ends the process at once and frees the camera.
  // (A polite stop would wait for the SDK, which took 584 to 710 ms on 22 Dec.)
  const pid = sensing.pid;
  try {
    if (pid !== undefined) process.kill(pid, 'SIGKILL');
    else sensing.kill();
  } catch {
    sensing.kill();
  }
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
  win.on('closed', () => { win = null; });
  void win.loadFile(join(__dirname, '..', 'renderer', 'index.html'), process.env.KEEPSTILL_SMOKE === 'sound' ? { hash: 'check-sound' } : {});
  if (process.env.KEEPSTILL_SMOKE) smokeCheck(win);
}

/**
 * Developer self-check (KEEPSTILL_SMOKE=1): load the page, report interface errors, save a screenshot
 * to out/smoke.png, then quit. Never starts the camera.
 */
function smokeCheck(w: BrowserWindow): void {
  w.webContents.on('console-message', (e) => {
    console.log(`[interface ${String(e.level)}] ${e.message}`);
  });
  w.webContents.on('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const shot = await w.webContents.capturePage();
        writeFileSync(join(app.getAppPath(), 'out', 'smoke.png'), shot.toPNG());
      } catch (err) {
        console.log(`smoke: screenshot failed (${String(err)})`);
      }
      const hasBridge = await w.webContents.executeJavaScript('typeof window.keepstill === "object" && typeof window.require === "undefined"');
      console.log(`smoke: page loaded, bridge present and no Node in the page: ${hasBridge}`);
      if (process.env.KEEPSTILL_SMOKE === 'sound') {
        const js = (code: string) => w.webContents.executeJavaScript(code);
        await new Promise((r) => setTimeout(r, 1000));
        console.log(`smoke: click ${await js(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Play knock'); b?.click(); return !!b; })()`)}`);
        await new Promise((r) => setTimeout(r, 800));
        console.log(`smoke: buttons now: ${await js(`[...document.querySelectorAll('button')].map((b) => b.textContent.trim()).join(' | ')`)}`);
        app.quit();
        return;
      }
      if (process.env.KEEPSTILL_SMOKE === 'keyboard') {
        // Full keyboard run (stage 7 done-when): only Tab, Shift+Tab, Enter and Space, sent as real key presses.
        const wc = w.webContents;
        const js = (code: string) => wc.executeJavaScript(code);
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        const key = async (keyCode: string, shift = false) => {
          const modifiers: ('shift')[] = shift ? ['shift'] : [];
          wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
          if (keyCode === 'Space') wc.sendInputEvent({ type: 'char', keyCode: ' ', modifiers });
          if (keyCode === 'Enter') wc.sendInputEvent({ type: 'char', keyCode: '\r', modifiers });
          wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
          await wait(120);
        };
        const focused = () => js(`(() => { const a = document.activeElement; return a ? (a.getAttribute('aria-label') || (a.tagName === 'INPUT' ? a.closest('label')?.textContent : a.textContent) || '').trim() : ''; })()`) as Promise<string>;
        /** Tab until the focused control's text starts with `text`, then press `press`. */
        const go = async (text: string, press: 'Enter' | 'Space' = 'Enter') => {
          for (let i = 0; i < 40; i++) {
            if ((await focused()).startsWith(text)) { await key(press); return true; }
            await key('Tab');
          }
          return false;
        };
        const shot = async (name: string) => {
          await wait(700);
          writeFileSync(join(app.getAppPath(), 'out', `kb-${name}.png`), (await wc.capturePage()).toPNG());
        };
        const text = () => js('document.body.innerText') as Promise<string>;
        const results: string[] = [];
        const check = (name: string, ok: boolean) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}`); };
        await js(`window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.error?.stack ?? e.message))); true`);
        await wait(4000);
        await shot('home');
        check('home: start button has focus first', (await focused()).startsWith('Start a rehearsal'));
        // Settings: larger text and keep pictures, by Space on the checkboxes.
        check('home -> Settings', await go('Settings'));
        await wait(500); await shot('settings');
        check('Larger text on with Space', await go('Larger text', 'Space'));
        check('larger text applied', await js(`document.documentElement.classList.contains('larger-text')`) as boolean);
        check('Keep my pictures on with Space', await go('Keep my pictures', 'Space'));
        await wait(300);
        check('Settings -> Back', await go('Back'));
        // Learn cards.
        await wait(500);
        check('home -> What to expect', await go('What to expect'));
        for (let i = 0; i < 4; i++) { await wait(300); check(`learn card ${i + 1} -> Next`, await go('Next')); }
        await shot('learn');
        check('learn: fifth card shown', (await text()).includes('Ask your clinic about safety'));
        check('learn -> Done', await go('Done'));
        // The demo, start to finish.
        await wait(500);
        check('home -> Try without a camera', await go('Try without a camera'));
        await wait(8000); await shot('demo-scan');
        check('demo scan is labelled SIMULATED', (await text()).includes('SIMULATED demo'));
        const stopped = await (async () => { for (let i = 0; i < 60; i++) { if ((await text()).includes('Here is the demo picture')) return true; await wait(1000); } return false; })();
        check('demo reaches the reveal', stopped);
        await shot('demo-reveal');
        check('reveal: Explore has focus', (await focused()).startsWith('Explore'));
        await key('Enter'); await wait(1500);
        await shot('demo-explore');
        const t = await text();
        check('explore: three movements listed', (t.match(/Undo this moment/g) ?? []).length === 3);
        check('explore: labelled SIMULATED', t.includes('SIMULATED demo'));
        check('Undo this moment with Enter', await go('Undo this moment'));
        await wait(2500);
        check('picture says it is shown without one movement', (await text()).includes('without one movement'));
        check('Show as a table with Enter', await go('Show as a table'));
        await wait(500); await shot('demo-table');
        check('table shown', await js(`!!document.querySelector('table')`) as boolean);
        check('explore -> Leave', await go('Leave'));
        await wait(1500);
        // Saved pictures: the demo picture was kept because Keep my pictures is on.
        check('home -> Saved pictures', await go('Saved pictures'));
        await wait(1500); await shot('sheet');
        check('saved pictures lists the demo picture', await js(`document.querySelectorAll('.sheet-item').length >= 1`) as boolean);
        check('open a saved picture with Enter', await go('Open '));
        await wait(500); await shot('sheet-open');
        check('saved picture -> back', await go('Back to saved pictures'));
        await wait(300);
        check('saved pictures -> Back', await go('Back'));
        // Stop by keyboard: start the demo, then Space stops everything.
        await wait(500);
        check('home -> Try without a camera again', await go('Try without a camera'));
        await wait(5000);
        await key('Escape'); await wait(800);
        check('Esc stops the scan', (await text()).includes('Stopped'));
        await shot('stopped');
        // Delete everything from Settings.
        check('stopped -> Leave', await go('Leave'));
        await wait(800);
        check('home -> Settings', await go('Settings'));
        check('Delete everything', await go('Delete everything'));
        await wait(300);
        check('confirm Delete everything', await go('Delete everything'));
        await wait(800);
        const sheetGone = (await (js(`window.keepstill.listPictures()`) as Promise<unknown[]>)).length === 0;
        check('pictures deleted', sheetGone);
        check('settings back to default', !(await js(`document.documentElement.classList.contains('larger-text')`) as boolean));
        for (const r of results) console.log(`smoke: ${r}`);
        console.log(`smoke: errors ${await js('JSON.stringify(window.__errs)')}`);
        console.log(`smoke: ${results.filter((r) => r.startsWith('FAIL')).length} failed of ${results.length}`);
        app.quit();
        return;
      }
      if (process.env.KEEPSTILL_SMOKE === 'screens') {
        // Click through the screens before the camera, saving a screenshot of each.
        const click = (text: string) => w.webContents.executeJavaScript(
          `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)}); if (b) b.click(); return !!b; })()`);
        const shot = async (name: string) => {
          await new Promise((r) => setTimeout(r, 900));
          writeFileSync(join(app.getAppPath(), 'out', `screen-${name}.png`), (await w.webContents.capturePage()).toPNG());
        };
        await w.webContents.executeJavaScript(`window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.error?.stack ?? e.message))); true`);
        await new Promise((r) => setTimeout(r, 5000));
        await shot('home');
        // Settings: the key round trip, in the self-check's own folder, with the person's clipboard put back after.
        const { clipboard } = await import('electron');
        const keptClipboard = await clipboard.readText();
        const say = () => w.webContents.executeJavaScript(`[...document.querySelectorAll('.settings [role=status]')].map((x) => x.textContent).join(' / ')`);
        console.log(`smoke: settings ${await click('Settings')}`); await shot('settings');
        await clipboard.writeText('hello');
        await click('Save key from clipboard'); await new Promise((r) => setTimeout(r, 600));
        console.log(`smoke: junk clipboard -> ${await say()}`);
        await clipboard.writeText('selfcheck-not-a-real-key-000000');
        await click('Save key from clipboard'); await new Promise((r) => setTimeout(r, 600));
        console.log(`smoke: key-shaped clipboard -> ${await say()} | clipboard now empty: ${(await clipboard.readText()) === ''} | key read back matches: ${(await readKey()) === 'selfcheck-not-a-real-key-000000'}`);
        await shot('settings-saved');
        await click('Remove saved key'); await click('Remove'); await new Promise((r) => setTimeout(r, 600));
        console.log(`smoke: removed -> ${await say()} | key gone: ${(await keyStatus()).source !== 'saved'}`);
        await clipboard.writeText(keptClipboard);
        await click('Back'); await new Promise((r) => setTimeout(r, 600));
        console.log(`smoke: start ${await click('Start a rehearsal')}`);
        await w.webContents.executeJavaScript(`document.querySelectorAll('input[name=kind]')[1].click()`);
        await shot('choose');
        console.log(`smoke: continue ${await click('Continue')}`); await shot('safety');
        console.log(`smoke: understand ${await click('I understand')}`); await shot('consent');
        console.log(`smoke: errors ${await w.webContents.executeJavaScript('JSON.stringify(window.__errs)')}`);
        app.quit();
        return;
      }
      if (process.env.KEEPSTILL_SMOKE !== 'sensing') { app.quit(); return; }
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
    }, 1500);
  });
}

// Self-checks use their own data folder, so they never clash with a Keepstill window already open.
// Key checks. 'keystatus' says only where the key comes from, in the person's real folder. 'keypersist' saves a
// made-up test key in a test folder on the first run and reads it back on the second. Neither prints a key.
if (process.env.KEEPSTILL_SMOKE === 'keystatus') {
  void app.whenReady().then(async () => { console.log(`keystatus: ${(await keyStatus()).source}`); app.quit(); });
} else if (process.env.KEEPSTILL_SMOKE === 'keypersist') {
  app.setPath('userData', join(app.getPath('temp'), 'keepstill-keypersist'));
  void app.whenReady().then(async () => {
    const { clipboard } = await import('electron');
    const kept = await clipboard.readText();
    if ((await keyStatus()).source !== 'saved') {
      await clipboard.writeText('keypersist-not-a-real-key-0000');
      console.log(`keypersist: first run, saved ${(await saveKeyFromClipboard()).ok}`);
    } else {
      console.log(`keypersist: second run, read back matches ${(await readKey()) === 'keypersist-not-a-real-key-0000'}`);
      removeKey();
    }
    await clipboard.writeText(kept);
    app.quit();
  });
} else if (process.env.KEEPSTILL_SMOKE) app.setPath('userData', join(app.getPath('temp'), 'keepstill-selfcheck'));

app.on('will-quit', () => closeRecord());

app.whenReady().then(() => {
  if (process.env.KEEPSTILL_SMOKE === 'keystatus' || process.env.KEEPSTILL_SMOKE === 'keypersist') return;
  // The interface needs no camera, microphone or other permission: the sensing process owns the camera.
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);

  // Computer sleeps or is locked (spec section 17): end the session safely and free the camera.
  const sleeping = () => {
    if (!sensing) return;
    stopReason = 'sleep';
    stopSensing();
  };
  powerMonitor.on('suspend', sleeping);
  powerMonitor.on('lock-screen', sleeping);
  ipcMain.handle('ks:start', (e) => { if (fromOurPage(e)) startSensing(); });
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
  sensing?.kill();
  app.quit();
});
app.on('before-quit', () => sensing?.kill());
