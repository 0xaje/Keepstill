import { app, BrowserWindow } from 'electron';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { keyboardCheck } from './keyboardCheck.ts';
import { screenCheck } from './screenCheck.ts';
import { checkSensing } from './sensingCheck.ts';

/**
 * Developer self-check (KEEPSTILL_SMOKE=1): load the page, report interface errors, save a screenshot
 * to out/smoke.png, then quit. Never starts the camera.
 */
export function smokeCheck(w: BrowserWindow): void {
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
        await keyboardCheck(w); return;
      }
      if (process.env.KEEPSTILL_SMOKE === 'screens') {
        await screenCheck(w); return;
      }
      if (process.env.KEEPSTILL_SMOKE !== 'sensing') { app.quit(); return; }
      checkSensing(w);
    }, 1500);
  });
}
