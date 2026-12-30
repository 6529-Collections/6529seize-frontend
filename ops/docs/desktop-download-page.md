# 6529 Desktop download page

Parent: [Documentation](README.md)

## Overview

`/desktop` is where people download the test release of 6529 Desktop, the
6529.io experience as an installed app for Windows (64-bit) and macOS. The
Mac app runs on Apple silicon. It runs on Intel Macs from the release that
lists a universal image. A 64-bit Linux version, without calls, appears from
the release that lists one
([Systems follow the newest release](#systems-follow-the-newest-release)).
To reach the page, open the **6529 Desktop** card, labeled Recommended, on
[6529 Apps](navigation/feature-6529-apps-page.md), or search for
**6529 Desktop** in site search. The card's separate Known issues link opens
`/desktop/known-issues`.

| Route                                | What it serves                                                                                                    |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `/desktop`                           | What 6529 Desktop is, the newest release's downloads, every file with its SHA-256, how to check one, and feedback |
| `/desktop/guide`                     | Installing on Windows, a Mac and Linux, signing in, signing with a browser wallet, updating, logs, uninstalling   |
| `/desktop/known-issues`              | What does not work yet in the test release, and what Classic did that 6529 Desktop does not                       |
| `/desktop/releases`                  | Every release in the list, newest first, each under its version as anchor (the list's `notes_url`)                |
| `/desktop/download/<file>`           | For the newest release, a 302 to a presigned S3 URL that works for 5 minutes                                      |
| `/desktop/download/<version>/<file>` | The same, for any release the list names and does not list as unsafe                                              |
| `/desktop/releases.json`             | The signed release list, byte for byte ([developer page](developer/desktop-release-list.md))                      |
| `/desktop/releases.json.sig`         | The list's signature, byte for byte                                                                               |

Every page shows, under its title, that 6529 Desktop is a test release,
that people should expect problems and not rely on it for anything that
matters, with a link to the known issues.

The pages send `noindex, nofollow` (their metadata, and the `X-Robots-Tag`
header that `config/nextConfig.ts` sets on `/desktop/:path*`), and
`next-sitemap.config.ts` leaves them out of the sitemap. The 6529 Help Bot
and header search link to the download page. Page views under `/desktop` are not
counted as profile views (`services/analytics/pageClassification.ts`).

The code is in `app/desktop/`, `components/desktop-page/` and
`lib/desktop-releases/`. The menu, notice, text-page body, file table,
command list, build line, figure and empty state live in
`components/release-section/`. The download route's path rules and answer
live in `lib/release-section/download.ts`. Both are written so the 6529 AI
pages can use them, and the 6529 AI pages do not use them yet.

## Before a list is published

Until the bucket holds a list:

- `/desktop` says no release is published yet, offers no download, and
  still shows what 6529 Desktop is, that Linux comes later, and where to
  give feedback.
- `/desktop/guide` reads in full, and describes the installers ("the
  Windows installer you downloaded") instead of naming them. It has no
  Linux section.
- `/desktop/known-issues` reads in full, with the systems entries for a
  release without Linux or Intel Macs.
- `/desktop/releases` says no release is published yet.
- Every `/desktop/download/...` path answers 404, and
  `/desktop/releases.json` and `.sig` answer 404 `No release list yet.`

## Releases

The pages read the same list `/desktop/releases.json` serves, from the
bundle `feed/releases.bundle.json` in the private bucket
`6529-desktop-releases-06c6aa2e` in `us-east-1` (built into
`lib/desktop-releases/releaseList.ts`; `DESKTOP_RELEASES_BUCKET` and
`DESKTOP_RELEASES_REGION` override it). The release files are in the same
bucket:

| Key                         | Content                                                  |
| --------------------------- | -------------------------------------------------------- |
| `feed/releases.bundle.json` | The list and its signature, one object                   |
| `releases/<version>/<file>` | Every file the list names for that release, by that name |

The production servers' instance role may read `feed/*` and `releases/*`
and list the bucket, so a missing object is a 404. For 0.1.0-rc.2 the
publisher writes, besides the bundle, each file the list names under
`releases/0.1.0-rc.2/`, such as
`releases/0.1.0-rc.2/6529-Desktop_0.1.0-rc.2_windows-x64-setup.exe`,
`releases/0.1.0-rc.2/6529-Desktop_0.1.0-rc.2_macos-arm64.dmg` and
`releases/0.1.0-rc.2/SHA256SUMS`.

### The signature

The list has the validator's format (6529 Desktop's `docs/updates.md`,
section 1). Before the pages read anything from it, the site checks its
signature as the app does: ECDSA over secp256k1 of
SHA-256(`6529 Desktop releases v1`, a zero byte, the list's bytes), by a
key that `lib/desktop-releases/signingKeys.ts` lists. That file pins the
6529 Desktop release key in AWS KMS, alias `alias/6529-desktop-releases`,
address `0xf91Ed41FE48448395Ac484f678a2E52fA922d055`, the only key in the
app's `updates::TRUSTED_KEYS`. The validator's list fails this check (other
domain, other key), and the reverse.

A signature that does not verify, a list whose `format` is not 1, or a
bucket error means the pages offer nothing: the download page says the
release list could not be loaded, and every download answers 503. The
routes `releases.json` and `.sig` still serve what the bucket holds; the
app checks it.

Each server checks a list's signature once each time it reads the list. The
site keeps no minimum `sequence` value of its own, so the pages show the list
the routes serve.

### The fields the pages read

Each release needs `version`, `channel` and a `date` (or `published_at`),
and may have `commit` and `notes`. Each file needs `name` and a hex
`sha256`, and may have `size`. The newest release is the one with the
highest version. The pages link only its files; older releases are on
`/desktop/releases` with their SHA-256 and no download link. An older
release's files can still be fetched at `/desktop/download/<version>/<file>`
while the list names that release and does not list it in
`unsafe_versions`: 6529 Desktop's Windows updater downloads its own
version's installer that way while it updates. A version or file the list
does not name answers 404.

The buttons pick the installers by name (`lib/desktop-releases/releaseFiles.ts`):

| System  | File name ends in                               | Shown as                                                                                                                                    |
| ------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows | `_windows-x64-setup.exe`                        | Download for Windows: "Windows, 64-bit Intel or AMD"                                                                                        |
| Mac     | `_macos-universal.dmg`, else `_macos-arm64.dmg` | Download for Mac: "Mac (Apple silicon and Intel), macOS 13.5 or later", or "Mac with Apple silicon, macOS 13.5 or later" for an arm64 image |
| Linux   | `_linux-x86_64.AppImage`                        | Download for Linux: "Linux, 64-bit Intel or AMD, without calls"                                                                             |

The big button is the visitor's system, from the User-Agent. A Linux
visitor gets the AppImage first when the release lists one and the browser
does not say ARM (`aarch64`). Other Linux visitors, phones and unknown
systems get Windows and Mac, with the rest under **Also available**.

When the newest release lists only the universal Mac image, the download
page, install guide and known issues explain the one-time manual upgrade
from 0.1.0-rc.4 and earlier. Check **Apple menu > About This Mac**.
On macOS 13.5 or later, download and install the universal app manually.
On earlier versions of macOS, keep the installed app until you update macOS.

A release can also list the universal image twice, as `_macos-universal.dmg` and, for the updaters of
earlier versions, which update only from that name, as `_macos-arm64.dmg`.
The page offers the universal name; the all-files table calls the other
"the same disk image under its earlier name" when the two SHA-256 values
match, and "App (.dmg), Apple silicon only" when they do not.

The check section prints `Get-FileHash` (Windows), `shasum -a 256` (Mac)
and `sha256sum` (Linux) for the installers the release lists, and says
the AppImage is not code-signed. `SHA256SUMS` opens as text and
`release.json` as JSON; every other file downloads under its name.

### Systems follow the newest release

Copy that names Intel Macs or Linux is chosen from the newest release in
the verified list, so none of it appears before a release offers that
file (`hasUniversalMacInstaller`, `hasDesktopInstaller` and
`getDesktopSystemsText` in `lib/desktop-releases/`):

- The lead, the **Runs on** fact, the guide's **Before you start** and the
  note for other systems name the systems as a list. Intel Macs and Linux
  ("without calls") appear only when listed. Both full Mac names say
  "macOS 13.5 or later". Without Linux the list ends "Linux comes later".
- With Linux listed:
  - the Linux visitor's note: no calls, no self-install of updates, and a
    link to the guide;
  - the code-signature fact: "none on Linux";
  - the guide's **Install on Linux** section, with its steps:
    - FUSE 2 on Ubuntu: `libfuse2` on 22.04, `libfuse2t64` on 24.04 and
      later;
    - `chmod +x`;
    - a Secret Service credential store, such as GNOME Keyring or KWallet,
      to sign in;
    - opening it once after moving the file;
  - Linux lines under **Update**, **Find the logs** and **Uninstall**;
  - known issue 6, "Linux: no calls, and updates by hand".
- With the universal image listed: known issue 7 becomes "Macs need macOS
  13.5 or later" (without it, "Macs with Apple silicon only, macOS 13.5 or
  later"), and the all-files table says "Apple silicon and Intel" for the
  universal image and "Apple silicon only" for an older
  Apple-silicon-only one.
- The Mac button summaries, the full system names and entry 7 say macOS
  13.5 or later, whatever the newest release is.

The guide and the known issues read the list at request time for this
(`connection()`), as the download page does.

### Add a release

A release needs no site deploy.

1. Upload the release's files to `releases/<version>/`.
2. Check each file against `SHA256SUMS`.
3. Publish the new bundle with 6529 Desktop's
   `packaging/releases-feed.sh publish`.

Each server reads the list again after a minute (`SNAPSHOT_TTL_MS` in
`lib/desktop-releases/releaseList.ts`), so the pages show the new release
within a minute.

## Screenshots

The guide shows two real captures of the app, cropped to its own window or
dialog, in `public/desktop/`: the first launch on a Mac, and the signature
request dialog with its request code and content fingerprint. Before adding
one, check that it shows no other person's handle, wave content, address or
account detail.

## Text

All copy is in the `desktop-download` message namespace
(`i18n/messages/desktopDownload.en-US.json`), including the guide and the
known issues, which are Markdown messages. Only en-US exists, so every
other locale shows the en-US copy on every `/desktop/*` page. The download
route's 404 and 503 bodies are messages too, because a person can read them
in a browser tab. The `releases.json` routes' bodies stay plain protocol
text for the app, as the validator's and 6529 AI's do. File names, commands,
the publisher name and the key's address stay as written in every language.

The known issues are the ones verified for the first signed test builds;
update them with each release. Entry 8, under **Coming from 6529 Desktop
Classic**, says what Classic did that 6529 Desktop does not carry over
(seed wallets, the IPFS node and local indexers, running in the
background).

Entry 7 says the Mac app needs macOS 13.5 or later. When the release lists
an arm64 installer, the entry warns that on an older macOS, an
installed release that works there can install a newer one by itself, and
macOS then does not open it. The entry tells people to update macOS first
or turn off **Install updates automatically**. It names no release,
because the updater installs whichever release is newest.

The guide's **Find the logs** section names `web-server.log` and
`web-server.previous.log` and their folder per system: Windows
`%LOCALAPPDATA%\io.6529.desktop\logs`, Mac `~/Library/Logs/io.6529.desktop`,
and Linux `~/.local/share/io.6529.desktop/logs` once Linux is listed.

Feedback goes to the public "6529 Desktop" wave, a subwave of Ministry of
Validation. Its report template asks for the system and its version, the
app version shown in the title bar, what you did, what happened, and a
screenshot.

## Connect an account

On 6529.io, open the account menu, select
[**Connect Device**](navigation/feature-share-modal.md#connect-device), and
choose **Desktop**. Choose **Connect only** or **Connect with Post Signing &
DM Encryption**, then open the link and accept the connection in the app.
