import { buildProtocol, protocolDurationMs, type Step } from './protocols.ts';
import { SmartSpectraSDK, CameraSelection, ProcessingStatus } from './probeSdk.ts';
import { args, test, protocolOptions, scrub } from './probeArgs.ts';
import { requested, write, nowUs } from './probeFile.ts';
import { live } from './probeMetrics.ts';
import { startNoise, startVoice, say } from './probeAudio.ts';
import { sampleNetwork } from './probeNetwork.ts';
import { sdk, explainError } from './probeDevice.ts';
import { timers, stopping, stopEverything } from './probeStop.ts';
import { showStatus, sleep, waitForKey } from './probeStatus.ts';

// Stage 0 signal proof. Reads FACE_LANDMARKS, CHEST_BREATHING, ABDOMEN_BREATHING and BREATHING_RATE from
// @smartspectra/node-sdk 3.5.0 with telemetry off, runs one timed test from
// spec section 22, and writes a recording to recordings/ (git-ignored).
//
// No video is saved. The API key is read from the environment and never printed.
//
// Run:  npm run probe -- --test still
// Help: npm run probe -- --help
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
  if (args.net) { sampleNetwork(); timers.net = setInterval(sampleNetwork, 3000); }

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
  timers.status = setInterval(showStatus, 1000);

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
