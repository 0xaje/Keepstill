import { app } from 'electron';
import { join } from 'node:path';
import { keyStatus, readKey, removeKey, saveKeyFromClipboard } from './keyStore.ts';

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
