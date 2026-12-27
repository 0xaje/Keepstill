import { app, BrowserWindow } from 'electron';
import { keyboardDriver } from './keyboardDriver.ts';

export async function keyboardCheck(w: BrowserWindow) {
  // Full keyboard run (stage 7 done-when): only Tab, Shift+Tab, Enter and Space, sent as real key presses.
  const { js, wait, key, focused, go, shot, text } = keyboardDriver(w);
  const results: string[] = [];
  const check = (name: string, ok: boolean) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}`); };
  await js(`window.__errs = []; window.addEventListener('error', (e) => window.__errs.push(String(e.error?.stack ?? e.message))); true`);
  await wait(4000);
  await shot('home');
  check('home: start button has focus first', (await focused()).startsWith('Start a rehearsal'));
  check('test opens safety', await go('Test page') && (await text()).includes('Before you start'));
  check('test requires consent', await go('I understand') && (await text()).includes('Before the camera turns on'));
  check('decline test camera', await go('Leave'));
  await wait(500);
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
  check('demo retry', await go('Try again'));
  await wait(1000);
  check('retry remains simulated', (await text()).includes('SIMULATED demo'));
  await key('Escape'); await wait(800);
  check('stopped demo -> Leave', await go('Leave'));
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
  // Space stops the second demo. Escape was tested on retry.
  await wait(500);
  check('home -> Try without a camera again', await go('Try without a camera'));
  await wait(5000);
  await key('Space'); await wait(800);
  check('Space stops the scan', (await text()).includes('Stopped'));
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
  app.exit(results.some(r => r.startsWith('FAIL')) || await js('window.__errs.length') ? 1 : 0);
  return;
}
