<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-dark.svg">
    <img src="assets/brand/logo.svg" alt="Celvrite" width="280">
  </picture>
</p>

**Celvrite** is a lightweight desktop Markdown editor for Windows, Linux and macOS,
built with [Tauri 2](https://tauri.app) (Rust) and TypeScript. It edits plain
Markdown files (CommonMark and GitHub Flavored Markdown) in two modes: a **source
mode** that shows the Markdown itself, and a **formatted mode** where you edit the
rendered document. Whatever the mode, the file on disk stays standard Markdown, and
switching modes without editing never changes a single byte of it.

Celvrite was formerly called Velin (versions 0.1.0 and 0.1.1), and “MarkLite”
during its development.

## Screenshots

The screenshots show [`docs/demo.md`](docs/demo.md), a document that uses all the
supported syntax.

| Formatted mode, light theme                                            | Source mode, light theme                                         |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![Formatted mode, light theme](assets/screenshots/light-formatted.png) | ![Source mode, light theme](assets/screenshots/light-source.png) |

| Formatted mode, dark theme (code and formulas)                       | Source mode, dark theme                                        |
| -------------------------------------------------------------------- | -------------------------------------------------------------- |
| ![Formatted mode, dark theme](assets/screenshots/dark-formatted.png) | ![Source mode, dark theme](assets/screenshots/dark-source.png) |

| Diagram and local image                                                      | Exported HTML page, opened in a browser                   |
| ---------------------------------------------------------------------------- | --------------------------------------------------------- |
| ![Mermaid diagram and local image](assets/screenshots/diagram-and-image.png) | ![Exported HTML page](assets/screenshots/export-html.png) |

The PMD screenshots show `invoice.pmd`, a sample file of the
[Portable Markdown specification](https://github.com/portable-markdown/spec) (MIT License).

| PMD file, faithful preview                                        | Same PMD file, body in source mode                            |
| ----------------------------------------------------------------- | ------------------------------------------------------------- |
| ![PMD file, faithful preview](assets/screenshots/pmd-preview.png) | ![PMD file in source mode](assets/screenshots/pmd-source.png) |

## Features

- **Two editing modes**, switched with Ctrl+E: source mode (CodeMirror 6, with
  Markdown highlighting) and formatted mode (Milkdown, loaded the first time you use
  it). The cursor keeps its place when you switch.
- **Faithful files**: switching modes without editing never changes the file. Before
  entering formatted mode, Celvrite warns you if the document contains elements that it
  would not preserve after an edit (front matter, reference links, wiki links, raw
  HTML).
- **Formatting toolbar** working in both modes: headings, bold, italic,
  strikethrough, inline code, lists, task lists, quotes, code blocks with a language,
  horizontal rules, links, images, tables (rows, columns and alignment in formatted
  mode), formulas and Mermaid diagrams. Each button keeps its place; a command that
  is not available in the current mode is disabled, with an explanation.
- **Rich content in formatted mode**: syntax highlighting for about thirty languages,
  KaTeX formulas (`$...$` and `$$...$$`), Mermaid diagrams, local images. Remote
  images are never loaded.
- **Copy button on code blocks** (formatted mode): shown when you hover a block or
  when the cursor is in it, also reachable with the keyboard; Ctrl+Shift+C copies the
  block where the cursor is. It copies the exact code (indentation, tabs, empty
  lines), without the backticks or the language; for a Mermaid diagram, its source.
  Copying never changes the document.
- **Tabs**, recent files, find and replace (case, whole word, regular expressions in
  source mode), status bar (words, characters, line and column, encoding, line
  endings, mode), focus mode, zoom.
- **Themes**: light, dark or same as the system.
- **Export** to a standalone HTML page (formulas, diagrams, highlighted code and
  local images included, no remote resources; a Copy button on each code block, made
  by a small script that is the only one the page allows), to PDF and to
  [PMD](https://portablemarkdown.com) (Portable Markdown 0.1, **a draft format**: one
  `.pmd` file with the document, its local images and the fonts it uses). Anything the
  chosen format cannot keep is listed before the file is written; Cancel writes
  nothing, and exporting never changes the document.
- **Export to PDF** on Windows, Linux and macOS, written directly, without the print
  window: A4 or Letter pages (Settings, “PDF page”), page numbers, bookmarks for the
  headings, working links and selectable text. A document that cannot be laid out is
  refused with the reason (for example the characters missing from the fonts), and
  nothing is written. On Windows, **Print…** also prints the document through the
  print window, with code colors, formulas and diagrams.
- **PMD files** (Portable Markdown 0.1, a draft format): open a `.pmd` file to see a
  faithful preview, page by page, as the reference tool `pmd` would print it; press
  Ctrl+E to edit its body as Markdown in source mode, then save. Only the body
  changes: metadata, style, fonts, embedded images and form are kept byte for byte,
  and the whole file is checked before it is written (nothing is written if it would
  not be valid). Export an open PMD file to PDF (the same PDF as `pmd pdf`) or to HTML
  (its body, with what is lost listed first). Save As writes a `.pmd` copy, or the
  body alone as Markdown if you choose a `.md` or `.markdown` name.
- **Your work is protected**: atomic saves, recovery after a crash, detection of
  changes made by other programs (reload or keep your version), optional auto save
  (off by default), and a question before closing anything that is not saved.
- **System integration**: `.md`, `.markdown` and `.pmd` file associations, a single instance
  (files opened from the file manager open in a new tab), drag and drop of images
  and Markdown files.
- **Interface in English or French** (see below).

## Installation

The installers are attached to each release on the
[Releases page](https://github.com/EsyrisX/Celvrite/releases), with a `SHA256SUMS.txt`
file to check them. You can also [build Celvrite from source](#building-from-source).

Since version 0.5.0, the file names do not contain the version number, so a link
always points to the latest version: for example
`https://github.com/EsyrisX/Celvrite/releases/latest/download/Celvrite-windows-x64-setup.exe`.
The version is the title of the release page, and Celvrite shows it under **About
Celvrite**, at the bottom of Settings. Earlier releases keep their former names, such as
`Celvrite_0.4.2_x64-setup.exe`.

| System                                           | File                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Windows (recommended)                            | `Celvrite-windows-x64-setup.exe`                                                        |
| Windows, MSI installer                           | `Celvrite-windows-x64-en-US.msi` (English) or `Celvrite-windows-x64-fr-FR.msi` (French) |
| Linux (Debian 12, Ubuntu 22.04 and later)        | `Celvrite-linux-amd64.deb`                                                              |
| Linux (Fedora, openSUSE)                         | `Celvrite-linux-x86_64.rpm`                                                             |
| Linux (other distributions, glibc 2.35 or later) | `Celvrite-linux-amd64.AppImage`                                                         |
| macOS (Intel and Apple Silicon)                  | `Celvrite-macos-universal.dmg`                                                          |

### Windows

Two kinds of installers:

- **`Celvrite-windows-x64-setup.exe`** (NSIS, recommended): a single installer whose
  language follows the language of Windows (French on a French Windows, English
  otherwise).
- **MSI installers**, one per language: `Celvrite-windows-x64-en-US.msi` (English) and
  `Celvrite-windows-x64-fr-FR.msi` (French).

The installer can associate `.md`, `.markdown` and `.pmd` files with Celvrite. If you
already chose another program for these files, Windows keeps your choice.

#### Windows SmartScreen warning

The installers are **not signed yet**. When you run one, Windows SmartScreen may
show “Windows protected your PC”. To install Celvrite anyway, click **More info**, then
**Run anyway**. The publisher is shown as unknown.

Signing through the [SignPath Foundation](https://signpath.org) program for open
source projects is planned: see the [Code signing policy](#code-signing-policy). Even
signed installers build their reputation over time, so the warning may still appear
for a while.

### Linux

`.deb` (Debian, Ubuntu), `.rpm` (Fedora, openSUSE) and AppImage packages. Minimum
requirements:

- `.deb` and `.rpm`: **glibc 2.34 or later** and WebKitGTK 4.1 from the distribution;
- AppImage: **glibc 2.35 or later** (WebKitGTK is included).

Ubuntu 22.04, Debian 12 and later versions meet both. Celvrite is listed in “Open with”
for Markdown files.

### macOS

A `.dmg` disk image. The application is not signed or notarized: the first time
macOS refuses to open it, go to System Settings > Privacy & Security and click
**Open Anyway** (on older versions of macOS, right click the application and choose
**Open**). macOS support is built and checked by the CI but has not been tested by
hand yet.

### Checking your download (SHA-256)

`SHA256SUMS.txt`, attached to each release, lists the SHA-256 checksum of every file.

- Windows (PowerShell): `Get-FileHash .\Celvrite-windows-x64-setup.exe -Algorithm SHA256`,
  then compare with the line of `SHA256SUMS.txt`.
- Linux, in the folder that contains the downloaded files and `SHA256SUMS.txt`:
  `sha256sum --check --ignore-missing SHA256SUMS.txt`.
- macOS: `shasum -a 256 --check --ignore-missing SHA256SUMS.txt`.

### Updates

From version 0.5.1, Celvrite can look for a new version at startup, if you allow it
(see [Update checks](#update-checks)). What happens then depends on how it was
installed:

| Installed with                                         | When a new version exists (with **Update automatically**)                    |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Windows installer (`Celvrite-windows-x64-setup.exe`)   | downloaded and checked, then installed when you click **Update and restart** |
| AppImage                                               | same; the AppImage file is replaced                                          |
| macOS application                                      | same                                                                         |
| `.deb` or `.rpm` package, or a package built from them | notified only: update with your package manager                              |
| Windows MSI installer                                  | notified only: download the new MSI installer from the release page          |

Celvrite never installs or restarts without your click. Before it restarts, it asks
about unsaved documents, as when you close the window; cancelling stops the update.
If the installation fails, Celvrite says so and keeps running, and the new version can
be downloaded from its release page.

Celvrite 0.5.0 and earlier do not check for updates: install 0.5.1 by hand, over the
earlier version.

To turn update checks off: Settings, **Updates at startup**, **Never check**.

<!-- ancien-nom:début (mise à jour depuis l'ancien nom, Velin) -->

### Upgrading from Velin

Celvrite was formerly called Velin. Celvrite is a new application (new identifier):
its installer does not replace Velin.

1. Close Velin first: otherwise a recovery copy that Velin writes while it is still
   running would also be taken over by Celvrite.
2. Install Celvrite and start it once: the recent files and the recovery copies of
   Velin are copied (nothing is deleted). Your settings start from the defaults: set
   them again in Settings.
3. Then uninstall the former Velin (see below; its package name is `velin`).

<!-- ancien-nom:fin -->

### Uninstalling

- **Windows**: Settings > Apps > Installed apps, then Celvrite > Uninstall (or Control
  Panel > Programs and Features). This works for both the `.exe` and the `.msi`
  installers. The uninstaller of the `.exe` offers to delete the application data as
  well.
- **Linux**: `sudo apt remove celvrite` for the `.deb` package, `sudo dnf remove celvrite`
  (Fedora) or `sudo zypper remove celvrite` (openSUSE) for the `.rpm` package; for the
  AppImage, delete the file.
- **macOS**: quit Celvrite, then move it from the Applications folder to the Trash.

Uninstalling leaves your documents untouched. Celvrite's own data (settings, recent
files, recovery copies, diagnostic log) is kept in folders named
`io.github.esyrisx.celvrite`, which you can delete by hand to remove everything:

- Windows: in `%APPDATA%` and `%LOCALAPPDATA%`;
- Linux: in `~/.config`, `~/.local/share` and `~/.cache`;
- macOS: in `~/Library/Application Support`, `~/Library/Logs`, `~/Library/Caches`
  and `~/Library/WebKit`.

Velin, the former name of Celvrite (versions 0.1.0 and 0.1.1), used folders named
`io.github.esyrisx.velin`, and the development builds called MarkLite
`io.github.marklite`, in the same places. An installed copy of the former Velin is
a separate application: uninstall it as above (its package name is `velin`).

## Code signing policy

**Status: planned.** Celvrite is preparing an application to the
[SignPath Foundation](https://signpath.org) program for open source projects, to sign
its Windows installers. **The installers published so far are not signed.** Once the
application is accepted and signing is active, this applies:

> Free code signing provided by SignPath.io, certificate by SignPath Foundation

([SignPath.io](https://signpath.io), [SignPath Foundation](https://signpath.org))

Team roles:

| Role                 | Members                               |
| -------------------- | ------------------------------------- |
| Authors (committers) | [EsyrisX](https://github.com/EsyrisX) |
| Reviewers            | [EsyrisX](https://github.com/EsyrisX) |
| Approvers            | [EsyrisX](https://github.com/EsyrisX) |

- Authors modify the source code; reviewers check every change proposed by people
  who are not committers (pull requests); approvers approve each signing request.
- Every signing request is **approved manually** by EsyrisX.
- Signed binaries are built only by the release workflow of this repository
  ([`.github/workflows/release.yml`](.github/workflows/release.yml)), on
  GitHub-hosted runners, from the source of this repository. No binary built on a
  personal computer is ever signed.
- Privacy: see [Privacy](#privacy).

## Privacy

This program will not transfer any information to other networked systems unless
specifically requested by the user or the person installing or operating it. Celvrite
connects to the network for one thing only, and only if you allow it: checking for a
new version (see [Update checks](#update-checks)).

- no telemetry, analytics, crash reports or accounts;
- the application can only load its own files (content security policy); remote
  images in a document are never loaded, and clicking a link in a document does not
  open it;
- the HTML export contains no remote resources. Its only script adds the Copy
  buttons of the code blocks; the page's content security policy allows that script
  alone (by its SHA-256 hash). Without JavaScript the page is complete, with no
  buttons, and the buttons are not printed.

### Update checks

The first time Celvrite starts, it asks whether to look for new versions: **Update
automatically**, **Only notify me** or **Never check**. Nothing is sent before you
answer. Closing the question without answering sends nothing, and the question comes
back at the next start. You can change your answer at any time in Settings
(**Updates at startup**).

If you allow it, Celvrite makes one request per start, about 5 seconds after its
window opens: `GET https://github.com/EsyrisX/Celvrite/releases/latest/download/latest.json`
(GitHub then redirects to its file servers). Only two headers are sent,
`User-Agent: tauri-plugin-updater/2.14.1` and `Accept: application/json`: no version of
Celvrite, no identifier, no cookie. GitHub sees your IP address and the time of the
request; see the GitHub Privacy Statement. If the request fails (offline, for example),
nothing is shown and nothing is retried before the next start.

With **Update automatically**, when a new version exists, its installer is also
downloaded from GitHub and its signature is checked against the public key built into
Celvrite. Nothing is installed until you click **Update and restart**.

**View release**, in the update banner, opens the release page in your web browser
when you click it. Celvrite keeps no record of these requests, apart from a line in its
diagnostic log.

One exception, during installation only: on Windows, if the Microsoft Edge WebView2
Runtime is missing (it comes with Windows 11 and up-to-date Windows 10), the installer
downloads it from Microsoft. No information about you or your documents is sent.

Everything Celvrite keeps stays on your computer, in its own folders (see
[Uninstalling](#uninstalling)): settings, recent files, recovery copies of unsaved
documents, and a diagnostic log (file names and paths may appear in it, never the
text of a document).

Celvrite displays its interface with the web view of the operating system (Microsoft
Edge WebView2 on Windows, WebKitGTK on Linux, WKWebView on macOS). These components
are not part of Celvrite and are covered by the privacy policies of their vendors.

## Interface language

The interface is available in **English** and **French**. By default, Celvrite uses the
language of your system: French if the system is in French, English for any other
language. To choose, open **Settings** (⚙) > **Language**: “Same as the system”,
“Français” or “English”. The new language is applied **the next time Celvrite starts**.

Dates and numbers follow the chosen language. Exported HTML pages do not declare a
language for your text, which can be in any language.

## Keyboard shortcuts

On macOS, use Cmd instead of Ctrl.

| Shortcut                                  | Action                                                   |
| ----------------------------------------- | -------------------------------------------------------- |
| Ctrl+N, Ctrl+O                            | New document, open a file                                |
| Ctrl+S, Ctrl+Shift+S                      | Save, save as                                            |
| Ctrl+E                                    | Switch between source mode and formatted mode            |
| Ctrl+B, Ctrl+I, Ctrl+K                    | Bold, italic, link                                       |
| Ctrl+Z, Ctrl+Y (or Ctrl+Shift+Z)          | Undo, redo                                               |
| Ctrl+F, Ctrl+H                            | Find, find and replace                                   |
| Ctrl+W                                    | Close the tab                                            |
| Ctrl+Tab, Ctrl+Shift+Tab                  | Next tab, previous tab                                   |
| Ctrl+Plus, Ctrl+Minus, Ctrl+0, Ctrl+wheel | Zoom in, zoom out, default zoom (50 % to 300 %)          |
| Ctrl+Shift+F                              | Focus mode (only the text stays visible)                 |
| Ctrl+Shift+C                              | Copy the code block where the cursor is (formatted mode) |
| Esc                                       | Close a dialog, then the search panel, then focus mode   |
| Ctrl+Shift+Enter, Ctrl+Shift+Backspace    | In a table (formatted mode): add, delete a row           |
| Ctrl+Alt+Enter, Ctrl+Alt+Backspace        | In a table (formatted mode): add, delete a column        |
| Tab in the last cell of a table           | Add a row                                                |
| Cmd+Q (macOS)                             | Quit, with the usual question if documents are not saved |

F5 and Ctrl+R do nothing: in a web view they would reload the page and lose unsaved
work.

## Files: encoding and line endings

- Files are read and written in **UTF-8**. A file in another encoding is refused with
  a message, rather than being opened at the risk of corrupting it.
- A UTF-8 **BOM**, if any, is kept.
- **LF** (Linux, macOS) and **CRLF** (Windows) line endings are kept. A file that
  mixes both is saved with the most common style (the status bar shows “mixed”).
- **Lone CRs** (classic Mac OS) are converted to LF on the first save; the status bar
  says so. The text itself does not change.
- Every save is **atomic**: the file always contains either the old version or the
  new one, even if the computer stops during the write.
- Files larger than 20 MB open after a confirmation; formatted mode is offered up to
  100 KB of text (it becomes slow beyond that).

## Known limitations

- Formatted mode rewrites some Markdown in a canonical form after an edit (for
  example `---` becomes `***`, tables are realigned); the rendered document is the
  same. Front matter, reference links and wiki links are not preserved by an edit in
  formatted mode: Celvrite warns you first. Raw HTML is kept but shown as code, never
  rendered.
- In formatted mode, regular expressions are not available in find and replace, and
  the undo history of a tab is lost when you switch tabs.
- In the PDF (Export as PDF…), code loses its colors, and formulas and diagrams are
  kept as source text. On Windows, **Print…** keeps formulas, diagrams and code
  colors, and the list of what is lost says so. Showing Mermaid diagrams and KaTeX
  formulas in the PDF is the main goal of version 0.6.0; code colors will be studied
  for it too.
- The embedded fonts of the PDF and of the PMD export cover the Latin, Greek and
  Cyrillic scripts only: a document with emoji, arrows or Chinese, Japanese or Korean
  characters, for example, is refused (the first missing characters are named).
  Right-to-left text (Hebrew, Arabic) is not supported yet. Quotes and lists nested
  more than 32 levels deep are refused too.
- PMD is a draft format (version 0.1) and may change. In a PMD export, formulas and
  diagrams are kept as source text. The fonts are embedded, about 170 KB for each face
  used (regular, bold, italic, bold italic, monospace): a short document with a
  heading gives a file of about 340 KB.
- PMD files open in their preview and in source mode only: formatted mode is not
  available for them yet, nor are inserting or dropping images, or exporting an open
  PMD file to PMD. A file with comments or a signature is read-only (saving it would
  break them). Celvrite checks PMD files with the reference implementation at commit
  `d2d8b89`; files from a later version of the draft may be refused.
- A catastrophic regular expression cannot be interrupted and may freeze the window
  for a while (search runs only when you press Enter).
- The interface language changes at the next start, not immediately.
- Installers are not signed yet (see above). macOS has not been tested by hand.

The full list, phase by phase, is in [`ROADMAP.md`](ROADMAP.md) (in French).

## Building from source

Prerequisites:

- [Rust](https://rustup.rs): the version is pinned by `rust-toolchain.toml` and
  installed automatically by rustup.
- Node.js 20 or later and [pnpm](https://pnpm.io) 10.
- The system dependencies of Tauri 2: see <https://tauri.app/start/prerequisites/>
  (on Debian or Ubuntu: `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `librsvg2-dev`,
  `libayatana-appindicator3-dev`).

```bash
pnpm install --frozen-lockfile
pnpm tauri dev      # run with hot reload
pnpm check          # typecheck, lint, format, TypeScript tests, bundle check
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
pnpm tauri build --config src-tauri/tauri.unsigned.json
                    # binaries and installers in src-tauri/target/release/bundle,
                    # without the update signatures (only the release workflow has the key)
pnpm notices        # regenerate THIRD-PARTY-NOTICES.md after a dependency change
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the development method, the data safety
rules and the conventions, and [`ARCHITECTURE.md`](ARCHITECTURE.md) for the design
(in French).

## Visual identity

The Celvrite identity pack is kept in [`assets/brand/`](assets/brand/):

| File            | Content                                                          |
| --------------- | ---------------------------------------------------------------- |
| `icon.svg`      | Symbol alone (the two shapes, without the word)                  |
| `logo.svg`      | Full logo for light backgrounds (symbol and the word “Celvrite”) |
| `logo-dark.svg` | Full logo for dark backgrounds                                   |
| `favicon.svg`   | Symbol on a rounded night-blue square                            |
| `favicon.ico`   | The same, 16, 32 and 48 px                                       |
| `icon-1024.png` | 1024 × 1024 icon, source of the PNG icons of the application     |
| `icon.ico`      | Windows icon, 16 to 256 px                                       |
| `icon.icns`     | macOS icon                                                       |

The PNG icons of `src-tauri/icons/` (window, taskbar, Linux) are generated from
`icon-1024.png`; `icon.ico` (`.exe`, NSIS and MSI installers) and `icon.icns`
(macOS) are the files of the pack, copied as they are:

```bash
pnpm tauri icon assets/brand/icon-1024.png
cp assets/brand/icon.ico assets/brand/icon.icns src-tauri/icons/
```

(The command also creates Android and iOS icons, not used here: delete
`src-tauri/icons/android` and `src-tauri/icons/ios`.)

Colors: electric blue `#3044EF`, mint green `#3DE7AB`, night blue `#0C1930`, dark
text `#111827`. The word “Celvrite” in `logo*.svg` is drawn as paths (no font
needed).

## License

The source code of Celvrite is released under the [MIT License](LICENSE).

The name **“Celvrite”** and its logos, symbol and icons are **reserved** and are not
covered by the MIT License: see [`assets/brand/TRADEMARKS.md`](assets/brand/TRADEMARKS.md).
In short, you may refer to the project by its name and redistribute the official
releases; a modified version (fork) must use another name and other icons.

Celvrite includes third-party software (Tauri, CodeMirror, Milkdown, KaTeX and its
fonts, Mermaid, highlight.js and many Rust crates and JavaScript packages). Their
licenses are listed in [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md), a file
that is also installed with Celvrite.
