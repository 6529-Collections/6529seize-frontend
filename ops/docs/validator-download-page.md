# Validator download page

Parent: [Documentation](README.md)

## Downloads and public routes

Download the latest 6529 validator from `/validator`. The password gate covers the pages and downloads listed below. The signed feed, phone authorization page and cloud startup script remain public so validators can update, wallets can sign and new servers can start setup.

| Route | What it serves | Access |
| --- | --- | --- |
| `/validator` | The downloads of the newest release, with SHA-256 | Password |
| `/validator/guide` | The tester guide | Password |
| `/validator/hardware` | A permanent redirect to the guide's Path B, at What to buy (`/validator/guide/home-box#what-to-buy`). The guide holds the hardware facts | Password |
| `/validator/known-issues` | Known issues and workarounds | Password |
| `/validator/releases` | Every release, newest first, with its files' SHA-256; only the newest has download buttons, and an unsafe release none | Password |
| `/validator/download/<version>/<file>` | For the newest release only, a 302 to a presigned S3 URL that works for 5 minutes | Password |
| `/validator/download/<file>` | The same, for the newest release | Password |
| `/validator/releases.json` | The signed release feed, byte for byte | Public |
| `/validator/releases.json.sig` | The feed's signature, byte for byte | Public |
| `/validator/authorize` | A phone signs a validator's authorization from its link (see [Authorize from a phone](#authorize-from-a-phone)) | Public |
| `/validator/cloud-init-v1.sh` | The cloud startup script, `public/validator/cloud-init-v1.sh`, as plain text (see [The cloud startup script](#the-cloud-startup-script)) | Public |

The pages send `noindex, nofollow`, and the sitemap leaves them out. `robots.txt` does not name them.

## Set up and check a validator

Start at `/validator/guide`. Pick a computer you can keep online. You can follow the network without TDH. A wallet with positive TDH can qualify on its own. Creating an identity and buying a Meme are optional. If an identity has signing rules and multiple wallets, the rules must choose which wallet's validator counts. See `/validator/guide/identity#which-wallet-signs`.

On `/validator/guide/authorize`, check the site, purpose, wallet, key endings and shares. Signing replaces the complete list of keys. Those keys can sign TDH, vote and propose blocks. They cannot move funds or NFTs. Reject any transaction or fee. Never share private keys, seed phrases or one-time links.

Use `/validator/guide/check#after-setup` to check progress.

1. **Today** shows the first signing date. Authorized means setup is complete. In installation tests on 22 November 2026, the first sync took from under an hour to about three hours. Check **History** on the date shown. Signing usually starts around 00:15 UTC and closes at 19:00 UTC.
2. **Network** shows the daily list. At 22:00 UTC the network sets the next UTC day's list. A key that misses the cutoff must wait for another list. Check **Chain** for included votes. The network draws block proposers separately by TDH weight, so a validator can vote without proposing a block.
3. **Balance** shows estimates and awards in $fake6529 test money. Votes can earn awards without a proposal. Settlement requires a recorded TDH signature from that key for the day, the close of voting and application of the next TDH day. Awards vest over 90 days.

## The password gate

`proxy.ts` calls `lib/validator-page/proxyGate.ts` for every path under `/validator`. A request without a valid cookie gets the password form in place of the page it asked for. Each page and the download route check the cookie again. While the gate is on, the cloud startup script can't download a release, so it installs nothing on a new server ([The cloud startup script](#the-cloud-startup-script)).

- The form posts to `/validator/unlock`. Each address gets 10 tries in 15 minutes, right or wrong. Each server process also accepts at most 100 wrong passwords in 15 minutes from all addresses together; after that the form asks everyone to wait until the window ends. Right passwords do not count toward that budget.
- A correct password sets `validator_access`: `HttpOnly`, `Secure`, `SameSite=Strict`, path `/validator`, for 30 days. It holds an expiry and an HMAC whose key comes from the password through scrypt, so changing the password signs every tester out.
- A link from another site arrives without the `SameSite=Strict` cookie. The gate reloads the page once from 6529.io to send the cookie. The validator's Tor screens and **Report a problem** link to `/validator#send-feedback`. Both the reload and the password form preserve the section, including the trip to `/validator/unlock` and back. Keep the `send-feedback` id on the download page.
- The gate matches the path after decoding it once and folding repeated slashes, so `/%76alidator/<file>` and `/validator%2F<file>` are gated like `/validator/<file>`; a malformed escape cannot hide the prefix.

The password is never in the repository. Production reads it from the `VALIDATOR_PAGE_PASSWORD` environment variable, which the `Web Deploy - PROD` workflow copies from the `production` environment's GitHub secret of the same name into the Elastic Beanstalk environment.
### Change the password

1. Set the new value: `gh secret set VALIDATOR_PAGE_PASSWORD --env production`.
2. Run `Web Deploy - PROD`. Testers then need the new password.

### Open the pages to everyone

Set the production variable with `gh variable set VALIDATOR_PAGE_PUBLIC --env production --body true`. Then run `Web Deploy - PROD`.

Only the variable opens the pages. With the variable not `true`, a missing or empty `VALIDATOR_PAGE_PASSWORD` stops the deploy before the Elastic Beanstalk environment is updated, instead of opening the pages.

The workflow sets `VALIDATOR_PAGE_PUBLIC=true` on Elastic Beanstalk. Setting the same property directly on the environment restarts the app without a deployment. The cloud startup script needs public downloads. Remove the `/validator` sitemap exclusions to let search engines list the pages.

## Authorize from a phone

The validator's Authorize step shows a QR code and a link to `/validator/authorize#<draft>`. The browser omits the fragment after `#` from the page request. The authorization page reads the draft from that fragment.

- The page rebuilds and checks the typed data from the link. It shows the account, validator keys, shares and authorization number before you sign.
- The signed domain salt identifies the network. Only the mainnet salt means mainnet. The page marks other salts as Test network and rejects a test network link carrying the mainnet salt.
- Compare each eight-character key code with the validator's Keys page or Authorize step. The page shows the full public key in groups of eight hexadecimal characters. The last group is the code. Both the code and the “this validator” mark come from the link. The page warns you if other keys have a share and shows how much.
- The page warns when the authorization number exceeds 1,000,000. The validator normally adds one to the previous number. A replacement needs a higher number because the network keeps the highest.
- The page asks the account's own wallet to sign through AppKit without the site's sign-in prompt.
- Copy the signature back to the validator. It checks the signature against its own draft. Verify the account, key codes, authorization number and network. A test network signature counts only on that network.

The phone authorization page is public even when the password gate is on. The wallet receives the signing request through AppKit. Keep the link to yourself. Open only a link you generated on your own validator.

## Reading language

The guide, phone authorization page and All files section use the browser language where available. Missing translations fall back to US English.

- The guide uses `validator-guide` messages for the steps, pages, headings and inline links. Quoted controls keep their English names so readers can find them in the validator.
- The phone page uses `validator-authorize` for instructions and accessible names. The product name stays 6529 Validator.
- All files uses `validator-files` for its controls and `validator-guide` for known file descriptions. File names and shell commands stay unchanged.

## Releases

The site reads releases from a private S3 bucket in `us-east-1` with versioning and Block Public Access enabled. The Elastic Beanstalk instance role supplies short-lived credentials. Its `validator-releases-read` policy grants `s3:GetObject` on `feed/*`, `releases/*` and `content/*`. The pages read only the feed and release files.

| Key | Content |
| --- | --- |
| `feed/releases.json` | The signed release feed |
| `feed/releases.json.sig` | Its signature |
| `releases/<version>/<file>` | Each release's files, `SHA256SUMS` and `release.json` included |

Testers do not need to add peers. Keep peer addresses off these pages and out of this public repository.

The site reads the feed once a minute and keeps the last good copy for an hour if S3 fails. It serves the two feed files unchanged, so the signature verifies against what validators download.

The site checks the signature before reading the feed. The signer address in `releases.json.sig` must match a key in `lib/validator-page/feedSigningKeys.ts`. Add a successor key there before retiring the old one. The site checks the ECDSA signature over secp256k1 using the SHA-256 digest of the prefix `6529 Validator releases v1`, a zero byte and the feed bytes.

Each server instance remembers the highest `sequence` it has served until it restarts. A lower sequence or a missing or invalid signature counts as a failed read. Once the last good copy expires, the pages show a release list error. Downloads stop and `releases.json` returns HTTP 503.

The feed must fit in 56 KiB so it can travel with its signature in one validator message. The producer drops the oldest test releases to stay within this limit. The site treats a larger feed as a failed read.

The pages take each file's SHA-256 from the signed feed. The Publisher column under All files lists the expected signer, 6529 Collection LLC, and Apple notarization for Mac files. The site does not check code signatures. Only the newest release offers downloads. Older releases keep their checksums in the feed and on the history page, but their download links return HTTP 404. The validator uses semantic version order to select the newest release, regardless of the dates.

### Add a release

No site deploy is needed.

1. Upload the verified release folder to `releases/<version>/`, and check each object's SHA-256 against `SHA256SUMS`.
2. Upload the new `feed/releases.json` and `feed/releases.json.sig`. Upload the feed last, so the page never lists a file that is not there yet. Until both are in place the pair does not verify, and the site keeps the last good feed.

A release must keep everything in [What v1 depends on](#what-v1-depends-on), or new cloud servers that use the startup script install nothing.

The pages show a new release within a minute. The main download button uses the visitor's system and, in Chromium, CPU hints. Other systems lists all five formats, `.dmg`, `-Setup-<version>-x64.exe`, `_amd64.deb`, `_arm64.deb` and `-x86_64.AppImage`. The page shows the full release version from the feed even when the file name omits the release candidate suffix. Look under Linux and the terminal or All files and checksums for the Windows `-x64.msi` and the `validator-<version>-<target>` archives. If there is no `Setup.exe`, the Windows button downloads the MSI. All files and checksums and the history page also list the GPL source for Tor's bridge program as `lyrebird-<version>-source.tar.gz` or, from version 0.31.2, `lyrebird-<version>-go<Go version>-source.tar.gz`.

### The feed fields the site reads

Each entry of `releases` needs `version`, `channel` and `published_at` (an ISO 8601 date or time), with optional `commit`, `software_id`, `notes` and `files`. Each file needs `name` and a lowercase hex `sha256`, with an optional `size` in bytes. Entries and files that break these rules are left out.

The site reads the fields that mark a release urgent or unsafe from the signed feed. It limits the reason to 300 characters on one line and omits it if it contains a control character.

| Field | What the pages do with it |
| --- | --- |
| `severity`, `reason` (per release) | When the offered release is `urgent`, or has a severity the site doesn't know, the download page shows its reason above the download. Absent or `normal`: no notice. |
| `min_supported`, `deadline`, `deadline_reason` | Shown in that notice: "If you run a release before `min_supported`, update by `deadline`", then `deadline_reason`. A `deadline` counts only in the form `YYYY-MM-DDTHH:MM:SSZ` and with a valid `min_supported`, as in the validator. |
| `unsafe_versions: [{version, reason}]` | The releases page marks each listed release Unsafe, with its reason, and never as Latest. If the newest release is listed, no release is offered: the download page says why, and its files answer 404. |

## The cloud startup script

`public/validator/cloud-init-v1.sh` sets up a validator on a new cloud server, on its first start, as root:

1. It stops at once on a system without `dpkg`, `apt-get` or `python3`: it is for Ubuntu and Debian.
2. It adds a 2 GB swap file if the server has none and the disk has 4 GB free, which leaves at least 2 GB after the swap file. If it can't, it goes on without one. On EC2's default 8 GiB disk, Ubuntu 24.04 had 4.7 GiB free at first boot and 2.3 GiB after setup (measured 2026-11-23).
3. It reads `/validator/releases.json` and takes the newest release, the one the pages offer. It stops if that release is listed as unsafe or has no `.deb` of the package's own name for the machine.
4. It downloads the `.deb` from `/validator/download/` into `/var/cache/6529-validator-setup/` and checks its SHA-256 against the release list before it installs it. `apt-get update` gets up to 6 tries, 20 seconds apart, because another apt can hold its lists in a server's first minutes.
5. It sets the validator up in data-center mode, with its page at `127.0.0.1:6530`, and restarts it.

Every download is HTTPS only and tries again 5 times: 10 seconds apart, or 60 seconds when 6529.io answers 503 with `Retry-After: 60`, as the feed and the download route do. The output goes to `/var/log/cloud-init-output.log`. Each step that fails ends with a line that starts "6529 validator:".

A marker file, `/root/.6529-validator-setup-done`, stops the script from running twice: with the marker there, it prints "6529 validator: already set up." and stops. To run it again, delete the marker and run `sudo bash /root/6529-setup.sh`, the copy the user data saved. Deleting the marker alone does nothing: cloud-init runs the user data only on a server's first start.

Holders don't paste the script itself. They paste the user data from `lib/validator-page/cloudInit.ts`, which downloads the script, checks its SHA-256 and only then runs it. The hash and the script come from the same site. So the check catches a file that was changed or damaged on the way, but it doesn't protect against 6529.io itself being taken over.

**Turning the password gate back on stops `cloud-init-v1.sh` on every new server.** The script itself and `releases.json` stay public, but the gate answers `/validator/download/` with its password page. The script sees a web page where the `.deb` should be and ends with "6529.io asks for a password before it hands out ... Nothing was installed."

A published script never changes, because servers keep checking against the hash holders copied. To change it, add `cloud-init-v2.sh` with its own hash, path and user data, and keep v1. `__tests__/lib/validator-page/cloudInit.test.ts` pins v1's SHA-256. `scripts/file-contract-tests.cjs` runs that test whenever a script in `public/validator/` changes.

### What v1 depends on

v1 can't change, so these must keep working for as long as servers use it. A release that changes one of them breaks v1 on every new server.

- The feed at `/validator/releases.json`: `releases[0]` is the newest release, with `version` and `files[]` of `name` and `sha256` (64 lowercase hex), and `unsafe_versions[]` of `version`.
- The download path `/validator/download/<version>/<file>`, which hands out the newest release's files.
- The package's file name, `6529-validator_<its version>_<arch>.deb`, with `amd64` or `arm64`: `6529-validator_[0-9][0-9A-Za-z.~+-]*_<arch>\.deb`.
- The package creates the account `validator6529` and the data directory `/var/lib/6529-validator`.
- This command line, run as root: `runuser -u validator6529 -- validator init --data-dir /var/lib/6529-validator --mode datacenter --ui-bind 127.0.0.1:6530 --force`. `--force` keeps the keys, signer state, password and added peers.
- The service `6529-validator`, restarted with `systemctl restart 6529-validator`.
- The program at `/usr/bin/validator`, on root's `PATH`: `runuser` keeps root's `PATH`.
- The `.deb`'s dependencies, which `apt-get install` takes from the stock Ubuntu 22.04 and 24.04 archives.
- Redirects that stay HTTPS: the script follows none to `http://`.
- The password gate's page, served as `text/html`. Only the error line depends on it: with another type, the script stops at the hash check instead, with its "doesn't match its SHA-256" line.

### Known limits of v1

- **During the first five minutes after a release.** A server can read a cached feed for up to five minutes (`public, max-age=300`). If it requests the previous release, the download returns HTTP 404 and setup stops. Wait five minutes and run `sudo bash /root/6529-setup.sh` again.
- **IPv6-only servers.** The download route redirects to the releases bucket's address, `<bucket>.s3.<region>.amazonaws.com`, which Amazon S3 serves over IPv4 only. A server with no IPv4 address can't download the release.

## Guide and feedback

Use the start page to compare the equipment and monthly costs for each setup. The guide preserves the original section addresses when the reading language changes, so saved links still work.

Use **Report a problem** to prepare a report. Review it before posting in the public Ministry of Validation wave. Leave out logs, status files, passwords, private keys and one-time links.
