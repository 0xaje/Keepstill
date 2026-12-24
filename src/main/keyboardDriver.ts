import { app, BrowserWindow } from 'electron';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function keyboardDriver(w: BrowserWindow) {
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
  return { js, wait, key, focused, go, shot, text };
}
