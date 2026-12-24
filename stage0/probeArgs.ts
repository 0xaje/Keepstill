import { parseArgs } from 'node:util';
import { validateOptions } from './protocols.ts';
import { type TestName } from './recording.ts';
import { SmartSpectraSDK } from './probeSdk.ts';
import { HELP } from './probeHelp.ts';

export const args = parseArgs({
  options: {
    test: { type: 'string' },
    seconds: { type: 'string', default: '60' },
    step: { type: 'string', default: '3' },
    trials: { type: 'string', default: '10' },
    count: { type: 'string' },
    hold: { type: 'string', default: '8' },
    pattern: { type: 'string', default: 'out' },
    'no-rate': { type: 'boolean', default: false },
    voice: { type: 'boolean', default: false },
    noise: { type: 'boolean', default: false },
    net: { type: 'boolean', default: false },
    camera: { type: 'string' },
    'list-cameras': { type: 'boolean', default: false },
    label: { type: 'string', default: '' },
    help: { type: 'boolean', default: false },
  },
  strict: true,
}).values;

if (args.help) {
  console.log(HELP);
  process.exit(0);
}

if (args['list-cameras']) {
  for (const c of SmartSpectraSDK.availableCameras()) console.log(`${c.id}\t${c.name ?? '(no name)'}`);
  process.exit(0);
}

const TESTS: TestName[] = ['free', 'still', 'move', 'holds', 'early'];
export const test = args.test as TestName;
if (!TESTS.includes(test)) {
  console.error(`Choose a test with --test: ${TESTS.join(', ')}. See --help.`);
  process.exit(2);
}
export const pattern = args.pattern === 'in' ? 'in' : 'out';
export const protocolOptions = {
  seconds: Number(args.seconds),
  stepMm: Number(args.step),
  trials: Number(args.trials),
  count: Number(args.count ?? (test === 'early' ? 5 : 8)),
  holdS: Number(args.hold),
  pattern,
} as const;
const invalid = validateOptions(test, protocolOptions);
if (invalid) {
  console.error(invalid);
  process.exit(2);
}

export const apiKey = process.env.SMARTSPECTRA_API_KEY?.trim() ?? '';
if (!apiKey) {
  console.error('No Presage key found. Copy .env.example to .env and put your key after SMARTSPECTRA_API_KEY=');
  process.exit(2);
}
/** Never let the key reach the screen or the recording, even inside an SDK message. */
export const scrub = (s: string): string => (apiKey ? s.split(apiKey).join('[key hidden]') : s);
