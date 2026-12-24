import { spawn, type ChildProcess } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { knockWav } from './noise.ts';

// ---------- sound and voice (Windows only, optional) ----------------------------

let noiseProc: ChildProcess | null = null;
let voiceProc: ChildProcess | null = null;
export const isWindows = process.platform === 'win32';

export function startNoise(): void {
  if (!isWindows) { console.log('(--noise only works on Windows; skipping.)'); return; }
  const wav = join(tmpdir(), 'keepstill-stage0-knock.wav');
  writeFileSync(wav, knockWav());
  noiseProc = spawn('powershell', ['-NoProfile', '-Command',
    `$p = New-Object System.Media.SoundPlayer '${wav.replace(/'/g, "''")}'; $p.PlayLooping(); Start-Sleep -Seconds 86400`],
  { stdio: 'ignore', windowsHide: true });
}

export function startVoice(): void {
  if (!isWindows) { console.log('(--voice only works on Windows; skipping.)'); return; }
  voiceProc = spawn('powershell', ['-NoProfile', '-Command',
    'Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = -1; ' +
    'while (($l = [Console]::In.ReadLine()) -ne $null) { $s.SpeakAsyncCancelAll(); [void]$s.SpeakAsync($l) }'],
  { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
}

export function say(text: string): void {
  voiceProc?.stdin?.write(text.replace(/[\r\n]/g, ' ') + '\n');
}

export function silenceAll(): void {
  for (const p of [noiseProc, voiceProc]) {
    if (p && p.exitCode === null) p.kill();
  }
  noiseProc = null;
  voiceProc = null;
}
