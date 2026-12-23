// Builds the Electron parts (main, preload, sensing) to out/main as CommonJS.
// The interface is built separately by Vite (vite.config.ts).
import { build } from 'esbuild';

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: false,
  logLevel: 'warning',
  // Electron is provided at run time. The Presage SDK loads its native runtime from node_modules,
  // so it must not be bundled.
  external: ['electron', '@smartspectra/node-sdk', '@smartspectra/node-sdk/messages'],
};

await Promise.all([
  build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'out/main/main.cjs' }),
  build({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'out/main/preload.cjs' }),
  build({ ...common, entryPoints: ['src/sensing/sensing.ts'], outfile: 'out/main/sensing.cjs' }),
]);
console.log('Built out/main (main, preload, sensing).');
