# Compliance: Presage SmartSpectra SDK Challenge, Round Two

**The challenge rules come first.** Where the spec, our own working rules or a habit disagree with them, the challenge wins.
Sources read on 22 Dec 2026: the challenge page (dev.to/challenges/presage-2026-12-09), the contest rules
(dev.to/page/presage-2026-12-09-contest-rules), the DEV general official rules (updated 16 Dec 2026), the submission
template, and Presage's "Telemetry & Privacy" page (SDK 3.5.0), which the challenge calls required reading.
See the [official challenge](https://dev.to/challenges/presage-2026-12-09) for the rules.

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
| Use of underlying technology | Live face points and chest breathing drive every line of the picture; chest movement is shown without a pass/fail verdict. Missing signals pause collection or trigger a retry |
| Usability and user experience | Captioned guide, keyboard controls, movement table and Stop |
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

[Published entry](https://dev.to/0xaje/keepstill-lets-you-practise-an-mri-scan-at-home-and-undo-a-head-turn-4okf) · [Video](https://youtu.be/fsFH2bv4f2M)

## Checklist

| Rule | Status |
| --- | --- |
| Entrant 18 or older, not in an excluded country (Nigeria is not excluded), DEV member | User to confirm |
| One person only, no team | Yes |
| One entry only; only the first submitted is judged | One published DEV entry |
| New project, development started during the entry period (from 9 Dec); no reuse of a November entry | Started 21 Dec 2026, empty folder |
| Uses the SmartSpectra SDK with at least one live signal | Live head movement and chest trace. The test page also displays breathing rate |
| DEV post on the official template, tag `#presagechallenge` (template also adds `devchallenge`) | Published on 27 December 2026 |
| Template sections, in order: What I Built, Demo, Code, How It Responds to Human Signals, Prize Categories (optional), Consent and Data Handling (**required**), Agent Session (optional) | Published on 27 December 2026 |
| Public code repository with setup instructions | [Public repository and setup](../README.md#install-and-run-windows) |
| Demo video clearly showing the SDK integration and live signal(s) | Published on YouTube and embedded in the post |
| Test login details, if the app needs a login | Not needed: no accounts |
| Written in English (non-English entries get no prizes) | Yes |
| Credit every non-generic, non-trivial use of prior work, including open-source code | Linked from Code |
| No plagiarism; the entry is our original work and infringes no one's rights | Yes |
| **No diagnosis or treatment claims, no medical decision-making, no covert or non-consensual monitoring** (disqualifying) | Practice wording only, consent screen before the camera, no readiness score |
| Consent and Data Handling: how camera consent is obtained; storage, sharing, retention, deletion, SDK telemetry, optional AI use | Included in the post and [privacy notes](PRIVACY.md) |
| Telemetry: defaults on; we set `enableTelemetry: false` and disclose it; never call any collection "anonymous" (Presage's wording rule) | Off in the app and stage 0 |
| AI use allowed; Agent Session upload optional | No upload planned (a transcript would carry private notes) |
| Sponsor gets a non-exclusive licence to show the entry; winners may need an affidavit and tax forms within 7 business days | For the user to note |

## Implementation and attribution

The Code section links to [architecture and credits](DEVELOPMENT.md). The published post carries DEV’s
AI-assisted label. The app itself does not use AI Insights or an external AI service.
The demo pairs the live signal readings with footage from a separate phone recording.
The optional agent session was omitted. Keep private recordings and API keys out of submissions.
