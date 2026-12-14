# Free Ground (short brief, loaded every session)

A free, fully offline, clean document toolbox + universal viewer/editor. Web (PWA), extension, desktop, mobile; one shared TypeScript codebase. Not a business. Clean beats complete. Nothing is built yet unless the repo says otherwise.

Full details: `FREE_GROUND.md`. **Do not read all of it by default.** Read only the section the task needs:
- 1-3 mission, roles, PRD | 4 principles | 5 UX flow | 6 features (PDF locked list is inside) | 7 DFD
- 8 architecture | 9 stack (decided vs TBD) | 9b low-end performance | 10 scaffolding | 11 testing
- 12 quality bar | 13 how to work | 14 what not to do | 15 interview prep | 16 open questions | 17 decision log

## Layout and commands
`core/` = pure tool logic + registry (no UI); `ui/` = thin React shell; `tests/` + `core/**/*.test.ts`; `spikes/` = throwaway experiments; `test-files/` = private fixtures (gitignored).
`npm run dev` | `npm run build` (type-check + build) | `npm test` | `npm run preview`. To add a tool: one entry in `core/registry.ts` + one file `core/tools/<id>.ts` (file name = tool id, exports `run`) + a test. New tools start as Beta.

## Hard rules (always apply)
- Offline only. No server, accounts, uploads, analytics, telemetry, remote fonts/scripts/calls. CSP blocks all network. Extension: no host permissions. Files in memory only unless the user saves.
- Never add our name, watermark or metadata to a user's file; never rename without consent. Output naming is the user's choice (replace / suffix / custom).
- Main home grid = Stable tools only. Beta/Alpha go in a labeled "Early Access/Labs" section with the "may break" notice.
- Build Easy-Medium only. Hard items and the PDF "held back" list wait for the owner.
- Tools are pure functions `(files, options) -> result files`; no UI inside. One tool registry drives home, search, tags, routing. Heavy engines load lazily in Web Workers.
- Target: low-end phones (India). Tiny shell, lazy tools, memory-aware, show download sizes.
- Decided stack: TypeScript, Vite, React, plain CSS. PDF: pdf.js + @cantoo/pdf-lib (provisional). MuPDF ADOPTED 2026-12-14 for heavy PDF jobs only (FREE_GROUND.md 9c): lazy-load it, always free WASM objects with destroy(), keep the project AGPL-compatible open source. Check docs/version/license before installing anything; never invent library behavior.

## How to work
- The owner owns vision, UX, DFD and decisions; you write the code. Ask or propose on UX; never redesign alone.
- Before changing anything big, say in 2-3 lines what you'll do and wait for OK. Give a recommendation, not a survey.
- Smallest complete change. Tests for non-trivial logic; fixture test for file tools. Verify by running; report failures with real output.
- Explain in plain words how each piece works (DFD, registry, which library does what) so the owner can explain it in interviews.
- Privacy check on every change: any network call, tracking, permission or stored data? Flag it.
- End replies with what you skipped/didn't verify and any risk.

## Token saving
- Start tasks on Sonnet; switch to Opus only for risky design, spikes, hard bugs after two failed tries, or the final privacy review.
- One session per task. Don't reprint whole files; use small edits. Plan first on big tasks.
- When a decision is made, add one line to the decision log in `FREE_GROUND.md` section 17 and update the relevant section.
