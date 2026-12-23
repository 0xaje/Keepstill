// Stage 0 signal proof. Reads FACE_LANDMARKS, CHEST_BREATHING, ABDOMEN_BREATHING and BREATHING_RATE from
// @smartspectra/node-sdk 3.5.0 with telemetry off, runs one timed test from
// spec section 22, and writes a recording to recordings/ (git-ignored).
//
// No video is saved. The API key is read from the environment and never printed.
//
// Run:  npm run probe -- --test still
// Help: npm run probe -- --help

import { createRequire } from 'node:module';
import { spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { reverse } from 'node:dns/promises';
import { parseArgs } from 'node:util';
import { buildProtocol, protocolDurationMs, validateOptions, type Step } from './protocols.ts';
import { compact, type Line, type TestName } from './recording.ts';
import { plainWords, validationName } from './wording.ts';
import { knockWav } from './noise.ts';

// The SDK is CommonJS; load it the CommonJS way.
const require = createRequire(import.meta.url);
const SDK = require('@smartspectra/node-sdk') as typeof import('@smartspectra/node-sdk');
const Messages = require('@smartspectra/node-sdk/messages') as typeof import('@smartspectra/node-sdk/messages');
const { SmartSpectraSDK, CameraSelection, MetricType, SmartSpectraErrorCode, ProcessingStatus } = SDK;

// ---------- arguments -----------------------------------------------------------

const HELP = `
Keepstill stage 0 probe

  npm run probe -- --test <name> [options]

Tests (spec section 22):
  free     Sit and breathe normally. Use for the chest "stable" check.
  still    Sit still (camera jitter). Default 60 s. Run three times.
  move     Slide a printed face, the camera or the chair by --step mm, --trials times.
  holds    35 s settling, then --count breath-holds of --hold seconds, 20 s rest each.
  early    35 s settling, then --count 10 s holds that you break on the "Breathe now" cue.

Options:
  --seconds N        Length for free/still (default 60)
  --step N           Step size in mm for move (3 or 5)
  --trials N         Trials for move (default 10)
  --count N          Holds, 1 to 8 (default 8 for holds, 5 for early)
  --hold N           Hold length 5, 8 or 10 (default 8)
  --pattern out|in   Hold after breathing out (default) or in
  --no-rate          Leave out BREATHING_RATE (only for the stable-flag comparison run)
  --voice            Speak each instruction (Windows system voice)
  --noise            Play a generated low knock sound during the test
  --net              Log which internet addresses this process connects to
  --camera ID        Camera id from --list-cameras (default: system default)
  --list-cameras     List cameras and exit
  --label TEXT       Short note saved in the recording (no personal details)

Stop at any time: Space, Esc, Q or Ctrl+C.
`;

const { values: args } = parseArgs({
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
});

if (args.help) {
  console.log(HELP);
  process.exit(0);
}

if (args['list-cameras']) {
  for (const c of SmartSpectraSDK.availableCameras()) console.log(`${c.id}\t${c.name ?? '(no name)'}`);
  process.exit(0);
}

const TESTS: TestName[] = ['free', 'still', 'move', 'holds', 'early'];
const test = args.test as TestName;
if (!TESTS.includes(test)) {
  console.error(`Choose a test with --test: ${TESTS.join(', ')}. See --help.`);
  process.exit(2);
}
const pattern = args.pattern === 'in' ? 'in' : 'out';
const protocolOptions = {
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

const apiKey = process.env.SMARTSPECTRA_API_KEY?.trim() ?? '';
if (!apiKey) {
  console.error('No Presage key found. Copy .env.example to .env and put your key after SMARTSPECTRA_API_KEY=');
  process.exit(2);
}
/** Never let the key reach the screen or the recording, even inside an SDK message. */
const scrub = (s: string): string => (apiKey ? s.split(apiKey).join('[key hidden]') : s);

// ---------- recording -----------------------------------------------------------

const requested: { name: string; code: number }[] = [
  { name: 'FACE_LANDMARKS', code: MetricType.FACE_LANDMARKS },
  { name: 'CHEST_BREATHING', code: MetricType.CHEST_BREATHING },
  // Second real breathing signal, compared with the chest for breath-holds (decision 22 Dec 2026).
  { name: 'ABDOMEN_BREATHING', code: MetricType.ABDOMEN_BREATHING },
];
// Breathing rate is a live signal the challenge names, so Keepstill always shows it (decision 22 Dec 2026).
const withRate = !args['no-rate'];
if (withRate) requested.push({ name: 'BREATHING_RATE', code: MetricType.BREATHING_RATE });

const startedAtUs = Date.now() * 1000;
const recDir = resolve('recordings');
mkdirSync(recDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const tag = test === 'move' ? `${test}-${protocolOptions.stepMm}mm` : test;
const recPath = join(recDir, `${stamp}-${tag}${withRate ? '' : '-norate'}.jsonl`);
const out = createWriteStream(recPath, { flags: 'wx' });
const write = (line: Line) => out.write(JSON.stringify(line) + '\n');
const nowUs = () => Date.now() * 1000;

write({
  k: 'meta',
  sdkVersion: SmartSpectraSDK.version,
  test,
  requestedMetrics: requested.map((r) => r.name),
  telemetry: false,
  startedAtUs,
  args: {
    seconds: protocolOptions.seconds, step: protocolOptions.stepMm, trials: protocolOptions.trials,
    count: protocolOptions.count, hold: protocolOptions.holdS, pattern,
    withRate, voice: args.voice!, noise: args.noise!, net: args.net!,
    label: (args.label ?? '').slice(0, 80),
  },
});

// ---------- live counters for the status line -----------------------------------

const live = {
  lmFrames: 0, chestSamples: 0, chestStable: 0, rateSamples: 0, lastCode: -1, lastHint: '',
  status: -1, pointsPerFrame: 0, lastDelayMs: Number.NaN, lastRate: Number.NaN,
};
const lastTs = { lm: 0, chest: 0, abd: 0, rate: 0 };

function toNum(x: unknown): number {
  if (typeof x === 'number') return x;
  if (x && typeof (x as { toNumber?: () => number }).toNumber === 'function') return (x as { toNumber: () => number }).toNumber();
  return Number(x ?? 0);
}

function onMetrics(buf: Buffer, timestampUs: number): void {
  const rx = nowUs();
  const m = Messages.decodeMetrics(buf);
  const fields: string[] = [];
  let overlapped = 0;

  const landmarks = m.face?.landmarks ?? [];
  if (landmarks.length) fields.push('face.landmarks');
  for (const l of landmarks) {
    const t = toNum(l.timestamp);
    if (t <= lastTs.lm) { overlapped++; continue; }
    lastTs.lm = t;
    const xy: number[] = [];
    for (const p of l.value ?? []) xy.push(compact(p.x ?? Number.NaN), compact(p.y ?? Number.NaN));
    live.lmFrames++;
    live.pointsPerFrame = xy.length / 2;
    write({ k: 'lm', t, stable: !!l.stable, reset: !!l.reset, xy });
  }

  const chest = m.breathing?.upperTrace ?? [];
  if (chest.length) fields.push('breathing.upperTrace');
  for (const c of chest) {
    const t = toNum(c.timestamp);
    if (t <= lastTs.chest) { overlapped++; continue; }
    lastTs.chest = t;
    live.chestSamples++;
    if (c.stable) live.chestStable++;
    write({ k: 'chest', t, v: compact(c.value ?? Number.NaN), stable: !!c.stable });
  }

  const belly = m.breathing?.lowerTrace ?? [];
  if (belly.length) fields.push('breathing.lowerTrace');
  for (const c of belly) {
    const t = toNum(c.timestamp);
    if (t <= lastTs.abd) { overlapped++; continue; }
    lastTs.abd = t;
    write({ k: 'abd', t, v: compact(c.value ?? Number.NaN), stable: !!c.stable });
  }

  const rate = m.breathing?.rate ?? [];
  if (rate.length) fields.push('breathing.rate');
  for (const r of rate) {
    const t = toNum(r.timestamp);
    if (t <= lastTs.rate) { overlapped++; continue; }
    lastTs.rate = t;
    live.rateSamples++;
    live.lastRate = r.value ?? Number.NaN;
    write({ k: 'rate', t, v: compact(r.value ?? Number.NaN), stable: !!r.stable, confidence: compact(r.confidence ?? Number.NaN) });
  }

  // Record any other non-empty field so we can disclose exactly what the SDK sends.
  const groups = { breathing: m.breathing, face: m.face, cardio: m.cardio, micromotion: m.micromotion, eda: m.eda } as Record<string, unknown>;
  for (const [group, value] of Object.entries(groups)) {
    if (!value || typeof value !== 'object') continue;
    for (const [field, v] of Object.entries(value as Record<string, unknown>)) {
      const name = `${group}.${field}`;
      if (Array.isArray(v) && v.length > 0 && !fields.includes(name)) fields.push(name);
    }
  }

  live.lastDelayMs = (rx - timestampUs) / 1000;
  write({ k: 'pkt', rx, ts: timestampUs, fields, overlapped });
}

// ---------- sound and voice (Windows only, optional) ----------------------------

let noiseProc: ChildProcess | null = null;
let voiceProc: ChildProcess | null = null;
const isWindows = process.platform === 'win32';

function startNoise(): void {
  if (!isWindows) { console.log('(--noise only works on Windows; skipping.)'); return; }
  const wav = join(tmpdir(), 'keepstill-stage0-knock.wav');
  writeFileSync(wav, knockWav());
  noiseProc = spawn('powershell', ['-NoProfile', '-Command',
    `$p = New-Object System.Media.SoundPlayer '${wav.replace(/'/g, "''")}'; $p.PlayLooping(); Start-Sleep -Seconds 86400`],
  { stdio: 'ignore', windowsHide: true });
}

function startVoice(): void {
  if (!isWindows) { console.log('(--voice only works on Windows; skipping.)'); return; }
  voiceProc = spawn('powershell', ['-NoProfile', '-Command',
    'Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = -1; ' +
    'while (($l = [Console]::In.ReadLine()) -ne $null) { $s.SpeakAsyncCancelAll(); [void]$s.SpeakAsync($l) }'],
  { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
}

function say(text: string): void {
  voiceProc?.stdin?.write(text.replace(/[\r\n]/g, ' ') + '\n');
}

function silenceAll(): void {
  for (const p of [noiseProc, voiceProc]) {
    if (p && p.exitCode === null) p.kill();
  }
  noiseProc = null;
  voiceProc = null;
}

// ---------- network log (optional) -------------------------------------------------

const remotes = new Set<string>();
let netTimer: NodeJS.Timeout | null = null;

function sampleNetwork(): void {
  if (!isWindows) return;
  const ps = spawn('powershell', ['-NoProfile', '-Command',
    `Get-NetTCPConnection -OwningProcess ${process.pid} -ErrorAction SilentlyContinue | ` +
    `Where-Object { $_.RemoteAddress -notin @('0.0.0.0','::','127.0.0.1','::1') } | ` +
    `ForEach-Object { "$($_.RemoteAddress):$($_.RemotePort)" }`],
  { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  let text = '';
  ps.stdout.on('data', (d) => { text += d; });
  ps.on('close', () => {
    const found = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const fresh = found.filter((r) => !remotes.has(r));
    fresh.forEach((r) => remotes.add(r));
    if (fresh.length) write({ k: 'net', rx: nowUs(), remote: fresh });
  });
}

// ---------- SDK -------------------------------------------------------------------

const sdk = new SmartSpectraSDK({
  apiKey,
  enableTelemetry: false,
  requestedMetrics: requested.map((r) => r.code),
});

sdk.on('metrics', (buf, ts) => {
  try { onMetrics(buf, ts); } catch (e) { console.error('Could not read a metrics packet:', scrub(String(e))); }
});
sdk.on('validationStatus', (code, ts, hint) => {
  live.lastCode = code;
  live.lastHint = scrub(hint ?? '');
  write({ k: 'val', t: ts, rx: nowUs(), code, hint: live.lastHint });
});
sdk.on('processingStatus', (status) => {
  live.status = status;
  write({ k: 'status', rx: nowUs(), status });
});
sdk.on('error', (code, message, retryable) => {
  const msg = scrub(message ?? '');
  write({ k: 'err', rx: nowUs(), code, message: msg, retryable });
  console.error(`\nSDK error ${code}: ${explainError(code, msg)}`);
  if (!retryable) void stopEverything('sdk_error');
});

function explainError(code: number, msg: string): string {
  switch (code) {
    case SmartSpectraErrorCode.kAuthenticationFailed: return 'That key was not accepted. Check it in .env.';
    case SmartSpectraErrorCode.kCreditExhausted: return 'Your Presage credits have run out.';
    case SmartSpectraErrorCode.kNetworkError: return 'Presage needs a connection to begin.';
    case SmartSpectraErrorCode.kInputUnavailable: return 'Another app may be using the camera. Close it and retry.';
    case SmartSpectraErrorCode.kMetricNotAuthorized: return 'This key is not allowed one of the requested metrics.';
    default: return msg;
  }
}

// ---------- stop ------------------------------------------------------------------

let stopping: Promise<void> | null = null;
let stopReason = '';

function stopEverything(reason: string): Promise<void> {
  if (stopping) return stopping;
  stopReason = reason;
  stopping = (async () => {
    const t0 = performance.now();
    silenceAll();
    const soundOffMs = performance.now() - t0;
    if (netTimer) clearInterval(netTimer);
    if (statusTimer) clearInterval(statusTimer);
    let sensingStoppedMs: number | null = null;
    let destroyedMs: number | null = null;
    try {
      await sdk.stopAsync();
      sensingStoppedMs = performance.now() - t0;
      await sdk.destroy();
      destroyedMs = performance.now() - t0;
    } catch (e) {
      console.error('Stopping the SDK reported:', scrub(String(e)));
    }
    write({ k: 'stop', rx: nowUs(), reason, soundOffMs, sensingStoppedMs, destroyedMs });
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    process.stdin.pause();
    if (remotes.size) {
      console.log('\nInternet addresses this process connected to:');
      for (const r of remotes) {
        const host = r.slice(0, r.lastIndexOf(':')).replace(/^\[|\]$/g, '');
        const names = await reverse(host).catch(() => [] as string[]);
        console.log(`  ${r}  ${names.join(', ') || '(no reverse name)'}`);
      }
    }
    console.log(`\nStopped (${reason}). Sound off after ${soundOffMs.toFixed(0)} ms, ` +
      `sensing stopped after ${sensingStoppedMs?.toFixed(0) ?? '?'} ms, SDK closed after ${destroyedMs?.toFixed(0) ?? '?'} ms.`);
    await new Promise<void>((r) => out.end(r));
    console.log(`Recording: ${recPath}`);
    console.log(`Next: npm run analyse -- "${recPath}"`);
  })();
  return stopping;
}

process.on('SIGINT', () => void stopEverything('ctrl_c'));

// ---------- status line -------------------------------------------------------------

let lastLm = 0, lastChest = 0;
let statusTimer: NodeJS.Timeout | undefined;
function showStatus(): void {
  const lmHz = live.lmFrames - lastLm, chestHz = live.chestSamples - lastChest;
  lastLm = live.lmFrames; lastChest = live.chestSamples;
  const stablePct = live.chestSamples ? Math.round((100 * live.chestStable) / live.chestSamples) : 0;
  const words = live.lastCode >= 0 ? plainWords(live.lastCode) : 'Waiting for the camera...';
  const rate = withRate ? `  breathing ${Number.isFinite(live.lastRate) ? live.lastRate.toFixed(1) : '...'}/min` : '';
  const delay = Number.isFinite(live.lastDelayMs) ? live.lastDelayMs.toFixed(0) : '?';
  process.stdout.write('\r' + fit(
    `  face ${lmHz}/s (${live.pointsPerFrame} pts)  chest ${chestHz}/s, stable ${stablePct}%${rate}  delay ${delay} ms  ${words}`,
  ));
}

/** Keep the line shorter than the window, so it rewrites in place instead of wrapping. */
function fit(text: string): string {
  const width = Math.max(40, (process.stdout.columns ?? 120) - 1);
  return text.length > width ? text.slice(0, width - 1) + '…' : text.padEnd(width);
}

// ---------- run -----------------------------------------------------------------------

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function waitForKey(): Promise<'go' | 'stop'> {
  return new Promise((resolveKey) => {
    const onData = (d: Buffer) => {
      const s = d.toString();
      process.stdin.off('data', onData);
      resolveKey(s === '\r' || s === '\n' ? 'go' : 'stop');
    };
    process.stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  const steps: Step[] = buildProtocol(test, protocolOptions);
  const minutes = (protocolDurationMs(steps) / 60000).toFixed(1);

  console.log(`\nKeepstill stage 0: ${test} test, about ${minutes} minutes.`);
  console.log(`SDK ${SmartSpectraSDK.version}. Requesting ${requested.map((r) => r.name).join(', ')}. Telemetry off.`);
  console.log('Video is never saved. Face points and the breathing traces are saved to recordings/ on this computer only.');
  console.log('\nThis is practice, not medical advice. Stop if you feel dizzy, unwell or distressed.');
  if (test === 'holds' || test === 'early') {
    console.log('Skip the breath-holds if they are uncomfortable, or if a clinician has told you to avoid them.');
  }
  if (args.noise) console.log('Turn the volume down before using headphones. Loud sounds may be uncomfortable for people with sound sensitivity.');
  console.log('Sit on a stable chair with your head supported. You must be 18 or older.');
  console.log('\nPress Enter to start. Space, Esc, Q or Ctrl+C stops everything at any time.');

  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  process.stdin.resume();
  if ((await waitForKey()) === 'stop') { await stopEverything('declined'); return; }

  process.stdin.on('data', (d) => {
    const s = d.toString();
    if (s === ' ' || s === '\u001b' || s === 'q' || s === 'Q' || s === '\u0003') void stopEverything('key');
  });

  if (args.voice) startVoice();
  if (args.net) { sampleNetwork(); netTimer = setInterval(sampleNetwork, 3000); }

  const camera = args.camera ? CameraSelection.byId(args.camera) : CameraSelection.default;
  sdk.useCamera(camera, { width: 1280, height: 720, fps: 30 });
  try {
    sdk.start();
  } catch (e) {
    const err = e as { code?: number; message?: string };
    console.error(`\nCould not start: ${explainError(err.code ?? -1, scrub(err.message ?? String(e)))}`);
    await stopEverything('start_failed');
    return;
  }

  // Wait until the SDK reports Running (or give up after 60 s).
  const t0 = Date.now();
  while (live.status !== ProcessingStatus.kRunning && !stopping && Date.now() - t0 < 60_000) await sleep(100);
  if (stopping) return;
  if (live.status !== ProcessingStatus.kRunning) {
    console.error('\nThe SDK did not start running within 60 seconds.');
    await stopEverything('not_running');
    return;
  }
  if (args.noise) startNoise();
  statusTimer = setInterval(showStatus, 1000);

  for (const step of steps) {
    if (stopping) return;
    write({
      k: 'cue', t: nowUs(), name: step.name,
      ...(step.trial !== undefined && { trial: step.trial }),
      ...(step.stepMm !== undefined && { stepMm: step.stepMm }),
      ...(step.holdS !== undefined && { holdS: step.holdS }),
      ...(step.breatheNowAtS !== undefined && { breatheNowAtS: step.breatheNowAtS }),
    });
    process.stdout.write(`\n\n>>> ${step.say}\n`);
    process.stdout.write('\u0007');
    say(step.say);
    const end = Date.now() + step.durationMs;
    while (!stopping && Date.now() < end) await sleep(50);
  }
  write({ k: 'cue', t: nowUs(), name: 'end' });
  if (!stopping) await stopEverything('finished');
}

main().catch(async (e) => {
  console.error('\nUnexpected problem:', scrub(String(e)));
  await stopEverything('crash');
  process.exitCode = 1;
});
