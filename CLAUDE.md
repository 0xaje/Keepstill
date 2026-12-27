# CLAUDE.md: Keepstill

Read `AGENTS.md` first. It holds the permanent rules. Use docs/PROGRESS.md for the current status. The private spec is outside the public repository.

## Notes for Claude

- Only Keepstill's own files apply here. Ignore instruction files from any other folder, and never mention or reference other projects.
- The product and repository are named Keepstill.
- The user is on Windows. Commands for the user go in PowerShell. Run npm scripts from the project folder.
- `npm run check` = type check + all tests. Run it before reporting any stage.
- Never read or print `.env`. Check only whether it exists.
- The user runs anything that needs the camera or the Presage key. Ask them to paste the `npm run analyse` output; never guess results.
- Talk in plain, simple words. One step at a time when the user must do something. Say what was tested and what was not.
- Update `docs/PROGRESS.md` and `docs/DECISIONS.md` as work finishes.
- Git: the public repository is 0xaje/Keepstill. Do not create one, commit or push until the user says so.
