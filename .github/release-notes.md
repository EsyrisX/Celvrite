Velin {{VERSION}} is the first public release of Velin, a lightweight desktop
Markdown editor for Windows, Linux and macOS. Velin was called “MarkLite” during its
development.

## What's new

- **Two editing modes**, switched with Ctrl+E: source mode (the Markdown itself) and
  formatted mode (the rendered document). Switching without editing never changes a
  single byte of the file.
- **Formatting toolbar** in both modes: headings, bold, italic, lists, task lists,
  quotes, code blocks, links, images, tables, formulas and Mermaid diagrams.
- **Rich content** in formatted mode: syntax highlighting, KaTeX formulas, Mermaid
  diagrams, local images (remote images are never loaded).
- **Tabs**, recent files, find and replace, status bar, focus mode, zoom, light and
  dark themes.
- **Export** to a standalone HTML page, and to PDF through the print dialog.
- **Your work is protected**: atomic saves, recovery after a crash, detection of
  changes made by other programs, optional auto save.
- **Interface in English or French** (Settings > Language).

The full list of changes is in
[CHANGELOG.md](https://github.com/EsyrisX/Velin/blob/v{{VERSION}}/CHANGELOG.md).

## Which file to download

| System                                           | File                                                                                      |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Windows (recommended)                            | `Velin_{{VERSION}}_x64-setup.exe`: English or French, following Windows                   |
| Windows, MSI installer                           | `Velin_{{VERSION}}_x64_en-US.msi` (English) or `Velin_{{VERSION}}_x64_fr-FR.msi` (French) |
| Linux (Debian 12, Ubuntu 22.04 and later)        | `Velin_{{VERSION}}_amd64.deb`                                                             |
| Linux (Fedora, openSUSE)                         | `Velin-{{VERSION}}-1.x86_64.rpm`                                                          |
| Linux (other distributions, glibc 2.35 or later) | `Velin_{{VERSION}}_amd64.AppImage`                                                        |
| macOS (Intel and Apple Silicon)                  | `Velin_{{VERSION}}_universal.dmg`: **not tested by hand yet**                             |

Linux: the three packages need **glibc 2.35 or later** (for example Ubuntu 22.04,
Debian 12, Fedora 36 and later). The `.deb` and `.rpm` packages also need WebKitGTK
4.1 from the distribution; the AppImage includes it.

## Windows: SmartScreen warning

The installers are **not signed yet**. Windows SmartScreen may show “Windows
protected your PC”: click **More info**, then **Run anyway**. Signing through the
SignPath Foundation program for open source projects is planned after this release.

## macOS: Gatekeeper

The application is **not signed and not notarized**, and macOS support has **not
been tested by hand yet**. The first time macOS refuses to open it, go to System
Settings > Privacy & Security and click **Open Anyway** (on older versions of macOS,
right click the application and choose **Open**).

## Check your download (SHA-256)

`SHA256SUMS.txt`, attached to this release, lists the SHA-256 checksum of every file.

Windows (PowerShell), then compare with the line of `SHA256SUMS.txt`:

```powershell
Get-FileHash .\Velin_{{VERSION}}_x64-setup.exe -Algorithm SHA256
```

Linux, in the folder that contains the downloaded files and `SHA256SUMS.txt`:

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
```

macOS:

```sh
shasum -a 256 --check --ignore-missing SHA256SUMS.txt
```

## Upgrading from MarkLite

1. Install Velin and start it once: your recent files and the recovery copies of
   MarkLite are copied (nothing is deleted). Your settings (theme, font, size, zoom,
   default mode, auto save) start from the defaults: set them again in Settings.
2. Then uninstall MarkLite (Windows: Settings > Apps). If the uninstaller offers to
   delete the application data, you can leave it unticked to keep the old folder as a
   backup, and delete it by hand later.

## Known limitations

See the “Known limitations” section of the
[README](https://github.com/EsyrisX/Velin/blob/v{{VERSION}}/README.md#known-limitations).
