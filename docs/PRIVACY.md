# Keepstill privacy notes

These notes distinguish normal use from optional developer recordings.

## What happens to the camera

- Presage SmartSpectra (Node SDK 3.5.0) runs in a separate process on your computer and reads the camera there.
- Keepstill asks Presage for face landmarks, chest motion, breathing rate and, when available, talking flags.
  It requests no heart metrics.
- Video is never saved, by Keepstill or by Presage's optional features (telemetry is turned off with
  `enableTelemetry: false`).
- The interface never receives video or raw face points: the sensing process turns face points into head position
  and tilt. The interface also receives breathing measurements, quality codes and signal flags.

## What the SDK may send to Presage

Presage's terms (section 31.1) say the SDK processes camera images and video on the device and does not send them to
Presage. It may send **measurements** (the numbers it reads) and checks your key, so Presage can count usage. Keepstill
does not use Presage's AI Insights and sends no prompt text. Presage's own privacy policy for the SDK:
https://presagetech.com/legal/privacy-policy

## Network (measured 22 Dec 2026)

`scripts/network-check.ps1` looked once a second for 7 minutes at every internet connection of Keepstill's
processes during a real head scan. Seen: **one address, 15.197.69.23, port 443 (encrypted)**, for 28 seconds. Its
reverse name is an Amazon AWS Global Accelerator host. It is almost certainly Presage checking the key and counting
usage, but that is **not proven**: it does not match the addresses of the Presage host names found inside the SDK.
The sampling procedure found no other connections. Short connections between samples could have been missed.

## What is kept on this computer

| Data | Kept? |
| --- | --- |
| Video, face points, chest trace | Memory only during normal use. See the developer test switch below. |
| Movement per picture line | Only in memory, until you return Home, including while comparing attempts |
| Finished practice pictures | Originals and basic metadata when "Keep my pictures" is on (off by default). Turning it off removes them |
| Settings (larger text, extra time, sound, voice) | Yes, until reset or Delete everything |
| Presage key | Encrypted with Windows secure storage (Electron safeStorage), until removed in Settings |

**Delete everything** (Settings, or the results screen) removes kept pictures and settings after one confirmation.
Use **Remove saved key** separately for the encrypted key. Developers must remove their own local `.env` file
if present. Manual PNG exports, including versions edited with Undo, remain where you chose to save them.

## The test switch

`KEEPSTILL_RECORD=1` (for example via `scripts/record-body.ps1`) saves numbers for hand checks into `recordings/`:
chest trace values, camera quality codes, head position numbers, talking flags, hold timing, results, stop reasons
and error codes. Never video, face points, error message text or the key. `recordings/` is ignored by Git. Delete these files manually when finished.

## Terms

Keepstill's own user terms are in `docs/TERMS.md` (also `TERMS.txt` in the Windows download).
