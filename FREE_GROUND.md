# Free Ground: Complete Project Document

Status: brainstorm finished 2026-12-13. Nothing is built yet. This is the single source of truth (it replaces MASTER_PROMPT.md).

**How to use:** paste this whole file at the start of any Claude session, then add today's task. If it conflicts with a later message from the owner, the owner's latest message wins and this file gets updated. Sections marked **PLACEHOLDER** are filled in as we build.

---

## 1. Mission

Free Ground is **not a business**. It exists to remove a real, daily pain the owner faces: a different app for every file type, messy and online-only tools, converters that take your data and brand your files. The goal is for people to know someone built the simple, clean, free, offline answer. No monetization, no growth hacks, no upsells. Success = a user solves their problem quickly and cleanly.

Design consequence: **clean beats complete.** Other tools may cover more; ours must be the easiest and most trustworthy to use.

## 2. Who does what

- **Owner:** vision, ideation, UX/UI, DFD/PRD/architecture understanding, feature priorities, every final decision, and judging output quality on real documents. The owner must be able to explain how it works (interviews, guiding the AI).
- **Claude:** writes all source code, tests and tooling; explains how every part works in plain language; proposes options with a recommendation; flags risks honestly. Never redesigns the UX alone: ask or propose, then wait.

## 3. Product overview (PRD)

**Problem:** document tasks are scattered across many apps and sites. Online tools upload private files, rename them, add branding, and are cluttered. Opening a plain xlsx, docx, md or txt needs a different app each time.

**Solution:** one clean, offline toolbox and universal viewer/editor. Drop any common file, pick a tool or view/edit it, save it your way. Nothing leaves the device.

**Users:** students, office workers, anyone handling PDFs, images and documents, especially people who care about privacy or have no internet.

**Platforms (core requirement):** PC (Windows/Mac/Linux), mobile (Android and iOS), web (installable PWA), browser extension. One shared codebase.

**Goals:** simple UI; provably private; free forever; reliable Stable tools; honest labeling of unfinished tools.

**Non-goals:** no accounts, cloud, sync, collaboration, ads, analytics, paywalls; no Hard-rated features until the owner says so; no competing with Office on fidelity.

**Success measures (not revenue):** a first-time user completes a task in under a minute; works with Wi-Fi off; zero network requests (verifiable); Stable tools pass the done criteria.

## 4. Non-negotiable principles

1. **Offline only.** No server, accounts or uploads. "Upload" in the UI means "choose a file from disk".
2. **Zero data collection.** No analytics, telemetry, tracking, remote fonts, CDN scripts or remote calls. Bundle everything.
3. **Provable privacy.** Strict CSP blocking all network requests (`connect-src 'none'`). Extension requests **no host permissions**. Files stay in memory unless the user saves them.
4. **Free forever.** No paywalls, gating or nag popups. One optional "Support this project" link to an external donation page. No payment handling in the app.
5. **The user's file is the user's file.** Never inject our name, watermark, branding or metadata. Never rename a file without consent.
6. **Clean and simple.** Fast and light. Heavy modules (OCR, Ghostscript, etc.) load lazily and run in Web Workers so the UI never freezes.
7. **Honest.** Unreliable tools are tagged Beta/Alpha. If a platform can't do something, the UI says so.

## 5. UX flow (owner's design)

1. **Home:** search bar + grid of tools. The main grid shows **Stable tools only**. Beta/Alpha tools live in a separate, clearly labeled section ("Early Access" / "Labs") below or behind a toggle, never mixed into the main grid. Each Beta/Alpha tool carries its tag and this notice: "This tool is in early development. It may break or not meet your expectations. We are working to make it better." The notice shows on the tool card AND on the tool page before the user runs it. Search results show the same tags.
   - **Promotion rule:** a tool becomes Stable only when it passes the done criteria (section 12). One broken tool must never make the whole app look bad.
2. **Tool page:** completely clean, one drop zone accepting **paste, drag-and-drop, or "Choose file"**. Options only if the tool needs them, collapsed by default.
3. **Process locally:** progress with Cancel, then a result with name, size before/after, and a Save button.
4. **Output naming** (user's choice, remembered):
   - **Replace original** (same name, optimized)
   - **Keep original, add suffix** (default, e.g. `policy1_FreeGround.pdf`; suffix editable or removable)
   - **Custom name** typed by the user
   - Later: custom pattern like `{name}_{tool}_{date}`
5. **Donation page:** a single plain link, never gating anything.
6. **Settings (small):** output naming, suffix, theme (light/dark/system), language.

**Platform limits to show honestly:** "Replace original" fully works only in the desktop app and Chromium browsers (File System Access API, with permission). Elsewhere the result saves as a new file and the UI says so. Mobile: touch-first, big tap targets, memory warnings on big files, chunked processing; camera scan and "Open with" are native perks.

## 6. Feature catalogue and phases

Rule: build everything rated Easy to Medium. Anything Hard waits for the owner's research. Do not start a later phase before the earlier one is solid.

### Phase 1 (Stable target)
**Note: for everything PDF, the "PDF scope (locked list)" subsection below overrides the PDF bullets here.**
- **PDF organize:** merge; split (range / every N / size / bookmarks); extract, delete, duplicate, reverse, reorder pages; rotate; add blank pages; crop; page size; remove blank pages; n-up and booklet.
- **PDF optimize:** compress (levels); compress to a target size; grayscale; downsample; linearize; strip metadata; basic repair.
- **PDF security:** add/remove password (known password); remove edit/print restrictions; sanitize (hidden data, metadata, attachments, JS); true redaction (delete the text underneath, not just cover it).
- **Convert:** PDF to images; extract images/attachments; images to PDF; PDF to text/Markdown/HTML (basic); text/Markdown/HTML/EPUB to PDF.
- **Images:** compress; compress to target KB; convert (JPG/PNG/WebP/AVIF); HEIC to JPG; resize/crop/rotate/flip; remove EXIF; ID/passport presets; batch.
- **Utilities:** DOCX to text/HTML/Markdown; Markdown to DOCX; CSV/XLSX/JSON; ZIP; compare two PDFs; metadata/word count; QR generate/read; file hash.
- **Product features:** presets ("email size", "print quality"); batch queue; chains; before/after size and preview; cancel/progress; CLI (same core in Node); UI translation; dark mode; shortcuts; accessibility.

### Phase 2 (Beta)
OCR (image to text, scanned PDF to searchable PDF); camera/phone scan to PDF; background removal (optional local model download); the Editor and Universal Viewer items below marked Beta.

### Phase 3
Browser extension (right-click "Compress this PDF", full tab) and desktop app (Tauri), then mobile. Folder watch is desktop only.

**"My Files" screen (owner-approved 2026-12-14; build with the desktop and Android apps, not the web/extension).** Design base: concept 04 "File Desk".
- What it does: after the user gives permission, list the documents in the chosen places, grouped: All / PDF / Word / Excel / Images / Text. Tap to open in the reader or send to a tool.
- How (decided): the user **picks folders** (Downloads, Documents, WhatsApp Documents, Desktop suggested). No full-device scan.
  - Desktop (Tauri): only the folders the user adds.
  - Android: system folder picker with a remembered permission (works on all versions, Play-safe). "All files access" (MANAGE_EXTERNAL_STORAGE) maybe later, only if Google Play policy allows it for this app; check the policy then.
  - iPhone: cannot scan; the user picks folders in the Files app and we remember them ("Your folders").
  - Web/extension: not offered (a web page can only open one picked folder while the tab is open). Optional: a desktop-Chrome "Open a folder" preview to try the screen design early.
- Privacy rules: nothing leaves the device; store only a list (name, size, date, type, location) to draw the screen, never file contents; list stays on the device; a visible "Forget everything" button; the user sees and controls every included folder. First feature that stores anything about the user's files, so it is opt-in.

### Editor section (owner's feature)
Purpose: let users edit their own documents (fix a typo in a CV, update a date/address, correct a name on a form) with a free, proper tool.
- **Easy (build):** add text box/image/shape/drawing/signature (visual); whiteout; highlight/underline/strike/notes; fill and flatten forms; delete/rotate/reorder pages.
- **Medium (build, tag Beta):** find and replace text in PDF (find text and its position/size/color, truly remove the old text from page content, draw new text in the closest matching font; click-a-line-and-retype uses the same technique); find and replace in DOCX/XLSX/PPTX via their XML (text split across runs must be handled); basic image editing; plain text/Markdown editor.
- **Honest limits (show in UI):** the original font is often a subset missing needed letters, so replacement may use a close font or one the user picks. Show a "font changed" warning. Never present an edit as perfect when it is not.
- **Unknown, prototype first:** whether the chosen PDF library can reliably remove text from page content streams.
- **Ethics:** a tool for editing your own documents. No features aimed at hiding or faking edits (no forging modification history). Metadata sanitize is a privacy feature, not an evasion feature.

### Universal Viewer/Editor (owner's feature)
Flow: drop/paste/open a file -> detect type by extension AND file header -> open matching viewer -> offer edit if supported -> save with the user's naming preference. Desktop/mobile apps register as an "Open with" handler.
- **View (Easy-Medium):** txt, md (rendered + source), csv/tsv (table), json/xml/yaml (tree + text), html (sandboxed, scripts disabled), code (syntax highlight), images, PDF, DOCX (converted to HTML, approximate), XLSX/XLS/ODS (grid with sheet tabs), ZIP (list/extract), audio/video (native player), EPUB, RTF.
- **View (Beta):** PPTX/ODP (approximate slides, "layout may differ").
- **Edit (Easy):** txt, md (live preview), json, csv, code.
- **Edit (Medium, Beta):** XLSX/CSV cell values (formulas/styles may not fully survive; warn), DOCX/PPTX find-and-replace text only.
- **Rules:** always warn when a viewer is approximate; never silently drop content on save; unsupported types say "can't open this yet" and never upload anything.

### PDF scope (locked list, owner-approved 2026-12-13)
Built only with **pdf.js** (read/render) and **@cantoo/pdf-lib** (build/modify). No MuPDF needed for this list.

- **Organize:** merge; split (page range / every N / by bookmarks); extract, delete, duplicate, reverse pages; reorder (drag thumbnails); rotate; add blank pages; crop; change page size; n-up; booklet.
- **View and read:** PDF viewer (thumbnails, zoom, text search, bookmarks); open a password-protected PDF with a known password (view only); page and word count; compare two PDFs (text diff, Latin text).
- **Convert:** PDF to images (PNG/JPG, chosen DPI); images to PDF (page size, margins, order); PDF to plain text (simple documents, Labs).
- **Edit (visual, original text untouched):** add text box (Latin letters first); add image; shapes and drawing; signature (drawn/typed/image, visual only); whiteout; highlight, underline, strike-through (drawn on top); watermark (the user's own); page numbers, header and footer.
- **Metadata:** view and edit; clear standard fields (named honestly: NOT a full sanitize).
- **Compression (owner's high-priority need), three levels, built without MuPDF:**
  1. **Light:** clean rewrite, drops unused data. Small saving, no quality loss. Stable target.
  2. **Smart (keeps text):** find embedded images, shrink and re-encode, put them back. Big saving on scans/photo PDFs; JPEG images first, other image types skipped. Labs first.
  3. **Strong (flatten):** render each page to an image at chosen quality and rebuild the PDF. Biggest, most reliable shrink on scans; text is no longer selectable or searchable, so the UI must say so and never apply it silently. Stable target after real-file testing.
  - **Compress to target size** ("under 200 KB"): loops on level 3 (later level 2), adjusting quality/resolution until the size fits. Labs first.
  - Honest limits: text-only PDFs barely shrink. Process one page at a time in a Worker with progress and Cancel, release memory as we go, and warn when a big file will be slow on a weak phone.

**Held back (not cancelled; MuPDF is now adopted, so find-and-replace, true redaction, sanitize/repair, passwords and smart compression can move forward as Beta/Labs once Phase 1 is solid; the rest still wait for research):** find-and-replace text; true redaction, sanitize and repair; add/remove passwords and remove restrictions; linearize; fill/flatten forms; remove blank pages; extract embedded images/attachments; PDF to Markdown/HTML; text/Markdown/HTML/EPUB to PDF; split by file size; sticky-note comments; adding Hindi/Indian-script text (letter-joining risk); MuPDF itself is adopted (see 9c), so the project must stay AGPL-compatible open source.

### Out for now (Hard)
PDF to DOCX/PPTX/XLSX; DOCX/PPTX/XLSX to PDF; AI upscaling; editing scanned PDFs; paragraph-level re-flow editing; full Word-style editor; full PPTX slide editing; exact-fidelity Office rendering; Excel formula parity; macros; certificate-based digital signatures; PDF/A and PDF/UA validation; handwriting OCR; local AI chat/summarize; iOS extension. (If PDF to DOCX is revisited: standalone layout-reconstruction library against a 50-100 PDF test corpus with a scoring script.)

## 7. Data flow (DFD) -- DRAFT, owner to finalize

The owner designs the final DFD. This is Claude's text draft of the flow described in brainstorm, so we can talk about it.

**Level 0 (context):** User -> [Free Ground] -> User. External entities: only the user and their local file system. **No other entity exists.** There is no server, cloud, analytics or third party.

**Level 1 (processes):**
1. **Select tool:** user types in search or clicks a tile; registry returns matching tools (data: tool registry, in memory).
2. **Receive file:** paste / drag-drop / Choose file -> file bytes held in memory; type detected from extension + header.
3. **Process:** the tool (a pure function in a Web Worker) takes (files, options) and returns result files; progress and cancel flow back to the UI.
4. **Name and save:** apply the user's naming preference (replace / suffix / custom) -> save to the user's disk (or download as new file when overwrite isn't possible).

**Data stores:** (a) tool registry (static config, shipped with the app); (b) user preferences (naming mode, suffix, theme, language), stored locally on the device only; (c) files: **memory only**, discarded after saving or closing. No database.

**Trust boundary:** everything runs inside the user's device. The CSP blocks all outbound network requests, so the boundary can be verified by anyone with Wi-Fi off or the browser's network panel.

```
User --file/paste/drop--> [2 Receive file] --bytes--> [3 Process (Worker)] --result--> [4 Name & save] --file--> User's disk
User --search/click-----> [1 Select tool] --tool id--> [3 Process]
[Tool registry] -> [1]      [Preferences (local)] -> [4]
```

## 8. Architecture rules

- **TypeScript**, one shared core. Tools are pure functions: `(files, options) -> result files`, no UI inside.
- **Tool registry:** one config file lists every tool (id, name, icon, description, status tag, keywords, supported platforms, lazy loader). Home, search, tags and routing are generated from it. Adding a tool = adding one entry.
- UI is a thin layer. No tool-specific code in the shell.
- Heavy work runs in Web Workers; heavy modules load lazily.
- Extension uses a full tab or side panel, not the small popup.
- Never assume desktop-only APIs in the shared core; each feature declares which platforms it supports.
- Prefer existing, well-maintained libraries; don't rewrite what exists. No dependency for a few lines of code. Check licenses (Ghostscript and MuPDF are AGPL, so the project must stay open source).

## 9. Software stack -- PLACEHOLDER (to decide together)

Nothing below is decided or verified. Before using any item, Claude must check the current docs, version, license and that it works offline. The owner must be able to explain the final choices, so each gets a "why" when decided.

| Layer | Candidates | Decision | Why (fill when decided) |
|---|---|---|---|
| Language | TypeScript | **DECIDED** | Shared core across 4 platforms; types keep tool interfaces safe |
| Build tool | Vite | **DECIDED** | One codebase builds web + extension + desktop shell; splits heavy modules so they load lazily |
| UI framework | React (plain CSS with variables, no big UI kit) | **DECIDED** | Biggest ecosystem for viewer/editor parts, widely known, AI writes it reliably. UI is a thin layer, so it can be swapped later (e.g. Preact, a much smaller React-compatible option) without touching tools |
| Offline web | PWA + service worker | TBD | |
| PDF edit/build | @cantoo/pdf-lib (original pdf-lib is unmaintained; Cantoo fork is active) | **PROVISIONAL** | Active fork. Still to verify: license and that every listed tool works |
| PDF render/text | pdf.js (Apache-2.0) | **PROVISIONAL** | Standard, widely used. Check current version on npm before installing |
| PDF heavy engine (redact, text removal, repair, passwords, smart compress) | MuPDF WASM v1.28.6 (AGPL-3.0-or-later) | **DECIDED (2026-12-14)** | Spike (section 9c) worked for text replace, compression, passwords, repair. Costs accepted: AGPL (project stays open source), ~3.6 MB compressed lazy download, careful memory handling (always `destroy()` WASM objects). Used for heavy jobs only. qpdf/Ghostscript not needed so far |
| OCR | tesseract.js | TBD | |
| Image codecs | Squoosh codecs, canvas, a HEIC decoder | TBD | |
| Office files | SheetJS (xlsx), mammoth (docx view), docx (docx write), JSZip | TBD | |
| Markdown/text | a Markdown renderer + code editor component | TBD | |
| Desktop | Tauri | TBD | |
| Mobile | Tauri mobile or Capacitor | TBD | |
| Extension | Manifest V3 | TBD | |
| Tests | Vitest + Playwright | TBD | |
| Languages (UI) | an i18n library | TBD | |

## 9b. Performance and low-end devices (owner's target: ~70% of users on low-end devices, India)

- **App shell stays tiny.** Home, search and the tool grid must load fast on a cheap phone. Set a size budget for the shell and check it on every build (target to be fixed and measured once scaffolded; not yet verified).
- **Everything heavy is lazy.** Each tool's engine (PDF engine, OCR, image codecs, HEIC, background-removal model) loads only when that tool opens, never at startup.
- **Download once, then offline.** The service worker caches what the user has used, so mobile data is spent one time. Show the size before any big first-time download ("This tool downloads about X MB once").
- **Optional heavy extras** (OCR language packs incl. Hindi/regional, background-removal model) are separate downloads the user chooses, never bundled by default.
- **Memory-aware:** warn before big files on phones, process in chunks/pages, run in Web Workers, release memory after saving, and fail gracefully ("this file is too big for this device") instead of crashing.
- **Light UI:** no heavy animations, no big UI kit, no remote fonts (system fonts or one small bundled font).
- **Test on a low-end target:** throttle CPU/memory in dev tools and test on a real low-RAM Android phone before calling anything Stable.
- Some tools are heavy by nature; label them ("works best on desktop") instead of hiding it.

## 9c. MuPDF spike results (2026-12-14, throwaway code in `spikes/mupdf/`, run in Node, NOT in a browser or on a phone)

**Package:** `mupdf` 1.28.6, license AGPL-3.0-or-later. WASM engine 10.4 MB raw / 3.6 MB brotli; JS glue about 100 KB. Must be lazy-loaded.

**What worked**
- **Open/repair:** all valid test PDFs open in under 150 ms (150 pages in 3 ms). The truncated file was repaired (2 pages recovered). The fake and 0-byte files throw clean errors. Password-protected files are detected.
- **Text find and replace:** on the six-styles name file, all 6 hits were found, removed from the page content (the raw bytes no longer contain the old name) and replaced. **Not matched:** the new text came out plain black Helvetica, not the original bold/italic/navy. Fix is possible (read each character's font, size and colour first, then pick the closest base font) but is unverified, as is the case where the original font lacks a needed letter.
- **Compression (our own image recompression using MuPDF to decode, resize and re-encode as JPEG; settings not tuned, JPEG quality 55-60, longest side 1240-1800 px):** Adobe scan 39.2 to 11.3 MB (71% smaller, 15 s), Hindi newspaper scan 10.4 to 6.2 MB (40%), invoice 259 to 132 KB (49%), Statesman 5.1 to 2.7 MB (46%). MuPDF decodes non-JPEG images too, so the earlier worry about "JPEG only" is resolved. Plain "clean rewrite" saved about 0% on these files. Only a low-resolution look at one page was done; quality at full size is unchecked.
- **Hidden data strip:** the 200 MB file is 174 MB of hidden Photoshop round-trip data (`/PieceInfo`). Removing it gave **200.2 MB to 12.2 MB with pixel-identical rendering**. Candidate tool "Remove hidden app data" (warn: the file can no longer be reopened with Photoshop layers).
- **Passwords:** wrong password rejected, right one accepted, decrypt-on-save and AES-256 add-password-on-save all worked.
- **Text extraction:** Unicode Hindi comes out correct. The newspaper called Dainik Statesman is actually **Bengali** and comes out partly garbled (legacy font mapping, missing characters). Image-only pages (Hindi newspaper, Adobe Scan page 1, the invoice) return no text at all, so the editor must detect "this PDF has no text".

**Problems found**
- **Memory:** without explicitly freeing objects (`destroy()`), running several files in one process died with "malloc failed". With explicit freeing, all four files ran fine. Every tool using MuPDF must free pixmaps, images, objects and documents itself.
- **Big files:** opening the 200 MB file used about 680 MB of RAM in Node (file bytes plus WASM copy). A low-end phone will not cope; we need size limits and a clear message. Unmeasured on a real phone.
- **Speed:** timings are from a desktop PC; a low-end phone will be much slower (unmeasured).

**Not tested:** redaction on images, forms, linearize (option exists in the engine), HTML export, EPUB opening, running inside a browser Worker, the WASM memory ceiling, the full-resolution look of recompressed scans.

**What adopting MuPDF would unlock:** PDF find-and-replace (Beta), true redaction, add/remove passwords, repair, smart compression (level 2), hidden-data removal. **Cost:** the project stays open source (AGPL); about 3.6 MB lazy download; careful memory handling.

**Recommendation (owner decides):** adopt MuPDF, lazy-loaded, for the heavy jobs only; keep pdf.js and @cantoo/pdf-lib for everyday tools.

## 10. Scaffolding -- DONE 2026-12-14 (first version)

**What exists** (run from the project root: `npm run dev`, `npm run build`, `npm test`, `npm run preview`):
- `core/` pure logic, no UI: `types.ts` (tool contract), `registry.ts` (the ONE tool list; search; Stable vs Early Access split), `naming.ts` (replace / suffix / custom, keeps Hindi names), `run.ts` + `worker.ts` (every tool runs in a Web Worker, with progress and Cancel), `tools/merge-pdf.ts` (first tool).
- `ui/` thin React layer: `Home` (search, Stable grid, labeled Early Access section), `ToolPage` (drop zone, ordering, progress, result, naming choice, save), `DropZone` (drag-drop, paste, Choose file), `prefs.ts` (stores only the naming choice), `save.ts` (download, or replace-in-place where the browser allows), plain `styles.css` (light/dark, 44 px tap targets).
- Privacy: the built page carries a CSP with `connect-src 'none'`. Verified in a real browser: a full merge made only 4 same-origin requests for the app's own files and nothing else.
- Tests: 18 passing (naming, registry, merge on generated PDFs, merge on real files, password-protected file rejected clearly). The real-file tests skip themselves when `test-files/` is absent.
- Merge PDF adds no metadata of ours: the merged file has no Producer, Creator, date or tool name (tested). Output opens in pdf-lib and in MuPDF without repair.

**Tools promoted to Stable 2026-12-27** (all 21 in the registry, plus the reader for PDF, Word, Excel, text, pictures and ZIP). Checked against section 12: real and hard sample files, output compared in Poppler, Word and Excel, a 200 MB PDF and 130 MB of photos without freezing, offline, no network calls. Still Beta: PowerPoint (an outline of words and pictures, not the slide) and e-books (too few real samples); see `BETA_KINDS` in `ui/viewer/kinds.ts`. Not done: a real low-RAM phone (only a 6x slowed browser).

**Offline PWA DONE 2026-12-14.** `vite.config.ts` writes `dist/sw.js` after every build from `scripts/sw.template.js` (file list + a content hash as the cache name). First visit stores all app files (about 10, under 0.4 MB compressed); after that the app loads and merges with the server switched off (verified in a real browser: server stopped, fresh page load, 2 PDFs merged). Footer says "Ready to use offline." only once storage has finished. Rules: same-origin GET only, cache first, new versions wait until all tabs close (no half-old pages), files over 2 MB (future WASM engines) are cached the first time they are used. Manifest and 3 PLACEHOLDER icons (blue square, white page; owner to design the real one; `node scripts/make-icons.mjs` regenerates). Fixed on the way: tool code was built twice; now each tool file in `core/tools/` loads only when it runs (file name = tool id). Bug found by the offline test: cached files did not match because of `Vary: Origin`; fixed with `ignoreVary`.

**Tools added 2026-12-14 (all Beta, pdf-lib only):** Split PDF (one number = every N pages; ranges = one file per range), Extract pages, Delete pages, Rotate PDF, Reverse pages, Images to PDF (JPG/PNG, type read from file header; page = picture size or A4), Remove PDF metadata (info block + XMP; not a full sanitize). Tool pages got a generic options block (`options` in the registry: text or select fields). 34 tests pass. FIXED same day: Split/Extract/Delete made parts bigger when pages share one resource list (invoice 259 KB became 514 KB); `dropUnusedXObjects` in `core/pdfutil.ts` now trims each page's picture list on the source before copying (now 258 KB; regression tests included). Known limits: only pictures/forms drawn directly by the page are tracked; a page that looks unusual is left as is; other shared data (fonts) is not trimmed yet. Known issues: (2) Multi-file output + "Replace the original" makes no sense; needs a UX decision. (3) Updates: a new build only shows after all tabs are closed (by design); consider an "Update ready, reload" prompt.

**Known gaps / next steps:** not yet tried on a real phone or as an installed app; update flow (new version shown after closing all tabs) not tested; no LICENSE file yet (owner to confirm AGPL-3.0); no donation link (destination undecided); MuPDF not wired in yet (needs `'wasm-unsafe-eval'` in the CSP); extension and desktop shells not started. Shell size at this point: about 72 KB gzipped JS + 1 KB CSS.

**Original proposal (kept for reference):**

Proposed first step, to be confirmed by the owner before any code is written: a Vite + TypeScript project with the tool registry, the home screen (search + Stable grid + Labs section), one clean tool page, and **Merge PDF working end to end** (Worker, naming preference, save). Then the extension build of the same core.

Proposed folder shape (illustrative only):

```
free-ground/
  core/        pure tool functions + registry (no UI)
  ui/          home, tool page, viewer, settings
  extension/   MV3 manifest + build config
  desktop/     Tauri shell (later)
  cli/         Node command line (later)
  tests/       fixtures + corpus + scorer
  docs/        this file, DFD, architecture notes
```

## 11. Testing plan -- PLACEHOLDER

- A fixture corpus of real files (PDFs of many kinds, images, docs, spreadsheets), 50-100 over time.
- **Where:** `test-files/` (77 synthetic files, 104.7 MB, generated with ChatGPT, see `test-files/INVENTORY.md`; the test PDF password is listed there). Never commit it to a public repo (gitignore it).
- **Real files received 2026-12-14** in `test-files/real/` (see `NOTES.md` there): Hindi newspaper scan (image-only, 14 pp), Adobe Scan (44 pp, JPEG), Dainik Statesman (12 pp, text + JPEG), 200 MB single-page Photoshop PDF.
- **Finding:** the Hindi newspaper's images are not JPEG, so compression level 2 as written ("JPEG first, others skipped") would skip them. Consider decoding Flate images too (browsers have a built-in decompressor) or rely on level 3. To verify when we build level 2.
- **Still missing (must be real, not generated):** PDFs from other makers (Word, Google Docs, LaTeX), a black-and-white/dark scan, Tamil/Bengali/other regional PDFs, a real iPhone HEIC photo with location data, a real low-end Android phone, and 5-10 of the owner's real tasks.
- Every file tool gets a fixture-based test. Non-trivial logic gets a small test.
- Privacy test: automated check that the built app makes zero network requests.
- For the editor and any converter: a scoring script (render back to image, compare, text diff) so changes are measured, not guessed.

## 12. Quality bar

**Status tags:** Stable (tested, safe to rely on) / Beta (works often, may fail on complex files) / Alpha (experimental).

**Done criteria for a tool to be Stable:**
- Works on at least 5 real sample files
- Output opens correctly in common viewers
- A 100MB+ file doesn't freeze the UI
- Works with no internet connection
- Privacy checklist passed

**Privacy checklist (every change):** any network call? any analytics/telemetry? any remote asset? any new extension permission? any stored data beyond local preferences? If yes to any, stop and flag it.

## 13. How Claude must work

- **Smallest complete change.** No unrequested features, options or abstractions. Name what was skipped in one line.
- **Explain as you go.** The owner must understand the flow, so after each piece say in plain words what it does, how it connects to the DFD and registry, and which library does what.
- **Ask before big decisions** (new dependency, new tool, UX or architecture change), with a recommendation, not a survey.
- **Tests:** non-trivial logic gets a test; file tools get a fixture test.
- **Verify before claiming done.** Run it, report failures with real output. Never claim a tool works on files not tested.
- **Never invent library behavior or versions.** Check real docs first.
- End each reply with what was skipped or unchecked, and any risk.

## 14. What NOT to do

- No server, backend, database, login or cloud.
- No analytics, even "anonymous".
- No watermarks, output branding or forced renaming.
- No cluttered UI or unrequested redesigns.
- No hiding a tool's weakness: tag it Beta/Alpha.
- No scope creep into later phases or Hard items.

## 15. Interview prep -- PLACEHOLDER (fill as we build)

Owner should be able to answer these. Rationale already decided is filled in; the rest is completed after the stack and build exist.

- **What is it and why?** A free, offline, clean document toolbox and universal viewer/editor, built to remove the "different app for every file" pain and the privacy problem of upload-based converters.
- **Why offline / how do you prove it?** No server by design; strict CSP blocks all network requests; no host permissions in the extension; works with Wi-Fi off.
- **Why one shared codebase for web, extension, desktop and mobile?** One core of pure tool functions; only the packaging and UI shell differ. (Fill: concrete mechanism once built.)
- **How does a tool run?** (Fill after build: registry -> lazy load -> Worker -> result -> naming -> save.)
- **Why a tool registry?** Adding a tool is one config entry; home, search, tags and routing are generated from it.
- **How do you handle unfinished tools?** Stable-only main grid; Beta/Alpha in a labeled section with an honest notice; strict promotion rule.
- **What was hardest?** (Fill honestly.)
- **What did you choose not to build, and why?** The Hard list: fidelity-sensitive conversions and full Office editing, to protect reliability.
- **Stack and why:** (Fill from section 9 once decided.)
- **How did you use AI?** Owner owned the vision, UX, DFD and decisions; AI wrote code against this document; owner verified on real files. (Fill specifics.)

## 16. Open questions (owner decides)

- Default suffix wording (current guess: `_FreeGround`)
- License: must be AGPL-compatible because of MuPDF; confirm AGPL-3.0 and add a LICENSE file when the repo is created (not legal advice, check before publishing)
- UI framework and final stack (section 9)
- Extension target stores and order
- Mobile packaging choice (Tauri mobile vs Capacitor)
- Where the donation link points
- Project name/branding final check

## 17. Decision log

| Date | Decision |
|---|---|
| 2026-12-13 | Mission: not a business; clean beats complete |
| 2026-12-13 | Fully offline, no data collection, provable via CSP and no host permissions |
| 2026-12-13 | Four targets from one codebase: web, extension, desktop, mobile |
| 2026-12-13 | Build Easy to Medium only; Hard items deferred |
| 2026-12-13 | Main grid is Stable only; Beta/Alpha in a labeled section with notice |
| 2026-12-13 | Output naming is the user's choice (replace / suffix / custom) |
| 2026-12-13 | Added Editor section and Universal Viewer/Editor |
| 2026-12-13 | Stack, scaffolding and testing are placeholders until decided together |
| 2026-12-13 | Decided: TypeScript + Vite + React + plain CSS. Owner will learn React concepts; UI stays a thin layer |
| 2026-12-13 | Low-end devices (India, ~70% of users) are the performance target: tiny shell, lazy tools, optional heavy downloads |
| 2026-12-13 | PDF scope locked to the pdf.js + @cantoo/pdf-lib list; risky/unverified PDF features held back |
| 2026-12-13 | PDF compression is a high-priority need: three levels (Light, Smart, Strong) + target-size, built without MuPDF |
| 2026-12-13 | MuPDF held pending a spike (size, text removal, image handling); AGPL only if adopted |
| 2026-12-14 | MuPDF spike done (section 9c): works for replace, compress, passwords, repair |
| 2026-12-14 | **Decided: adopt MuPDF** for heavy PDF jobs (lazy-loaded). Project must stay AGPL-compatible open source. Rule: always free WASM objects with `destroy()` |
| 2026-12-14 | PDF Edit slice 1 built (Beta), inside the reader behind an "Edit" button (owner approved plan; recommendations accepted). Marks: Text box (Helvetica/Times/Courier, bold/italic, size, colour), Cover patch (white by default, panel warns the text stays in the file), Highlight (drag a box, 40% see-through multiply). Select/move/resize/delete, undo/redo (Ctrl+Z / Ctrl+Y, 100 steps), Save a copy via the hidden tool `edit-pdf` in the background worker (new `hidden` registry flag: findable by the worker, not listed anywhere; marks are plain data in `core/edit-ops.ts`, positions in points from the top-left of the page as seen). Text is English letters only: Hindi and the rupee sign give a plain error on Save (Slice 4). Nothing stored; leaving with unsaved changes asks first. Verified: marks land identically on pages stored turned 0/90/180/270 and what you see matches the saved file (rendered with MuPDF), 133 tests, 0 outside requests. Bug found and fixed on the way: hook functions that changed every render switched edit mode off at once (history.get now stable). Not yet verified: zoom-while-editing alignment, font/size panel changes, Delete key, leave-without-saving prompt and the phone layout were being checked when the session ended. Slices 2-4 not started (signature, picture, shapes/pen; underline/strike, snapping, header and footer; Hindi and rupee)
| 2026-12-14 | PDF batch built (all Beta): PDF to pictures (`pdf-to-images`: PNG or JPG, 72-300 dpi, page range, default ONE ZIP because browsers often block dozens of downloads, "separate pictures" optional; very large pages drawn a little smaller to fit memory with a note; stops with a plain message before a phone runs out of memory: 400 MB, 1.5 GB on 8 GB+ devices), PDF to text (`pdf-to-text`: UTF-8 .txt, optional page marks, honest "no text found, probably scans, OCR not available yet" instead of an empty file, Hindi intact; reading order of columns/tables depends on the PDF), both using the Strong page engine (`core/render.ts`, now also gives PNG, picture size and page text). Reader (`#/view`): Find text (search button or Ctrl+F; Enter / Shift+Enter, wraps; every match highlighted yellow, current one orange; highlight position uses real letter widths measured on a canvas; up to 500 matches; says so for scans) and Count words in File details (words by the browser's word finder so Hindi works, characters, minutes at 200 words a minute, pages with no text). Page text is read once per file and kept for the visit. Real results: 450 matches over 150 pages in 1.0 s; 50,000-word file counted; Hindi search and count right; scan, password-protected and damaged files give plain messages; 0 outside requests. Pure logic tested (122 tests). Not built: search across several PDFs, whole-word / exact-case options, highlight for text drawn as pictures, text selection/copy in the reader #65419c, measured from the icon artwork (its background runs #5a3792 at the edges to #734eaa near the dog; this is the average). Night shade #a38dc4 (lightened until text on its tinted backgrounds passes 4.5:1; white text on the day shade is 7.5:1). Terracotta (the old default) stays as a choice and is applied through `data-accent="terracotta"`; "Forget everything" now returns to purple. Phone browser bar, `index.html` theme-color and manifest `theme_color` are purple too. Footer now reads "Designed and built by SuBHo . About . Settings" on every page (home included). Violet #7052d2 kept as a separate choice |
| 2026-12-14 | Real app icon in (owner's artwork: a dog sitting on a stack of papers, purple background; source kept in `branding/icon-source.webp`, 1024x1024). Cropped tighter so the subject fills the icon: normal icons = square crop x167 y207 side 720 of the source; maskable icon (Android shrinks it into a circle/squircle) = roomier crop x47 y64 side 960 so the subject stays inside the centre 80%. Files in `public/icons/`: favicon-48.png (tab), icon-192.png, apple-touch-icon.png (180, iPhone home screen, must be PNG), icon-512.webp and icon-maskable-512.webp (WebP because the artwork's grain made PNGs ~540 KB each vs ~45 KB: about 1 MB less offline download). `scripts/make-icons.mjs` (old placeholder maker) now stops with a message so it cannot overwrite the real icons. Not changed: app colours (theme_color is still the terracotta accent, the icon is purple: owner to decide), the header logo square |
| 2026-12-14 | Universal viewer step 3: EPUB and PowerPoint, no new library (both are ZIPs of XML, read with fflate + the browser's XML reader; `ui/viewer/epub.ts`, `pptx.ts`, `zipfile.ts`, `books.tsx`). EPUB: chapters in reading order, names from the contents page (NCX or nav), Previous/Next + chapter menu, pictures unpacked from inside the book to a temporary local address; chapters drawn through the same safe-tag list as Word (`safehtml.tsx`, now shared): scripts, iframes, styles, remote pictures, `javascript:` links and paths escaping the book are all dropped. PowerPoint: slides in order with title, text in reading order with bullet levels, line breaks, tables, pictures (PNG/JPG/GIF/WebP/SVG/BMP) and speaker notes; slide design/colours/animations NOT shown (labelled approximate); 20 slides shown at a time. Tested with synthetic files plus the real samples, and a hostile EPUB (0 outside requests, title unchanged). Test setup: @xmldom/xmldom 0.8.15 (MIT, dev only) stands in for the browser XML reader in Node tests. Still not opened (say so plainly): .ppt .doc .xls .ods .odt .odp .rtf. Not built: EPUB fonts/CSS, EPUB covers via SVG wrapper, EMF/WMF/TIFF pictures in decks, encrypted EPUBs, embedded video/audio in decks |
| 2026-12-14 | Universal viewer step 2 built: DOCX (mammoth 1.13.1, BSD-2) and XLSX (read-excel-file 9.3.27, MIT; its `web-worker` build, which starts no workers of its own) read in our own background worker (`ui/viewer/office.worker.ts`, libraries load lazily, only when such a file is opened). DOCX: the converter's HTML is parsed inertly and re-drawn from an allow-list of tags (`ui/viewer/docx.tsx`); only pictures stored inside the document (`data:image`) and http/https/mailto links are kept; labelled "approximate view". XLSX: sheet tabs, values as last saved (formulas show their saved result), dates as YYYY-MM-DD, first 2,000 rows. Real results: all 5 Word fixtures (Hindi, tables, picture, tracked changes) and 5 Excel fixtures (3 sheets, merged cells, formulas, chart) open in < 0.5 s, 50,000-row workbook in 0.9 s, no CSP complaints, 0 outside requests. Plain \"not supported yet\" message (instead of a ZIP list or raw codes) for .pptx .ppt .doc .xls .ods .odt .odp .rtf .epub. Not tested: a hostile DOCX against the tag allow-list (the converter already escapes text; the allow-list is a second layer), password-protected Office files |
| 2026-12-14 | Universal viewer step 1 built (`#/open`, lazy chunk 20 kB, PDFs go to the existing reader): type decided from the file's first bytes AND name (`ui/viewer/kinds.ts`); views for text, code (line numbers), Markdown (own safe renderer that builds React elements, no HTML strings, pictures never loaded, only http/https/mailto links), CSV/TSV (own parser, comma/semicolon/tab guessed, first 2,000 rows), JSON and XML (lazy collapsible tree plus text; invalid file shows the error plus the text), YAML (text), HTML (iframe `sandbox=""` + srcdoc: no scripts, no outside loading, styling may be plainer), pictures incl. SVG via <img>, audio/video, ZIP (list, then unpack one file at a time on Save, library fflate 0.8.4 MIT). Text view shows first 5,000 lines. Simple edit + Save for text/Markdown/JSON(validate, Tidy)/CSV/code using the user's naming choice. CSP change: added `media-src blob:` (audio/video from a temporary local address); nothing else loosened. Tests: hostile HTML (script did not run, tracker not requested, page title unchanged), hostile Markdown, 10 MB CSV/JSON and 50 MB text open in < 1 s, 0 outside requests. Libraries chosen for step 2 after checking licences: mammoth 1.13.1 (BSD-2, DOCX) and read-excel-file 9.3.27 (MIT, XLSX), to be verified when installed. Not built: RTF, EPUB reading (opens as ZIP), PPTX, syntax colours, YAML tree, UTF-8 edit of files over 5 MB, DOCX/XLSX (step 2) |
| 2026-12-14 | Owner: "do the easy to medium ones" = build every remaining Easy/Medium item of section 6 in batches (images, PDF convert/read, PDF organize, PDF edit, metadata/compare, utilities, universal viewer); Hard and held-back items stay out. Batch 1 (images) done, all Beta: Remove photo data (`remove-exif`: works on the file's bytes, picture NOT re-saved, so no quality loss; drops EXIF/XMP/IPTC/comments in JPG, text/EXIF/time chunks in PNG, EXIF/XMP in WebP; keeps the colour profile and a tiny orientation-only block so sideways photos stay upright); Compress images (`compress-image`: JPG/WebP, quality presets, longest side, optional "smaller than ___ KB": lowest allowed quality 0.45 first, then smaller pixels, binary search for the best quality that fits; picture already small/under target is returned unchanged); Resize, crop & rotate (`edit-image`: centre crop to 1:1, 4:3, 3:2, 16:9, 3:4, 2:3, 9:16 or ID photo 35x45 mm = 413x531 px / 2x2 inch = 600x600 px at 300 dpi, percent or longest-side resize never enlarging, rotate, mirror). Shared picture helpers moved to `core/image.ts` (`uniqueName`, `decodeBitmap`, `saveCanvas`, `MAX_PIXELS`). Not yet: AVIF/HEIC, face-aware ID crop |
| 2026-12-14 | About page (`#/about`, linked from the footer with Settings): why it exists, five promises, "check it yourself" (turn off Wi-Fi), and "designed and built by SuBHo". Text drafted from section 1 mission and section 4 principles; no outside links, nothing loaded. Owner to edit the wording |
| 2026-12-14 | Settings page (`#/settings`, gear in the header): accent colour, day/night (follow device / always day / always night), default saved-file naming (new copy + suffix, or replace original), "Forget everything" (removes every `freeground.*` key). 9 accents, each the main colour of one design concept (Filebench PDF): Terracotta 02 (default), Indigo 01, Teal 03, Blue 04, Brown 05, Violet 07, Berry 08, Olive 09, Amber 11; lime (06) and yellow (12) left out because white text on them is unreadable. Day and night shades generated by script, all >= 4.5:1 contrast; pure CSS via `data-accent`, phone browser bar follows the accent. Stored in localStorage only. On phones <= 420 px the "Works offline" words are hidden (dot stays, words still read by screen readers) so the header fits |
| 2026-12-14 | Convert images (Beta) built: JPG/PNG/WebP in any direction + SVG -> JPG/PNG/WebP, many files at once, browser's own decoder/encoder (no library). Photo -> SVG left out on purpose (it would only wrap the picture, no real vectors). SVG is drawn on the main screen through <img> (browsers cannot read SVG in a worker); <img> never runs SVG scripts or loads outside files (tested with a hostile SVG: no script ran, no outside request). Sizes 512/1000/2000/4000 px. Camera data (EXIF/GPS) is not copied, photo rotation is applied, see-through parts become white in JPG. Limit 40 MP, 80 MP on devices with 8 GB+ (deviceMemory). Naming fix: when a tool makes one output per input, each file is named after its own input (before: all after the first input, numbered) |
| 2026-12-14 | Compress PDF level Strong built: every page drawn as one JPEG by pdf.js INSIDE the background worker (`core/render.ts`: OffscreenCanvas factory, no SVG filters, text drawn as shapes) and rebuilt with pdf-lib at the same page size; user's own title/author kept. Presets 150/110/80 dpi; optional "smaller than ___ KB" tries 7 steps down to 50 dpi and, if it cannot reach the size, returns the smallest with an honest note. Refuses when the result would be bigger (text-only files). pdf.js's 14 standard fonts (BSD + SIL OFL, 820 KB) are built in as lazy base64 chunks via a `fg-font:` Vite loader, because the CSP blocks fetch() even from our own app; CSP unchanged. Worker messages now tagged `fg:1` (pdf.js inside a worker otherwise mixed its messages with ours, which caused a silent hang). Results: Hindi paper 10.1 -> 3.5 MB, Adobe scan 38.3 -> 6.0 MB, colour scan 5.2 -> 1.2 MB, invoice 259 -> 138 KB; UI pause <= 15 ms. Tool results can now carry a `note` shown under the size |
| 2026-12-14 | Compress PDF level Smart built: Light + re-save JPEG pictures smaller in the background worker with the browser's own createImageBitmap + OffscreenCanvas (`core/image.ts`, no library). Presets by longest side + JPEG quality: Good 2400 px/0.8, Balanced 1700/0.68, Smallest 1200/0.5. Only safe pictures (DCTDecode only, 8-bit, RGB/grey/ICC 1 or 3, no Decode/Mask/DecodeParms); kept only if >=10% smaller; grey becomes RGB. Real results (Balanced, built app): Adobe scan 38.3 -> 10.2 MB, Bengali paper 5.0 -> 3.1 MB, invoice 259 -> 216 KB, synthetic photos 19.2 MB -> 889 KB; UI pause <= 21 ms. Non-JPEG pictures (Hindi paper, synthetic colour scan) are not handled yet and get an honest message. Visual check: same at page size, slightly softer fine texture when zoomed. Shortcut: sizes by pixels not by printed DPI |
| 2026-12-14 | Compress PDF (Beta), level Light built (`core/tools/compress-pdf.ts`, pdf-lib only): removes hidden app editing data (/PieceInfo, /Thumb; user can keep it), drops unreachable objects, Flate-packs uncompressed streams, saves with object streams; refuses to return a bigger file. Results: 200 MB file -> 12.1 MB in ~3 s in the browser worker (UI never stalled > 12 ms); other real files 0-12% (expected: Light does not touch pictures). Renders pixel-identical to the originals (MuPDF comparison, 200 MB file + both newspapers). Next: Smart, then Strong + target size |
| 2026-12-14 | Owner approved "My Files" for the desktop and mobile apps (section 6, Phase 3): user picks folders, files listed by type, open or send to a tool. No full-device scan; Android "All files access" only if Play policy allows; iPhone limited to picked folders; only a local list of names is kept, with "Forget everything" |
| 2026-12-14 | Reading mode also enters full screen (leaving full screen leaves Reading mode; iPhones: no page full screen, Reading mode only). 5 more Beta tools (pdf-lib only): Add page numbers, Add watermark (user's own text; English letters only for now, refuses other scripts clearly), Add blank pages, Pages per sheet (2/4, vector, empty pages leave empty cells), Change page size (A4/Letter/Legal/A5/A3, scaled to fit). All handle turned (/Rotate) pages via `visualFrame` in core/pdfutil.ts, checked visually. Fixed: file handoff between screens could drop files when React builds a screen twice (`useHandedFiles`). 49 tests |
| 2026-12-14 | Owner idea: Reading mode in the reader. One button hides the top bar, page list, tools and phone bar so only the pages show; a floating lock button + page counter bring everything back (Esc too). Purpose: Free Ground as a plain PDF reader, not only a toolbox |
| 2026-12-14 | PDF reader (Beta) built in the Concept 05 layout: `#/view`, pdf.js 6.5.438 (Apache-2.0) loaded only when opened. Pages draw only near the screen and are freed when far (flat memory on 44-page 38 MB scan); thumbnails left, "Tools for this file" right (from the registry), phone = bottom bar + sheets; known-password opening. CSP unchanged: pdf.js runs with `useWasm:false` using its plain-JS JPEG2000/JBIG2 decoders (copied to `/pdfjs/` by vite.config.ts). Known limits: no bundled standard fonts/CMaps yet (system fonts used; some CJK PDFs may show wrong text); JPEG2000/JBIG2 path untested (no test file); text search and "this PDF is a picture" not built yet. Adds ~1.8 MB raw to the offline download (precached) |
| 2026-12-14 | UI design chosen by owner from the 12-concept deck: layout = Concept 03 "Tool Library" (search, file-type chips, tool grid), look = Concept 02 "Drop Zone" (warm paper, terracotta, serif headline, peach drop box). Borrowed: drop a file on home -> list of tools that accept it (02), Ctrl+K / "/" to search (07). Save button moved to the top of the result. Not taken yet: recent files/pins (would store file data; owner decision), page thumbnails canvas (11, needs pdf.js), universal preview (10), mobile bottom tab bar |
| 2026-12-14 | Offline PWA added (service worker generated at build, cache-first, same-origin only). Tools load by file name = tool id |
| 2026-12-14 | Project scaffolded (section 10): Vite + React + TypeScript, registry, home, tool page, worker, naming, Merge PDF (Beta). 18 tests pass |
| 2026-12-14 | Word and Excel now look like Word (white pages) and Excel (cell grid, column letters, tabs, formats). Own readers replace mammoth and read-excel-file (both removed). Simple edits: Word text, new paragraph (Enter), delete, spacing; Excel cell values. Saving rewrites only the touched XML parts; mixed formatting inside an edited paragraph is flattened to its first run; Excel formulas recalculate when opened in Excel |
| 2026-12-14 | Push to github.com/SuBHo086/Free-Ground (public, no LICENSE yet). Android app via Capacitor (no INTERNET permission, save via Share sheet). Windows app via Tauri + Inno Setup installer script (installer/free-ground.iss). Dev-server fix: fg-font loader also in main plugins |
| 2026-12-14 | Android "Browse this phone": separate screen (#/browse) and home section, after the user allows All files access once (MANAGE_EXTERNAL_STORAGE; fine for sideloaded APK, not Play Store). Read-only custom plugin AllFilesPlugin.java lists shared storage and reads files up to 60 MB. Still no INTERNET permission. Android Back steps through screens. Phone app skips the service worker (a cache kept old versions alive after updates). Website: static page in site/ on Vercel (free-ground.vercel.app), downloads from GitHub Releases at fixed names |
| 2026-12-14 | Compression uses a slider ("How much smaller") with a live, real size shown before saving: the tool runs in the background as the slider moves and the Save step reuses that result. Pictures: slider = JPEG/WebP quality then pixel size. PDF: lossless, then Smart, then Strong (pages become pictures, text lost; noted). Exact-size (KB) box kept as an option; the old Level and Picture quality menus are gone from the screens. Preview only for inputs under 40 MB |
| 2026-12-14 | Browse this phone shows documents only (PDF, Word, Excel, PowerPoint, EPUB, text, Markdown, CSV, JSON) in one flat list by default, found by a read-only scan of shared storage (skips Android/ and hidden folders, newest first, capped at 4000); a switch "All documents / By folder" is remembered on the device |
| 2026-12-14 | Windows quick menu: select a file in File Explorer (or on the desktop), press Ctrl+Alt+F; a ring of plain-word categories (Read, Edit, Compress, Pages, Convert, More for PDFs; View, Compress, Convert, Resize & crop, Remove photo data for pictures) turns into the choices inside; final choices open the tool with the setting applied and start at once. Free Ground stays in the tray (Start with Windows off by default); the app reads only the picked files. Desktop app no longer uses the offline cache |
| 2026-12-14 | Less text on tool screens: one-line description, small Beta tag instead of the notice box, option explanations behind an (i) button, rare options under "More options". A compression that cannot shrink the file shows an "Already as small as it gets" card with a "Make it smallest" offer instead of a plain note |
| 2026-12-14 | Documents on phones: Word and Excel keep their real page size and column widths and are scaled (start at fit width, never above 100%), with -, %, +, Fit width and pinch to zoom; pinch also in the PDF reader. Windows: the quick-menu shortcut can be changed (must use Alt plus Ctrl or Shift, plus a letter, digit or F-key; AltGr and Windows combinations refused; if another program holds it the old one stays); a pop-up on every launch (with "Don't show this again"), a home-screen section and a Settings section explain it |
| 2026-12-14 | Touch zoom: pinch stays on the finger spot (on-screen scaling while pinching, real zoom on release); double-tap steps up, triple-tap steps down through TAP_STEPS (ui/viewer/zoom.tsx, multiples of the fit size), past the top returns to fit. Browse: type tabs (All, PDF, Word, Sheets, Slides, Text, eBooks; only types present). Home drop box turns green with the file name, Ready, Choose what to do and Change file. Tool boxes all one height. Header status label removed. Sliders step 1 with an exact-number box. Website: version and date from site/release.js |
| 2026-12-14 | Editor fonts: 51 free fonts (OFL, Roboto Slab Apache) from Fontsource added to the 3 built-in ones, Latin only, WOFF in core/fonts/, licences shipped in public/licenses/fonts/. Each style is a lazy chunk (base64, since CSP connect-src none forbids fetch). Saved PDFs embed the whole font (WOFF unpacked to TrueType with fflate; @pdf-lib/fontkit 1.1.1 MIT added; its subsetting breaks these files). Picker shows names in their own font, grouped, with search |
| 2026-12-15 | Word editing step 1: MuPDF 1.28.6 (AGPL) added. CSP script-src gains 'wasm-unsafe-eval' (connect-src stays none). Engine built into a lazy JS chunk (gzip + base64, 6.3 MB) and unpacked with DecompressionStream; its own fetch line is cut at build. Runs in a long-lived worker (core/mupdf-worker.ts) that keeps one PDF open. Proven in browser, Windows app and Android emulator. Hidden check screen #/engine-check until the Edit words tool replaces it |
| 2026-12-15 | Word editing step 2: Edit words tool. MuPDF outlines every word; tap (or mouse-drag along one line) opens an edit box with the text filled in, Add word before/after for phones, empty = remove. Saved as a "replace" change: old box cleared with the paper colour, new text on the old baseline in the closest font (core/match-font.ts), size and colour copied. Interim: old words are painted over, not yet removed from the file (step 3) |
| 2026-12-15 | Word editing step 3: on Save, MuPDF redaction takes changed words out of the file for good (text only; pictures and lines kept; box trimmed 20% top/bottom so other lines are safe; no producer stamp). Each word carries the paper colour around it (median of a ring sampled from a 72 dpi render) and whether it sits on a picture; only words on a picture (scans) get a painted patch in the saved file. Scan pixels under the patch are kept, not re-encoded (avoids bloating/degrading the whole scan) |
| 2026-12-15 | Bulk PDF compression: Compress PDF takes many files, same setting for all, one after another (memory ~ one file plus results). In a batch an unreadable file is left out with a note instead of stopping the rest. Results list each file with before -> after size; repeated notes shown once with a count; several files in/out always keep their own names. Bulk image compress/convert already existed; checked with 50 files each |
| 2026-12-15 | File-type icons: one drawn-in-code SVG per type (19: PDF, DOCX, XLSX, CSV, PPTX, TXT, MD, JSON, XML, HTML, CODE, EPUB, ZIP, JPG, PNG, SVG, audio, video, unknown), chosen by file name (ui/FileIcon.tsx); used in Browse (both views), the home Ready box, tool file lists and the viewer header. Result page now shows a preview before saving (ui/ResultPreview.tsx): page 1 of PDFs with page stepping, pictures, icons for other types; Before/After when one file in and one out; max 6 tiles then "+N more". Only the visible tile is drawn; pdf.js is given a COPY of the bytes (it takes ownership) |
| 2026-12-15 | Delete (Android only): AllFilesPlugin gains trash/remove/trashList/restore/emptyTrash. Default is a hidden ".FreeGroundTrash" folder on the same storage (rename, instant, index in .index.json, written via temp file); restore never overwrites ("(restored)" added); nothing is emptied automatically. Every delete goes through one ConfirmDelete dialog (names, size, Cancel focused, Trash preselected, "for good" = cannot be undone). Browse has Select/Select all/Delete and a per-row delete; a Trash screen (#/trash) restores or deletes for good. Tools offer "Delete the original after saving" (off by default, only for files opened from Browse, asks again). Limit: the Share sheet cannot confirm a save happened, so that dialog warns to check first |
| 2026-12-15 | Back rule: Back always returns to the page you came from, as you left it (ui/nav.ts keeps a page list with scroll positions; Android Back and every "← Back" link use it; a fresh start with nothing behind it shows "All tools" / leaves the app from Home). Opening a file from Browse no longer leaves an extra page (PDFs go straight to the reader; the reader redirect replaces, not adds). Browse remembers search and type tab. Reader screens get a Delete button for files opened from Browse (back to the list after). Delete box shortened (title, up to 3 names, one line, Cancel/Delete, "Delete permanently instead" link); results shown in a bottom message bar with Undo (ui/toast.tsx); Trash screen intro removed; room added under lists and the Refresh button |
| 2026-12-15 | Home tile layout (Android only, Settings > Home screen tiles): Long (one per row, icon + name + description), Standard (the default, two per row, as before), Compact (three per row, icon and name only, two on very narrow phones). Stored in localStorage "freeground.homelayout", applied as data-home on <html>; reset by "forget everything"; web and Windows apps are unchanged |
| 2026-12-16 | Strong PDF compression kept readable: the slider's far right is now 110 dpi / 55% quality (was 50 dpi / 25%), and the exact-KB ladder stops at 100 dpi / 55% with a note instead of going to unreadable pages |
| 2026-12-16 | UI redesign: Concept 07 "File Shelf" adopted by the owner for every page. Step 1-2 built: terracotta default accent (existing choices kept), pastel format colours, header search + "Open file", developer footer card on every page, Home = "What are you working with?" + format cards (PDFs, Office files, Images, Text & data, E-books, Archives) replacing the All tools grid, format pages (#/format/<id>) with Stable then labelled Early Access sections, "Pick up where you left off" = recent job NAMES only (file name + tool, never the file; switch and Clear in Settings, ui/recent.ts). External links (GitHub, website) are not added yet: opening a URL from inside the Tauri/Android web view needs its own handling |
| 2026-12-16 | File Shelf steps 3-4 built: tool page = files left, options + live size right (stacked on phones); result = preview left, Save + naming right; About gets a developer card (name, role, why, addresses shown as text with Copy, "Built with" and licences; the words live in the DEV constant in ui/About.tsx and are a draft for the owner to rewrite); Settings in two columns with recent jobs, files-on-phone (Android) and app card. Reader, editor and Browse keep their layouts and pick up the new colours, header and footer |
| 2026-12-16 | Android bottom bar (owner chose option D): Browse, Open (+, raised, opens the file picker then the Home tool list), Search (Home + cursor in the search field). Shown on every page except tool pages (it folds into one action dock: job name, file count and estimated size, Cancel while working, Save when done, with a ▲ button that brings the bar back) and the PDF reader (own bar). Android app only: Windows and the web have no phone storage to browse and keep the header only |
| 2026-12-21 | Compress PDF and Compress images: the "Exact size in KB" box is removed from both screens (owner request); Best / Smart / Strong buttons set the slider (PDF 0 / 35 / 100, images 10 / 35 / 85, same values as the Windows quick menu). The size-target code inside core/tools/compress-pdf.ts and compress-image.ts is now unreachable from the UI and can be deleted later. Result preview: an enlarged picture is capped to the screen width (it made the page scroll sideways on phones) |
| 2026-12-22 | Job feedback: when a tool finishes, a big green message ("Done: 4.2 MB → 0.9 MB (78% smaller). 1 file ready to save.") appears and the result scrolls into view; failures show a big red message; Save on web/Windows confirms with "Saved as ..." (on Android the Share sheet is the confirmation). Messages live in ui/toast.tsx (showOk / showError) and ui/resultMessage.ts |
| 2026-12-23 | Audit fixes, privacy: removed means gone from the file, not only from view. Edit words now has MuPDF garbage-collect the page's old drawing (before this, the old word could still be dug out); Remove PDF metadata deletes every XMP packet and all unreachable objects; Remove photo data keeps only the parts needed to draw the picture and drops anything after its end (motion/HDR photos). core/privacy.test.ts unpacks every object of the saved file to check |
| 2026-12-23 | Nothing lost silently: tools that copy pages say when form fields or bookmarks do not come along; a signed PDF gets a warning from every PDF tool (core/signed.ts, called once in core/worker.ts); batches leave out a bad file and name it (core/batch.ts), Merge too, if at least two files are good |
| 2026-12-23 | Back, second version (ui/nav.ts): pages are numbered in history.state, so a link to the last page is not taken for a step back; each of the latest 4 pages keeps its open files in memory; every editor (PDF, Word, Excel, text) registers useLeaveGuard, and Back, links and the quick menu ask before losing changes. Options chosen on a tool page are not kept |
| 2026-12-23 | Android: one Share sheet for all results; the copies it needs live in cache/share and are cleared at app start and before the next save. Trash list is written before files move, stored names carry the real name, and files missing from the list are found again. Release builds read android/keystore.properties (never committed) |
| 2026-12-23 | Licence: AGPL-3.0-or-later (LICENSE), required by MuPDF; shown in the app at #/licences with licences/THIRD-PARTY.txt (scripts/licences.mjs). Version 0.2.0 in every place, checked by ui/version.test.ts. No update check: the app stays offline |
| 2026-12-23 | About has an Instagram button (owner asked, same as Showbo). It opens in the user's own browser; the app itself still makes no connection. The Windows app lets out this one address only. |
| 2026-12-24 | Security scan fixes. Web page files: link/meta tags are neutralised before showing (quietHtml) and links do nothing, because browsers contact the server for preconnect hints and pressed links even under our CSP. Word/Excel/PowerPoint files that unpack to over 300 MB are refused. Markdown reading no longer slows down on crafted text. |
| 2026-12-24 | Job notifications on phone and Windows (ui/notify.ts; JobNoticePlugin.java; `notify` in src-tauri/src/lib.rs, small own code, no new package). Only when the app is not in front; off until switched on in Settings; never a file name (lock screen); made on the device. New Android permission: POST_NOTIFICATIONS, asked when the switch is turned on. Windows needs the Start menu shortcut to carry the ID com.freeground.app (installer). Web app: none. Links in Markdown and e-books are plain text with the address in the Windows app, because pressing one contacted the site while opening nothing. |
| 2026-12-25 | PDF editor: shapes and pen (rectangle, circle, triangle, star, line, arrow, tick, freehand), with thickness, dashes, line and inside colour, opacity; copy, cut, paste, duplicate and arrow-key nudge (our own clipboard, memory only). One path function (core/shapes.ts) draws both the screen and the saved PDF, as sharp vector lines. Zoom in the PDF reader now goes to 600%, by pinch, buttons or Ctrl + wheel, keeps the spot under the fingers or mouse, and never blanks: the old picture stays until the new one is ready, and past 5 million pixels only the part on screen is drawn sharp. A switched-on button is solid everywhere. While editing, the app header steps aside: on a computer two bars, with the shapes in the side panel; on phones Done and Save on top, the tools at the bottom, and shapes or actions for the selected thing floating above them. Colours: a 24-colour palette, HEX and RGBA boxes; the person's own colour takes the place of the selected one and stays until changed or set back to defaults, kept on the device with the last shape settings (localStorage, colour codes only; Settings can remove them). Edit words: a small box beside the word (above it when there is no room below), movable by its title, always on screen and above the phone keyboard; words are tinted, not outlined. No new package, permission or network use. Not yet: rotating shapes, shapes on pictures or Word files. |
| 2026-12-25 | Back, third version: Back (phone or browser) first closes what is open on top of a page (Reading mode, editing, Find, a sheet, select mode in Browse) and only then leaves the page; screens register with useBackCloses in ui/nav.ts. Our own Back and Close buttons still leave the page. Browse got the same "← Back" link as every other screen |
| 2026-12-27 | Beta removed from every tool that passed the section 12 checks (owner's request); PowerPoint and e-book viewing stay Beta. Fixed on the way: cropped pages (page numbers, page size, pages per sheet, editor), sideways phone photos in Images to PDF, sideways words in Edit words, marks hidden behind form boxes (a box that is drawn on becomes part of the page and can no longer be filled in), many files saved at once in Chrome, and Hindi CSV files losing their Unicode mark |

---

*Start-of-session checklist for Claude:* read this file; check the current state of the repo; say in 2-3 lines what you plan to do; wait for the owner's OK on anything big; ask what we are working on today.
