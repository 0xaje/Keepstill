# Compliance: Presage SmartSpectra SDK Challenge, Round Two

**The challenge rules come first.** Where the spec, our own working rules or a habit disagree with them, the challenge wins.
Sources read on 22 Dec 2026: the challenge page (dev.to/challenges/presage-2026-12-09), the contest rules
(dev.to/page/presage-2026-12-09-contest-rules), the DEV general official rules (updated 16 Dec 2026), the submission
template, and Presage's "Telemetry & Privacy" page (SDK 3.5.0), which the challenge calls required reading.
Re-read them before publishing, in case they change.

## What they want

- A **functional app** that integrates the Presage SmartSpectra SDK and responds meaningfully to **real-time human
  signals captured through a camera**, taken somewhere new (games, wellness, accessibility, security, productivity, performance).
- At least **one live Presage signal**, "such as pulse, breathing rate, HRV, or expressions" (examples, not a closed list).
- The challenge's own starting point is the **Node.js and Electron** desktop SDK, which is what we use.
- Judges check SDK use from the **public repository and the demo video**. Both must clearly show the integration and
  the live signal(s) in action.

## Judging

| Criterion (no weights published) | How Keepstill answers it |
| --- | --- |
| Use of underlying technology | Live face points and chest breathing drive every line of the picture; breath-holds judged from the live trace; camera-quality codes pause the scan |
| Usability and user experience | One action per screen, voice with captions, keyboard and screen reader, instant Stop |
| Originality and creativity | The picture shows what a movement did, and "undo this moment" repairs it |

Ties go to the post with the most positive reactions.

## Prizes

- Overall: Best Overall Human-Sensing App (4 winners).
- Categories (optional, 3 winners each): **Best Accessibility or Wellbeing Use** (rewards "strong usability, consent, and
  responsible data handling") and **Best Game or Interactive Experience** ("live human signals change what happens on screen").
- One entry is considered for overall and both categories, but **can win only one prize**. Name categories in the
  template's "Prize Categories" section.

## Dates

| Event | Official time | Lagos time |
| --- | --- | --- |
| Start | 9 Dec 2026, 6:00 AM PST | 9 Dec 2026, 3:00 PM |
| **Deadline** | **27 Dec 2026, 11:59 PM PST** | **28 Dec 2026, 08:59 AM** |
| Winners | 14 Jan 2027 | |

The sponsor's clock is official. Proof of sending is not proof of receipt: publish well before the deadline.
The page header reads "Challenge Status: Live Ended"; the dates say it is open. Check the page yourself before publishing.

## Checklist

| Rule | Status |
| --- | --- |
| Entrant 18 or older, not in an excluded country (Nigeria is not excluded), DEV member | User to confirm |
| One person only, no team | Yes |
| One entry only; only the first submitted is judged | Publish once, only with the user's approval |
| New project, development started during the entry period (from 9 Dec); no reuse of a November entry | Started 21 Dec 2026, empty folder |
| Uses the SmartSpectra SDK with at least one live signal | Stage 0 built; stage 2 makes it live in the app |
| DEV post on the official template, tag `#presagechallenge` (template also adds `devchallenge`) | At release |
| Template sections, in order: What I Built, Demo, Code, How It Responds to Human Signals, Prize Categories (optional), Consent and Data Handling (**required**), Agent Session (optional) | At release |
| Public code repository with setup instructions | Repository to be created when the user says |
| Demo video clearly showing the SDK integration and live signal(s) | At release (no length limit stated) |
| Test login details, if the app needs a login | Not needed: no accounts |
| Written in English (non-English entries get no prizes) | Yes |
| Credit every non-generic, non-trivial use of prior work, including open-source code | Credits list below |
| No plagiarism; the entry is our original work and infringes no one's rights | Yes |
| **No diagnosis or treatment claims, no medical decision-making, no covert or non-consensual monitoring** (disqualifying) | Practice wording only, consent screen before the camera, no readiness score |
| Consent and Data Handling: how camera consent is obtained; storage, sharing, retention, deletion, SDK telemetry, optional AI use | Draft from SPEC section 16, checked against real behaviour |
| Telemetry: defaults on; we set `enableTelemetry: false` and disclose it; never call any collection "anonymous" (Presage's wording rule) | Off in stage 0 |
| AI use allowed; Agent Session upload optional | No upload planned (a transcript would carry private notes) |
| Sponsor gets a non-exclusive licence to show the entry; winners may need an affidavit and tax forms within 7 business days | For the user to note |

## Credits the rules require

Credit exactly what Keepstill uses, and nothing it does not use:
- Presage SmartSpectra Node SDK 3.5.0 (and the open-source parts its NOTICE file lists, as its licence asks).
- Every library in `package.json` and every bundled font. So far: fft.js 4.0.4 (MIT, Fedor Indutny), koffi and
  protobufjs (used by the Presage SDK), TypeScript, tsx and Vitest (development only).
- Published methods used non-trivially, such as the one-euro filter (Casiez, Roussel and Vogel, 2012).

## Conflicts settled by the rules

| Conflict | Ruling |
| --- | --- |
| Spec asks the post to credit related stillness tools; our rule says references never appear in the build | The rules require credit only for prior work and code we **use**. We use none from those tools, so no credit is owed and none is added. |
| Spec's post outline vs the official template | Use the template's headings exactly, in order. Test results, limits and credits go inside those sections (credits under "Code"). |
| Spec asks to disclose AI help | Not required by the rules, but allowed and honest: one plain line in the post. No transcript upload. |
| Repository is private until the user decides | The rules require a public repository at submission. Create and publish it only with the user's approval, before the deadline. |
| Which live signal | "Such as" means chest breathing and face points qualify. **Decided 22 Dec (user):** Keepstill also requests and shows breathing rate live, a signal the challenge names. The number is shown, never interpreted. |
