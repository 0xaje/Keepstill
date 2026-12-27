import { writeRendererNotices } from './renderer-notices.mjs';
// Builds a Windows x64 download of Keepstill: dist/Keepstill-win32-x64.zip
// No new tools: it copies the Electron runtime already in node_modules and puts the built app beside it.
// Only what the app needs at run time goes in. Never .env, recordings, video clips, src or tests.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const dist = join(root, 'dist');
const name = 'Keepstill-win32-x64';
const outDir = join(dist, name);
const appDir = join(outDir, 'resources', 'app');
const zip = join(dist, `${name}.zip`);

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Use x64 Node.js on Windows.');

console.log('1/5 Building the app');
execSync('npm run build', { stdio: 'inherit' });

console.log('2/5 Copying the Electron runtime');
rmSync(outDir, { recursive: true, force: true });
rmSync(zip, { force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(root, 'node_modules', 'electron', 'dist'), outDir, { recursive: true });
renameSync(join(outDir, 'electron.exe'), join(outDir, 'Keepstill.exe'));
rmSync(join(outDir, 'resources', 'default_app.asar'), { force: true });

console.log('3/5 Copying the built app');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
mkdirSync(appDir, { recursive: true });
writeFileSync(join(appDir, 'package.json'), JSON.stringify({
  name: pkg.name, productName: 'Keepstill', version: pkg.version, description: pkg.description,
  main: pkg.main, type: pkg.type, private: true,
}, null, 2));
cpSync(join(root, 'out', 'main'), join(appDir, 'out', 'main'), { recursive: true });
cpSync(join(root, 'out', 'renderer'), join(appDir, 'out', 'renderer'), { recursive: true });

console.log('4/5 Copying run-time packages (Presage SDK for Windows and what it loads)');
// The main, preload and sensing files are bundled; only the SDK and its own dependencies stay outside.
const nm = join(root, 'node_modules');
const keep = new Set();
const skipOptional = (dep) => /^@smartspectra\/node-sdk-/.test(dep) && dep !== '@smartspectra/node-sdk-win32-x64';
function walk(dep) {
  if (keep.has(dep) || skipOptional(dep)) return;
  const dir = join(nm, dep);
  if (!existsSync(join(dir, 'package.json'))) return;
  keep.add(dep);
  const j = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  for (const d of Object.keys({ ...j.dependencies, ...j.optionalDependencies })) walk(d);
}
walk('@smartspectra/node-sdk');
keep.delete('@types/node'); // type files only
for (const dep of keep) {
  cpSync(join(nm, dep), join(appDir, 'node_modules', dep), {
    recursive: true,
    // The SDK's own samples and docs are not needed to run.
    filter: (src) => !(dep === '@smartspectra/node-sdk' && /[\\/](samples|docs)$/.test(src)),
  });
}
// koffi ships native builds for every system; keep only Windows x64.
const koffiBuilds = join(appDir, 'node_modules', 'koffi', 'build', 'koffi');
if (existsSync(koffiBuilds)) {
  for (const d of readdirSync(koffiBuilds)) if (d !== 'win32_x64') rmSync(join(koffiBuilds, d), { recursive: true, force: true });
}

writeRendererNotices(nm, outDir);
// Notes and licences beside the program.
copyFileSync(join(root, 'docs', 'TERMS.md'), join(outDir, 'TERMS.txt'));
copyFileSync(join(root, 'docs', 'PRIVACY.md'), join(outDir, 'PRIVACY.txt'));
copyFileSync(join(nm, '@smartspectra', 'node-sdk', 'LICENSE'), join(outDir, 'PRESAGE-SDK-LICENSE.txt'));
copyFileSync(join(nm, '@smartspectra', 'node-sdk', 'THIRD_PARTY_NOTICES.txt'), join(outDir, 'PRESAGE-SDK-THIRD-PARTY-NOTICES.txt'));
writeFileSync(join(outDir, 'README.txt'), [
  'Keepstill for Windows (x64)',
  '',
  'Practise lying still for an MRI scan at home. For adults (18+). Practice only, not medical advice.',
  '',
  '1. Unzip this folder anywhere.',
  '2. This build is unsigned. Verify its source before opening Keepstill.exe.',
  '3. No camera or key? Press "Try without a camera" for a SIMULATED demo.',
  '4. For live practice you need your own Presage SmartSpectra API key:',
  '   https://physiology.presagetech.com/auth/register',
  '   Copy the key, open Settings in Keepstill and paste it there. It is stored with Windows secure storage.',
  '',
  'Video is never saved. See PRIVACY.txt and TERMS.txt.',
  'Source code: https://github.com/0xaje/Keepstill',
  '',
].join('\r\n'));

console.log('5/5 Making the zip');
// Windows' own tar: another tar on the PATH (Git's, for example) cannot read C:\ paths or write a zip.
const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
execSync(`"${tar}" -a -c -f "${zip}" -C "${dist}" "${name}"`, { stdio: 'inherit' });
console.log(`Done: ${zip}`);
