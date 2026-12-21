# Device Farm Appium suites

The [Device Farm workflow](../../.github/workflows/device-farm-qa.yml) runs
Appium smoke tests on real Android and iOS devices. The [Device Farm guide](../../ops/docs/developer/device-farm-qa.md)
covers setup, costs and how to investigate failures.

Device Farm accepts an npm tarball with bundled dependencies for its
`APPIUM_NODE` and `APPIUM_WEB_NODE` tests. This directory has its own npm
package and lockfile outside the pnpm workspace. The root
`guard:no-package-lock` check applies only at the repository root.

## Layout

```
lib/device-suite.cjs           serial tests, retries and session cleanup
lib/driver.cjs                 builds session capabilities from the
                               DEVICEFARM_* env vars on the test host
specs/web.smoke.spec.cjs       mobile web smoke (Android Chrome / iOS Safari)
specs/native-android.smoke.spec.cjs
                               native shell smoke (launch, WebView boot,
                               mobile6529:// deep link)
specs/legacy-browser-notice.probe.spec.cjs
                               one-off data probe (not in the workflow): the
                               iOS < 16.4 "update iOS" notice gate, using
                               fixtures/legacy-browser-gate.json
specs/e2ee-capabilities.probe.spec.cjs
                               one-off data probe (not in the workflow):
                               WebAssembly under the production CSP, OpenMLS
                               module, IndexedDB, Web Locks, Ed25519
testspecs/*.yml                Device Farm test spec files (run on the Device
                               Farm test host, not in GitHub Actions)
```

Node’s test runner runs each `.cjs` suite in order. Playwright collects only
`tests/**/*.spec.ts`, and Knip ignores `tests/**`.

A smoke test gets one retry. Each attempt has 15 minutes. If a case times
out, the runner asks Appium to close the session before the next attempt.
If Appium cannot confirm it closed, the runner logs a warning. In both
cases, the next attempt uses a fresh session. An ordinary failure keeps
the same session. The runner takes a failure screenshot only on the last
failed attempt. If the screenshot times out, the next case also gets a fresh
session. Neither probe retries.

The package check imports the specs and lists the cases without starting
Appium. When you add a case, update the count in the workflow and the test
that checks the case names.

## Read-only tests

Both suites run against production by default. Tests may navigate and read
the DOM. They must never sign in, post content or change user data. Playwright's
`readonlyMutationGuard` packs follow the same rule.

## Packaging

The Android and iOS specs select Node 22 and Appium 3 from the
[versions available on Device Farm](https://docs.aws.amazon.com/devicefarm/latest/developerguide/custom-test-environments-hosts-software.html).
[WebdriverIO 10.2.0](https://registry.npmjs.org/webdriverio/10.2.0)
requires at least Node 22.23.4 on the 22.x release line.

The iOS pool includes an iOS 16.4 device, which needs the Sequoia host.
When its managed Node 22 is older than 22.23.4, the Safari job uses the
[Node 22.24.0 Apple Silicon binary](https://nodejs.org/en/blog/release/v22.24.0)
from its test package. The workflow checks the archive against the release
SHA-256 before adding it to the iOS zip. The test host checks it again before
extracting only the Node binary into a temporary directory. Only the Safari
upload includes this archive. Android uses the managed runtime.

For a manual iOS upload, run the workflow's "Add the verified Node runtime
for older iOS hosts" step in the local `dist/` directory after packaging.
On macOS, replace `sha256sum --check -` with `shasum -a 256 -c -` in the
checksum command. Add the archive to the zip only if verification succeeds.
Leave the archive as `.tar.gz` so `npm install *.tgz` selects only the test
package. To update the runtime, change the release and digest together in
the workflow and `testspecs/web-ios.yml`.

npm skips overrides when it resolves bundled dependencies. Enable bundling
after the locked install so Device Farm gets the same versions in the tarball.
The workflow loads WebdriverIO, tests a Cheerio selector and checks all
four spec files and their case counts before it uploads the zip. For a manual
build, use a fresh directory for each archive so a previous tarball cannot
enter the bundle. When the subshell exits, it
restores the local manifest, then removes the temporary archives and directory.
If it cannot restore the manifest, it keeps the backup in the temporary directory.

```bash
(
  set -e
  cd tests/device-farm
  npm ci
  stage=$(mktemp -d)
  cp -p package.json "$stage/package.json"
  trap '
    mv "$stage/package.json" package.json || exit 1
    rm -f "$stage"/*.tgz "$stage/devicefarm-tests.zip"
    rmdir "$stage"
  ' EXIT
  npm pkg set bundleDependencies=true --json
  npm pack --pack-destination "$stage"
  mkdir -p dist
  zip -j "$stage/devicefarm-tests.zip" "$stage"/*.tgz
  mv "$stage/devicefarm-tests.zip" dist/devicefarm-tests.zip
)
```

The workflow uploads the zip as the Device Farm test package. The test host
runs `npm install *.tgz && cd node_modules/6529-device-farm-tests`, then
`npm run test:web` or `npm run test:native`.

## Local development

Run `node --check specs/web.smoke.spec.cjs` to check syntax without a device.

To run the web suite locally, start Appium with a device or emulator.
Set `DEVICEFARM_DEVICE_PLATFORM_NAME`, `DEVICEFARM_DEVICE_UDID` and `TARGET_URL`,
then run `npm run test:web`.

To start a run on Device Farm, use
`gh workflow run device-farm-qa.yml -f packs=web`.
