import { app, BrowserWindow } from 'electron';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { keyStatus, readKey } from './keyStore.ts';

export async function screenCheck(w: BrowserWindow) {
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
