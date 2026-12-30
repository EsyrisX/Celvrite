Celvrite {{VERSION}}: a lightweight desktop Markdown editor for Windows, Linux and
macOS.

## What's new in {{VERSION}}

{{WHATS_NEW}}

The full list of changes is in
[CHANGELOG.md](https://github.com/EsyrisX/Celvrite/blob/v{{VERSION}}/CHANGELOG.md).

## Which file to download

| System                                           | File                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Windows (recommended)                            | `Celvrite-windows-x64-setup.exe`: English or French, following Windows                  |
| Windows, MSI installer                           | `Celvrite-windows-x64-en-US.msi` (English) or `Celvrite-windows-x64-fr-FR.msi` (French) |
| Linux (Debian 12, Ubuntu 22.04 and later)        | `Celvrite-linux-amd64.deb`                                                              |
| Linux (Fedora, openSUSE)                         | `Celvrite-linux-x86_64.rpm`                                                             |
| Linux (other distributions, glibc 2.35 or later) | `Celvrite-linux-amd64.AppImage`                                                         |
| macOS (Intel and Apple Silicon)                  | `Celvrite-macos-universal.dmg`: **not tested by hand yet**                              |

The file names do not contain the version number: the version is the title of this
page, and Celvrite shows it under **About Celvrite**, at the bottom of Settings.

`Celvrite-macos-universal.app.tar.gz` and `latest.json` are used by automatic updates
(see the Privacy section of the README): you do not need to download them.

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
Get-FileHash .\Celvrite-windows-x64-setup.exe -Algorithm SHA256
```

Linux, in the folder that contains the downloaded files and `SHA256SUMS.txt`:

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
```

macOS:

```sh
shasum -a 256 --check --ignore-missing SHA256SUMS.txt
```

<!-- upgrading:start -->

## Upgrading from an earlier version

Install the new version over the previous one, with the same kind of installer
(`.exe`, `.msi`, `.deb` or `.rpm`; for the AppImage, replace the file): no need to
uninstall first. Your settings, recent files and recovery copies are kept.

<!-- upgrading:end -->

## Known limitations

See the “Known limitations” section of the
[README](https://github.com/EsyrisX/Celvrite/blob/v{{VERSION}}/README.md#known-limitations).
