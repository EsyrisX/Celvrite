<!--
Proposition de notes de version de la 0.4.0 (X6, étape 5), pour relecture : aucune
publication. Texte produit par `node scripts/release-notes.mjs 0.4.0` depuis
`.github/release-notes.md` et `.github/whats-new/0.4.0.md`, que release.yml
assemble de la même façon. Un test vérifie que cette copie suit ces fichiers.
-->

Celvrite 0.4.0: a lightweight desktop Markdown editor for Windows, Linux and
macOS.

## What's new in 0.4.0

**Open, edit and export Portable Markdown files.** Celvrite can now open `.pmd` files
in the [Portable Markdown](https://portablemarkdown.com) format, show them as they
would be printed, edit their body and save them. PMD 0.1 is still a **draft** and may
change: Celvrite reads, checks and lays out these files with the reference
implementation (`pmd-rs`) at commit `d2d8b89`.

- **Open**: Open dialog, recent files, drag and drop, or double-click a `.pmd` file
  (the installers associate it with Celvrite). A file in another version of the
  format, or that is not Portable Markdown, is refused with a clear message; a file
  with errors opens with a banner that lists them.
- **Preview**: a faithful view, page by page, as the reference tool `pmd` would print
  it. Opening, viewing, zooming and closing never change a single byte of the file.
- **Edit**: Ctrl+E switches between the preview and the body, which you edit as
  Markdown in source mode. The preview shows your changes before you save.
- **Save**: only the body changes; metadata, style, fonts, embedded images and form
  are kept byte for byte. The whole file is checked before it is written: if it would
  not be valid, **nothing is written**, and a message gives the line and how to fix it.
  Auto save, crash recovery and the detection of changes made by other programs work
  for PMD files too.
- **Save As**: a `.pmd` copy, or the body alone as Markdown if you choose a `.md` or
  `.markdown` name (what is lost is listed first). Any other name stays a PMD file,
  with `.pmd` added.
- **Export**: to PDF, the same PDF as `pmd pdf`, from the body as it is in the editor
  (comments become PDF notes, the signature does not appear); to HTML, the body, with
  what is lost listed first. Exporting never changes the document.
- **Safer names**: when Celvrite adds an extension to the name you typed (for example
  `notes` becomes `notes.md`), it never replaces an existing file of that name: the
  save or export is refused and nothing is written.
- **Limitations**: formatted mode is not available for PMD files yet, nor are
  inserting or dropping images and exporting an open PMD file to PMD. A file with
  comments or a signature is read-only, since saving it would break them.

Still using Velin? Install Celvrite as explained in the
[notes of version 0.2.0](https://github.com/EsyrisX/Celvrite/releases/tag/v0.2.0)
(Upgrading from Velin), then install this version over it.

The full list of changes is in
[CHANGELOG.md](https://github.com/EsyrisX/Celvrite/blob/v0.4.0/CHANGELOG.md).

## Which file to download

| System                                           | File                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Windows (recommended)                            | `Celvrite_0.4.0_x64-setup.exe`: English or French, following Windows                      |
| Windows, MSI installer                           | `Celvrite_0.4.0_x64_en-US.msi` (English) or `Celvrite_0.4.0_x64_fr-FR.msi` (French) |
| Linux (Debian 12, Ubuntu 22.04 and later)        | `Celvrite_0.4.0_amd64.deb`                                                                |
| Linux (Fedora, openSUSE)                         | `Celvrite-0.4.0-1.x86_64.rpm`                                                             |
| Linux (other distributions, glibc 2.35 or later) | `Celvrite_0.4.0_amd64.AppImage`                                                           |
| macOS (Intel and Apple Silicon)                  | `Celvrite_0.4.0_universal.dmg`: **not tested by hand yet**                                |

Linux: the `.deb` and `.rpm` packages need **glibc 2.34 or later** and WebKitGTK 4.1
from the distribution; the AppImage needs **glibc 2.35 or later** and includes
WebKitGTK. Ubuntu 22.04, Debian 12 and later versions meet both.

## Windows: SmartScreen warning

The installers are **not signed yet**. Windows SmartScreen may show “Windows
protected your PC”: click **More info**, then **Run anyway**. Signing through the
SignPath Foundation program for open source projects is planned (see the Code
signing policy below).

## macOS: Gatekeeper

The application is **not signed and not notarized**, and macOS support has **not
been tested by hand yet**. The first time macOS refuses to open it, go to System
Settings > Privacy & Security and click **Open Anyway** (on older versions of macOS,
right click the application and choose **Open**).

## Code signing policy

Signing of the Windows installers through the SignPath Foundation program is
**planned**; the installers of this release are **not signed**. Team roles, approval
of each signature and privacy: see the
[Code signing policy](https://github.com/EsyrisX/Celvrite#code-signing-policy).

## Check your download (SHA-256)

`SHA256SUMS.txt`, attached to this release, lists the SHA-256 checksum of every file.

Windows (PowerShell), then compare with the line of `SHA256SUMS.txt`:

```powershell
Get-FileHash .\Celvrite_0.4.0_x64-setup.exe -Algorithm SHA256
```

Linux, in the folder that contains the downloaded files and `SHA256SUMS.txt`:

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
```

macOS:

```sh
shasum -a 256 --check --ignore-missing SHA256SUMS.txt
```

## Upgrading from an earlier version

Install the new version over the previous one, with the same kind of installer
(`.exe`, `.msi`, `.deb` or `.rpm`; for the AppImage, replace the file): no need to
uninstall first. Your settings, recent files and recovery copies are kept.


## Known limitations

See the “Known limitations” section of the
[README](https://github.com/EsyrisX/Celvrite/blob/v0.4.0/README.md#known-limitations).
