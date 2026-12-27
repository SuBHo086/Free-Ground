<div align="center">

<img src="public/icons/icon-192.png" width="96" height="96" alt="Free Ground logo">

# Free Ground

**A free, fully offline toolbox for everyday documents.**

Merge, compress, edit and read PDFs. Convert and shrink pictures. Open Word, Excel and more.<br>
No uploads, no accounts, no ads, no watermark.

[![Latest release](https://img.shields.io/github/v/release/SuBHo086/Free-Ground)](https://github.com/SuBHo086/Free-Ground/releases/latest)
[![Licence: AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-blue)](LICENSE)
![Platforms: Windows and Android](https://img.shields.io/badge/platforms-Windows%20%7C%20Android-informational)

[Download for Windows](https://github.com/SuBHo086/Free-Ground/releases/latest/download/FreeGround-Setup.exe) ·
[Download for Android](https://github.com/SuBHo086/Free-Ground/releases/latest/download/FreeGround-android.apk) ·
[Website](https://free-ground.vercel.app)

<img src="docs/home.png" width="800" alt="Free Ground home screen: a box to drop files into, a search bar, and tools grouped by file format">

</div>

> The tools are tested and stable. Viewing PowerPoint files and e-books is still in Beta. Keep your original files.

## Why Free Ground

Everyday file jobs are usually spread over several apps and websites, and many of those websites upload your private files to someone else's computer. Free Ground does these jobs in one place, on your own device, with the internet switched off if you like. It is built to stay light enough for low-end phones.

## Features

**PDF**
- Merge, split, extract, delete, rotate and reverse pages
- Compress one file or many, with a preview of the real size before saving
- Edit words, add text, highlight, cover areas, and draw shapes or freehand
- Add page numbers, watermarks and blank pages; change page size; print 2 or 4 pages per sheet
- Convert PDF to pictures or text, and pictures to PDF
- Remove metadata

**Pictures**
- Convert between JPG, PNG and WebP, and turn SVG into any of them
- Compress, resize, crop, rotate and flip, many at once
- Remove hidden photo data such as GPS location, camera and date

**Open and read**
- PDF, Word (`.docx`), Excel (`.xlsx`), PowerPoint (`.pptx`), EPUB, ZIP, Markdown, CSV, JSON, XML, HTML, code, text, pictures, audio and video
- Simple editing for Word, Excel, CSV, JSON, Markdown, code and text files

**On each platform**
- **Windows:** select files in File Explorer and press `Ctrl+Alt+F` to open a quick menu of tools. The shortcut can be changed.
- **Android:** browse the documents on your phone, with a Trash to restore deleted files.

### Known limits

- PDF to text does not work on scans, because there is no text recognition (OCR).
- Word, Excel and PowerPoint files are drawn from their contents, so the layout can differ from Microsoft Office.
- Older formats (`.doc`, `.xls`, `.ppt`) and OpenDocument files are not supported.
- Changing or merging a digitally signed PDF breaks its signature. The app warns you.

## Install

**Windows 10 or 11.** Run [FreeGround-Setup.exe](https://github.com/SuBHo086/Free-Ground/releases/latest/download/FreeGround-Setup.exe). It needs no administrator rights. The installer is not code-signed, so Windows may show a warning: choose **More info**, then **Run anyway**.

**Android 8.0 or newer.** Open [FreeGround-android.apk](https://github.com/SuBHo086/Free-Ground/releases/latest/download/FreeGround-android.apk) and allow installs from your browser. If you have version 0.1.0, uninstall it once first; your documents stay on the phone.

## Privacy

- **No network access.** The built app carries a Content Security Policy with `connect-src 'none'`, and the Android app does not ask for the internet permission.
- **Notifications are optional and local.** The Android and Windows apps can tell you when a job finishes. This is off until you turn it on in Settings, is made on your device, and never shows file names.
- **Nothing is collected.** There is no server, analytics or tracking.
- **Files stay in memory** until you save or share them. On Android, sharing needs a temporary private copy, which is cleared the next time the app starts or you save.
- **Only small things are remembered,** on your device: your settings and the names of up to six recent jobs. You can turn the recent list off in Settings.
- **Your file stays yours.** Free Ground adds no branding to it, and you choose how the result is named.

The only link that leaves the app is the developer's Instagram button on the About page, which opens in your own browser.

## How it works

One TypeScript codebase runs on every platform.

```text
Your file -> screen (React) -> background worker -> tool -> preview -> save
```

- Every tool is a plain function that takes files and options and returns new files. It knows nothing about the screen.
- One list, `core/registry.ts`, describes all the tools. The home screen, search and tool pages are built from it.
- Heavy engines load only when a tool needs them, and run in the background so the screen stays responsive.

**Built with** TypeScript, React and Vite. [pdf.js](https://github.com/mozilla/pdf.js) shows PDF pages, [pdf-lib](https://github.com/cantoo-scribe/pdf-lib) changes and saves them, and [MuPDF](https://mupdf.com) handles word editing. [Tauri](https://tauri.app) packages the Windows app and [Capacitor](https://capacitorjs.com) the Android app.

```text
core/        tool logic, the tool registry and tests (no screen code)
ui/          the screens, document viewer and editor
src-tauri/   Windows app
android/     Android app
installer/   Windows installer script
site/        download website
tests/       tests on whole files
```

## Development

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/SuBHo086/Free-Ground.git
cd Free-Ground
npm ci
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app in your browser with live reload |
| `npm test` | Runs the tests |
| `npm run build` | Checks types and builds the web app into `dist/` |
| `npm run preview` | Serves the built app, with offline support and the network block |

A few tests use private sample files that are not in this repository. They are skipped automatically.

### Windows app

Needs [Rust](https://rustup.rs) 1.92 or newer and the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```bash
npx tauri build --no-bundle
```

To make the installer as well, compile `installer/free-ground.iss` with [Inno Setup 6](https://jrsoftware.org/isinfo.php).

### Android app

Needs JDK 21 and the Android SDK (API 37).

```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

### Adding a tool

1. Add an entry to `core/registry.ts`.
2. Create `core/tools/<id>.ts`, named after the tool's id, that exports `run`.
3. Add a test. New tools start as Beta.

## Contributing

Bug reports and ideas are welcome in [Issues](https://github.com/SuBHo086/Free-Ground/issues). Please don't attach private documents; a small made-up file that shows the problem is best.

Changes must keep the app fully offline: no network calls, tracking or remote assets.

## Licence

Free Ground is released under the [GNU Affero General Public License v3.0](LICENSE). Third-party licences are listed in [licences/THIRD-PARTY.txt](licences/THIRD-PARTY.txt).

Designed and built by **SuBHo** · [Instagram](https://www.instagram.com/subho.dev_86/)
