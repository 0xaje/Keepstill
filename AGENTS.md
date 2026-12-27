# AGENTS.md: permanent instructions for Keepstill

Read this file and docs/PROGRESS.md first. The private SPEC is excluded from the public checkout.
Use docs/DEVELOPMENT.md, docs/DECISIONS.md and docs/COMPLIANCE.md for the public implementation and rules.

## Product objective

Keepstill lets an adult practise an MRI scan at home. Their real head movement and breathing,
read by Presage SmartSpectra from a normal webcam, change a simulated picture line by line.
They can undo one moment and watch the picture repair itself.
Position: others tell you that you moved. Keepstill shows what the movement did, and lets you undo it.

## Non-negotiable requirements

1. Follow the build order in SPEC section 24, one stage at a time. After each stage: run the checks, show the results, stop for review.
2. Never invent signals, results or blur. Every fault in a picture comes from a recorded movement. Label simulated data **SIMULATED**.
3. Never put an API key in code, logs, commits or the interface process. Keys live only in a local `.env` (or, in the app, the system's secure storage).
4. Never save video. Stage 0 recordings stay out of git.
5. `src/core` imports no Electron, React or Presage code, and has tests for everything (a test enforces the import rule).
6. Stop ends sound, scan and camera within 100 ms from any state.
7. Every screen works by keyboard and screen reader.
8. No medical claims, readiness scores, grades or comparisons with other people. Nobody under 18.
9. New project: no code from the user's earlier entries.
10. No features outside the spec without asking the user.
11. Never fabricate test results, integrations, numbers or benchmarks. Report failures honestly.

## Competition rules come first

**The official challenge rules override the spec, our working rules and any habit.** Every conflict is settled by
what the challenge asks and the tools it names. The full checklist is in `docs/COMPLIANCE.md`; re-read the official
pages before publishing.

- Presage SmartSpectra SDK Challenge: Round Two, on DEV. Deadline **27 Dec 2026, 11:59 PM PST = 28 Dec 2026, 08:59 Lagos**.
- A functional app using the SmartSpectra SDK and at least one live Presage signal from a camera. Judged on use of the
  technology, usability and user experience, and originality. Judges verify from the public repo and the demo video.
- One person, one entry, only the first submitted is judged. New project, started during the entry period. English.
- DEV post on the official template, tag `#presagechallenge`. "Consent and Data Handling" section is required.
- Disqualifying: diagnosis or treatment claims, medical decision-making, covert or non-consensual monitoring, plagiarism.
- Credit every non-trivial use of prior work and open-source code we actually use.

## Platform integration: Presage SmartSpectra

- `@smartspectra/node-sdk` **3.5.0**, pinned. Telemetry off (`enableTelemetry: false`). No heart metrics requested.
- Metrics: `FACE_LANDMARKS` (head position), `CHEST_BREATHING` (breath-holds), `BREATHING_RATE` (shown live as a
  named challenge signal, never interpreted or judged), optional talking flags (developer checks only).
- The SDK runs in its own process, never in the interface process (the SDK's stock Electron recipe passes the key to the renderer, which our rules forbid).
- Check SDK behaviour against the installed package (`node_modules/@smartspectra/node-sdk/js/*.d.ts`) and official docs. If the spec and SDK disagree, tell the user before continuing.
- Credit Presage clearly in the app, README and post.

## Coding standards

- TypeScript, strict mode, `noUncheckedIndexedAccess`. ES modules. Node 24 LTS.
- Tests: Vitest for logic, Playwright for the interface. `npm run check` must pass before any stage is reported.
- Pure logic in `src/core`; Electron, React and Presage only at the edges.
- Small, readable modules. Every tuning number names its source (spec section) or says it is a starting value.

## Security and privacy

- Context isolation, sandboxing and a small typed bridge. The interface never receives the API key or raw face points.
- Video stays in memory. Face points and traces are cleared when results close; the SDK checks keys, counts usage and may send measurements under its terms. See docs/PRIVACY.md.
- No accounts, analytics, advertising or AI services.
- Measure and publish real network traffic.

## Design standards

- The darkroom idea and the amber developing line (SPEC section 19). Colours, type sizes, spacing and motion as specified.
- Never colour alone: movement is a triangle, breath a wave, speech a bar, waiting hatching.
- No live warning when the person moves during a scan. No closed tunnel by default.
- Wording per SPEC section 20: never "failed", "good job", "perfect" or "ready".
- Nothing generic: no card grids, decorative gradients, badges or filler text. Motion only when it tells the person something.

## Development boundaries

- Ask before: spending money, handling credentials, making anything public, creating or pushing a repository, publishing the post, or changing scope.
- Only stop processes you started.
- Other projects and products may be studied to build better, but no trace of them goes into what we build: no names, links, code, text, design or files in the app, code, docs, repository, video or post. Required credits (Presage SDK, libraries, fonts) are the only outside names allowed.
- Private briefs, strategy and raw recordings stay out of the public repository.

## Where things live

| File | Purpose |
| --- | --- |
| `docs/SPEC.md` | Full specification (private brief: review before any public repo) |
| `docs/COMPLIANCE.md` | Official challenge rules, checklist and conflict rulings |
| `docs/PROGRESS.md` | What is done, what is next, blockers |
| `docs/DECISIONS.md` | Decisions and why |
| `docs/STAGE0.md` | How to run the stage 0 signal tests |
| `README.md` | Public documentation |
| `CLAUDE.md` | Agent-specific notes |
