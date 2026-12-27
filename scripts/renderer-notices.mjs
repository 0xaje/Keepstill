import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function writeRendererNotices(nm, outDir) {
  // The renderer bundles these modules, so their original notices must travel with the app.
  const notices = ['react', 'react-dom', 'scheduler', 'fft.js'].map(dep => {
    const file = dep === 'fft.js' ? 'README.md' : 'LICENSE';
    const text = readFileSync(join(nm, dep, file), 'utf8');
    const license = dep === 'fft.js' ? text.split('#### LICENSE')[1] : text;
    if (!license?.trim()) throw new Error('Missing notice for ' + dep);
    return dep + '\n\n' + license.trim();
  });
  writeFileSync(join(outDir, 'RENDERER-LICENSES.txt'), notices.join('\n\n') + '\n');
}
