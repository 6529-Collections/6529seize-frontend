# Playwright Test Conventions

This directory contains browser tests for 6529.io.

## Route classification inventory

`tests/routes.manifest.json` records the intended testing treatment of every
App Router page pattern. The required Debt Ratchet check consumes it and fails
on missing or stale routes, unclassified entries, and malformed decisions.
This is a static inventory, **not measured E2E coverage**: it does not navigate
to pages, prove fixture availability, or add routes to the browser packs below.
Do not report its classified-route count as tested routes.

When adding, moving, or removing a page, run `6529 run routes-manifest:update`,
review the diff, classify each `UNCLASSIFIED` entry, then run
`6529 run routes-manifest:check`. The update preserves existing decisions and
removes entries whose pages were deleted. `6529 exec node
scripts/routes-manifest.cjs --json` prints the discovered patterns.

- `crawlable`: a public static URL suitable for unauthenticated read-only
  testing. This includes public redirects. It does not mean a crawler exists.
- `fixture`: a parameterized public route, with a concrete root-relative path
  in `fixture.staging` and `fixture.production`. For each unavailable or
  unqualified environment, supply a non-empty `fixtureOmissions` reason instead
  of a URL. A missing URL is never silently treated as coverage. Values are
  paths without query strings, fragments, credentials, or unresolved brackets.
- `auth`: a session or privileged role is needed for the meaningful surface;
  unauthenticated guard tests may still cover it.
- `exempt`: intentionally excluded from route sampling, with `exemptReason`.

Classify each page from its own access requirements. For example,
`/artwork-documentation/example/an-alteration` renders checked-in public sample
content and is `crawlable`, while the neighboring record editors use the
documentation authentication gate. A `noindex` metadata setting is not an
authentication requirement.

Optional `family` and `projects` fields group intended sampling decisions;
they do not schedule tests. Omitted projects impose no project restriction.
The initial fixtures reuse existing browser examples, checked-in report slugs,
and Museum route contracts. Some dynamic catalog and legacy-alias routes still
need qualified fixtures; their per-environment omissions make this remaining
work explicit.
Recheck fixture availability when a browser consumer is introduced or changed.

The scanner covers `page.ts`, `page.tsx`, `page.js`, and `page.jsx` under `app/`,
removes `(group)` segments, and excludes `_private` subtrees. `%5F` escapes
produce public underscore segments. Route handlers, metadata, query-string
variants, standalone apps, and generated dynamic instances are outside this
page-pattern inventory. The repository uses the standard page extensions;
update the scanner alongside any custom `pageExtensions` configuration.
Parallel slots, intercepting routes, symlinks, and duplicate page patterns fail
closed until the inventory can represent them explicitly.

Keep exhaustive inventory checks at this static layer. Add representative
browser tests for distinct rendering or navigation risks according to
[AGENTS.md](../AGENTS.md#test-layer-selection), and register real browser packs
in `tests/packs.manifest.cjs`.

The session recovery sandbox also checks the Join 6529 / Validator slot using
synthetic stored sessions on desktop and mobile. It holds identity restoration
to verify hidden actions and stable neighboring rows, then checks newcomers,
profileless wallets, members, failed identity lookup/retry, steady hover backgrounds,
keyboard focus, direct navigation, and active state.
App PR CI selects this registered pack through the critical-shell lane for
membership-navigation source changes.

The deployed read-only search pack also checks that newcomer Pages searches
exclude Validator after results settle and still navigate through Join 6529.
Member search results are covered by the focused search unit tests, alongside
the member navigation scenarios in the session recovery sandbox.

Homepage layout and homepage-based search checks use a synthetic mint newer
than the server-rendered live selection, with its roots and artwork fulfilled
locally. This lets the existing client fixture settle without stale mint data
leaving live interactive artwork in the page. Transition scenarios set their
clock after this fixture mint's scheduled grace period. Sidebar storage init
scripts run only in the top frame so sandboxed artwork frames retain their
storage isolation.

Installing the synthetic homepage artwork also isolates direct child-frame
documents inside the homepage's `data-home-drop` slot. Server-rendered live
interactive art can start before browser API mocks settle, starving fixture
hydration and fake-clock/layout operations. The helper fulfills only those
artwork document GETs with inert HTML; it leaves the main document, other
iframes, images, APIs and mutation guard unchanged. Initial-HTML and dedicated
artwork/media checks that do not install this fixture retain real media
behavior. Do not use this isolation in tests of the interactive artwork itself.

The delayed Coming Up response scenarios wait for the held endpoint to start
before advancing the browser clock. The leaderboard case also establishes its
initial loading UI first, then verifies that it survives the full simulated
delay. Hydration startup is not part of that delay. The original one-request,
loading, recovery and overflow assertions remain in place.

The card-sizing scenario likewise waits for the existing page-scroll movement
assertion after scrolling, instead of sampling the position only once. It still
requires the same upward grid movement and checks the original responsive card
geometry.

The Coming Up visitor-timezone scenario also supplies a completed mint and
waits for the controlled artwork, signed-out sections and fonts before resizing
or scrolling. Its fixed clock and Shanghai midnight assertions remain separate
from live mint selection; seeing the decision label alone is not page readiness.
All consumers of this layout-readiness helper use the existing data-response
budget, so fixture hydration is not constrained by the default five-second
assertion deadline. The overall test timeout and configured retries are
unchanged.
The initial Coming Up card/credit assertions use that data-response budget too;
cached-return, delayed-response recovery and interaction assertions retain
their existing deadlines.

Mint metadata layout checks read the date, price, values, statistics and links
in one browser task. Async trading content and viewport changes can move the
whole block between separate bounding-box requests; mixing those coordinates
is not evidence of overlap. The checks still require the original desktop and
phone ordering at all five widths. A synthetic regression schedules a layout
shift between browser tasks and separately proves real link overlap remains
detectable. Initial client detail data uses the existing response budget;
geometry assertions keep their five-second convergence budget.

The sidebar update layout scenario waits for its controlled version response
after each full document navigation, before checking Update and the unchanged
row/account geometry. An SSR sidebar alone does not mean the new version
provider has hydrated. Messages keyboard coverage likewise establishes the
initial selected tab and lazy panel, then sends real keyboard input to the
verified focus target while continuing to assert both focus and selection.

The profile pages sandbox also checks Collected personal actions against its
isolated API. Anonymous and visitor profiles omit the entire action row. Owners
retain action alignment, browser/native Back, filter and focus restoration;
iOS owners retain the existing purchasing restriction. These owner-only cases
replace the old anonymous action-navigation assumptions in the public read-only
profile and native-shell packs.

The same profile pack includes the Proxy list's mocked relationship groups,
action rows grouped by pair, statuses, compact filters and responsive credit
and end-time editors. It checks focus inside the acceptance dialog and after
dismissal on desktop, mobile web and native browser simulations.
The Assign Proxy flow uses a clock before the identity freeze and a
mock save response to check the desktop form, mobile sheet and dismissal gestures
without creating or changing real proxies. Proxy component changes
select this pack through the effective PR CI planner.

## Pack registry

The native competition pack's wave-loading sandbox covers touch row pin/unpin
with real browser input, release reversal, native scrolling, reduced motion,
visible 44px row pin controls and their state in All/Joined/Pinned, native
header/list alignment, and ordinary tap navigation. Reorder tests hold the row
before dragging vertically, check for interruptions from pin controls, and
verify the saved order across reload on mobile web and in simulated iOS and
Android shells. The pack also covers desktop drag and keyboard reordering.
Gesture, row action, pin status, and touch sensor changes select this pack
through the effective CI planner.

The reaction sandbox covers live count and profile-list updates, desktop tooltip
and dialog overflow, recoverable detail-read failures, and mobile long press.
It uses synthetic local data and checks that hidden lists do not refetch.
App PR CI selects it when reaction components, hooks, API helpers, or its browser
contract change.

The native competition sandbox pack also checks Configuration access identity
editing at phone, tablet, and desktop widths, including simulated iOS. It verifies
the pinned Save action, scoped identity rows, Included/Excluded, CSV removal,
privacy, and unsaved Back navigation.
Desktop resize coverage opens Configuration before narrowing the viewport,
checks both sides of the 768 px breakpoint, and retains the access editor's
selected identity tab and CSV draft while switching to the full-width phone view.

The native competition sandbox pack exercises Additional Action through the real
Main Stage submission modal on desktop and phone. It checks the optional plan,
length limit, checkbox draft preservation, review/preview and back navigation,
keyboard exit, browser runtime errors, and horizontal overflow. Saved-artwork
coverage checks the public plan, sidebar clearance, and restoration into the real
resubmission modal. The isolated API fixture prevents real submissions; persistence
payloads and resubmission metadata are also covered by focused unit tests. No
application preview route is needed.

`tests/packs.manifest.cjs` is the source of truth for Playwright package
scripts, execution order, deployed-environment pack selection, aliases, safety
classification, and per-pack timeouts. Run `seize run e2e-manifest:sync` after
editing it. `seize run e2e-manifest:check` fails when `package.json` or the
generated table below drifts from the registry.

Use `seize run e2e:packs -- --env <environment> --trigger <trigger>` to resolve
and run a non-empty pack set sequentially. Deployed-environment entries are
validated as explicitly read-only and must use the exact approved base URL.
Their artifacts can be preserved per pack with `--artifact-root <path>`.

The restricted-submission fixture in that pack covers public chat, on-demand
access details, copied competition rules links, and draft preservation through
Settings. Keyboard coverage checks Enter/Space, Tab/Shift+Tab, Escape, and focus
after routing. Available chat stays free of access panels. A wave without a
default competition keeps its existing no-submission-action behavior. Only
notification read acknowledgements are allowed for this fixture; posting fails
closed.

The same fixture covers an ended submission period with submission permission
false: the lock explains closure and its date, shows a compact public group,
and keeps keyboard navigation to the selected competition's rules usable.
The fixture also checks closed-submission and open-voting schedule sections,
inline status/detail alignment, and viewport containment on desktop and mobile.
Closing-date expectations are literal in UTC, Los Angeles, Auckland, and
Honolulu. Each timezone also checks that a manual closure date takes precedence
over a distinct future scheduled deadline.
The leaderboard card fixture also checks the gap between author and post text
at phone, medium, and both sides of the desktop action-button breakpoint.
The open-card deadline case advances the browser clock without navigation and
checks that the restriction and supporting copy switch to the ended state.

PR selection for `test:e2e:native-competition-sandbox` is owned by
`scripts/app-pr-ci-effective-plan.cjs`. Its desktop and mobile scenarios cover
native competitions plus shared submission dialogs, leaderboard controls and
drop navigation. Changes under `components/waves/leaderboard/` or its
`__tests__/components/waves/leaderboard/` tests therefore select this pack, as
do the desktop `components/waves/drops/WaveDropActionsOpen.tsx` and mobile
`components/waves/drops/WaveDropMobileMenuOpen.tsx` actions and their focused
tests. The pack also owns the wave header Join call to action
(`components/waves/header/WaveJoinCta.tsx`) and the sidebar row pin tooltip
layering (`components/brain/left-sidebar/waves/BrainLeftSidebarWavePin.tsx`),
so changes to either select it.
The pack also checks aligned About metric labels and values, the underlined
Score action, and its expanded touch area on mobile web, iOS, and Android.
Changes to `WaveHeaderTrustStats.tsx` select this pack through the same planner.
Keep those ownership rules covered in
`__tests__/scripts/app-pr-ci-effective-plan.test.ts`; merely registering a
pack here does not make a product-only PR select it.

Submission artwork loading, GIF original fallback and HD controls run on both
web viewports in `test:e2e:submission-artwork-sandbox`, in a separate PR CI job
with its own server/build output. Shared image and artwork-renderer changes select
this pack in addition to existing competition coverage. The artwork scenarios do
not extend the competition job's test list or timeout budget.

### Chat render budget

`tests/social/chat-render-budget-sandbox.spec.ts` runs in the native
competition pack. It measures the chat hot path per received message:
components re-rendered and mounted, React commits, API requests,
receive-to-row time, long tasks during a 50-message burst and own
send-to-render time. Each test attaches `chat-perf-<scenario>.json` and logs
one `chat-perf` line. `tests/support/chatPerf.ts` installs the probe (a React
DevTools commit hook, socket receive marks, row and submit marks, a long-task
observer) as an init script; nothing ships to users.
`tests/support/chatPerfFixture.ts` supplies 30 followed waves and an open
wave with 40 messages, then sends full `DROP_UPDATE` frames to the sockets
the backend would use.

PR CI asserts the render and request budgets (`BUDGETS` in the spec) on the
development sandbox and reports long tasks and latency only. Lower a budget in
the same PR that lowers the measured number. The scripted planner selects the
pack for chat hot-path files (`scripts/app-pr-ci-effective-plan.cjs`).

PR before/after numbers come from a production build. Start the loopback API
alone, build with the fixture origins and dev auth off, serve the build, then
run the spec against it. The spec signs in through the stored-account path,
which works in both builds:

    $env:PORT = "3297"
    $env:PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT = "4297"
    $env:PLAYWRIGHT_COMPOSER_SANDBOX_API_ONLY = "1"
    $env:USE_DEV_AUTH = "false"
    seize exec node tests/support/composerSandboxServer.cjs

    $env:API_ENDPOINT = "http://127.0.0.1:4297"
    $env:ALLOWLIST_API_ENDPOINT = "http://127.0.0.1:4297"
    $env:WS_ENDPOINT = "ws://127.0.0.1:4297"
    $env:BASE_ENDPOINT = "http://localhost:3297"
    $env:USE_DEV_AUTH = "false"
    $env:ASSETS_FROM_S3 = "false"
    seize run build:ci
    seize exec next start --port 3297 --hostname localhost

    $env:PLAYWRIGHT_SKIP_WEB_SERVER = "1"
    $env:PLAYWRIGHT_CHAT_PERF_PRODUCTION_SANDBOX = "1"
    $env:PLAYWRIGHT_CHAT_PERF_REPORT_ONLY = "1"
    seize run test:e2e:native-competition-sandbox --grep "Chat render budget"

As with the artwork documentation pack, the production-sandbox flag bypasses
CSP in this spec's browser contexts only, so the production bundle can reach
the plain-HTTP fixture API. It does not validate CSP. Component names are
minified in production builds; arm the probe with `names: true` on a
development server to see which components render.

<!-- BEGIN GENERATED: e2e-pack-table -->

Generated from `tests/packs.manifest.cjs` by
`seize run e2e-manifest:sync`. Edit the manifest, not this table.

| Pack                                                | Alias                         | Safety   | Environment | Triggers                  | Timeout | Description                                                                                           |
| --------------------------------------------------- | ----------------------------- | -------- | ----------- | ------------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `test:e2e:bookmarks-sandbox`                        | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Private bookmark menus, account isolation, and saved-page flow.                                       |
| `test:e2e:staging:bookmarks`                        | bookmarks                     | readonly | staging     | post-deploy, manual       | 15m     | Private bookmarks route authentication guard.                                                         |
| `test:e2e:production:bookmarks`                     | bookmarks                     | readonly | production  | post-deploy, manual       | 15m     | Private bookmarks route authentication guard.                                                         |
| `test:e2e`                                          | —                             | local    | local       | manual                    | 60m     | Full local suite on the desktop web shell.                                                            |
| `test:e2e:all-projects`                             | —                             | local    | local       | manual                    | 90m     | Full local suite across every configured project.                                                     |
| `test:e2e:ui`                                       | —                             | local    | local       | manual                    | 90m     | Playwright UI mode for local debugging.                                                               |
| `test:e2e:smoke`                                    | —                             | local    | local       | pr-ci, manual             | 15m     | Fast @smoke subset of home, about, and The Memes.                                                     |
| `test:e2e:critical-shell`                           | —                             | local    | local       | pr-ci, manual             | 15m     | Boot and guarded route-shell resilience pack.                                                         |
| `test:e2e:wave-feature-usage-sandbox`               | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Wave feature visibility and production SDK privacy with synthetic loopback data.                      |
| `test:e2e:social-readonly`                          | —                             | readonly | local       | pr-ci, manual             | 15m     | Waves and profile read-only journeys.                                                                 |
| `test:e2e:input-detection-readonly`                 | —                             | readonly | local       | pr-ci, manual             | 15m     | Windows touch-input detection read-only contract.                                                     |
| `test:e2e:media-readonly`                           | —                             | readonly | local       | pr-ci, manual             | 15m     | Media and mint detail read-only coverage.                                                             |
| `test:e2e:delegation-readonly`                      | —                             | readonly | local       | pr-ci, manual             | 15m     | Delegation surfaces read-only coverage.                                                               |
| `test:e2e:network-open-data-readonly`               | —                             | readonly | local       | pr-ci, manual             | 15m     | Network and open-data read-only coverage.                                                             |
| `test:e2e:collections-readonly`                     | —                             | readonly | local       | pr-ci, manual             | 15m     | NextGen and collection read-only coverage.                                                            |
| `test:e2e:public-groups-tools-readonly`             | —                             | readonly | local       | pr-ci, manual             | 15m     | Public tools and removed Groups route read-only coverage.                                             |
| `test:e2e:admin-guards-readonly`                    | —                             | readonly | local       | pr-ci, manual             | 15m     | Admin destructive-action fail-closed guards.                                                          |
| `test:e2e:public-content-readonly`                  | —                             | readonly | local       | pr-ci, manual             | 15m     | Public content pages read-only coverage.                                                              |
| `test:e2e:authenticated-shells-readonly`            | —                             | readonly | local       | pr-ci, manual             | 15m     | Authenticated route shells with read-only dev auth.                                                   |
| `test:e2e:notifications-mutation-guard`             | —                             | readonly | local       | pr-ci, manual             | 15m     | Negative contract: notifications must not mutate.                                                     |
| `test:e2e:profile-deep-links-readonly`              | —                             | readonly | local       | pr-ci, manual             | 15m     | Profile deep-link redirect coverage.                                                                  |
| `test:e2e:search-waves-readonly`                    | —                             | readonly | local       | pr-ci, manual             | 15m     | Global and wave-local search coverage.                                                                |
| `test:e2e:museum-data-architecture`                 | —                             | readonly | local       | pr-ci, manual             | 30m     | Network Museum data-architecture essays.                                                              |
| `test:e2e:museum-institutional-practice`            | —                             | readonly | local       | manual                    | 30m     | Network Museum institutional-practice essays and profiles.                                            |
| `test:e2e:museum-network-ia`                        | —                             | readonly | local       | manual                    | 15m     | Network Museum catalogue gate: section navigation, two-click reach, work page, and templates.         |
| `test:e2e:museum-about`                             | —                             | readonly | local       | pr-ci, manual             | 15m     | Network Museum About page readability, policy links, and browser diagnostics.                         |
| `test:e2e:museum-rights`                            | —                             | readonly | local       | pr-ci, manual             | 15m     | Network Museum rights essays and a work's licence.                                                    |
| `test:e2e:provenance-governance`                    | —                             | readonly | local       | manual                    | 15m     | Unlinked provenance governance page: mainnet Safe reads and SafeTx building without a wallet.         |
| `test:e2e:museum-onchain-preview`                   | —                             | readonly | local       | manual                    | 20m     | On-chain Museum: home registry count, in-browser Verify, and a work's Record proof.                   |
| `test:e2e:museum-inside-system`                     | —                             | readonly | local       | pr-ci, manual             | 30m     | Network Museum series pages reached from the retired Inside the System explorers.                     |
| `test:e2e:artwork-documentation-sandbox`            | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Artwork documentation saving and upload recovery through the real editor with isolated HTTP fixtures. |
| `test:e2e:pdf-attachments-sandbox`                  | —                             | sandbox  | local       | pr-ci, manual             | 15m     | PDF attachment scrolling, recovery and touch layout in WebKit.                                        |
| `test:e2e:composer-sandbox`                         | —                             | sandbox  | local       | manual                    | 15m     | Waves composer sandbox against the local mock API.                                                    |
| `test:e2e:reaction-sandbox`                         | —                             | sandbox  | local       | manual                    | 15m     | Drop reaction sandbox against the local mock API.                                                     |
| `test:e2e:edit-drop-sandbox`                        | —                             | sandbox  | local       | manual                    | 15m     | Drop edit sandbox against the local mock API.                                                         |
| `test:e2e:native-competition-sandbox`               | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Native competition context, parallel budgets and navigation against the local mock API.               |
| `test:e2e:chain-in-block-sandbox`                   | —                             | sandbox  | local       | manual                    | 15m     | The 6529 Network: a wave entry held until final, a vote told back in a block, and proxy TDH reads.    |
| `test:e2e:profile-block-sandbox`                    | —                             | sandbox  | local       | manual                    | 15m     | An open profile updates for the recipient and a visitor when a block lands or changes.                |
| `test:e2e:transactions-sandbox`                     | —                             | sandbox  | local       | manual                    | 15m     | Send, Claim, Ask, transaction forms, signing reviews and records on the mock chain gateway.           |
| `test:e2e:submission-artwork-sandbox`               | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Submission artwork loading, GIF animation and HD controls in an isolated media sandbox.               |
| `test:e2e:image-viewer-layout-sandbox`              | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Image viewer background geometry, focus restoration and gallery navigation in Chromium and WebKit.    |
| `test:e2e:signature-sandbox`                        | —                             | sandbox  | local       | manual                    | 15m     | Signed participation sandbox that fails closed unsigned.                                              |
| `test:e2e:session-recovery-sandbox`                 | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Expired session cold-start and foreground recovery against the local mock API.                        |
| `test:e2e:auth-sandbox`                             | —                             | sandbox  | local       | manual                    | 15m     | Aggregate authenticated sandbox pack.                                                                 |
| `test:e2e:wave-link-preview-sandbox`                | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Embedded wave previews and profile-wave badge sheets and hover cards.                                 |
| `test:e2e:notifications-inbox-sandbox`              | —                             | sandbox  | local       | manual                    | 15m     | Desktop notification preview, explicit read actions, and mobile navigation.                           |
| `test:e2e:profile-following-sandbox`                | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Profile editing, Following, artist artwork alerts and REP editing dialogs, permissions and recovery.  |
| `test:e2e:subscription-status-sandbox`              | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Subscription status explanations, funding controls, recovery and native purchasing gates.             |
| `test:e2e:profile-nic-sandbox`                      | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Profile NIC activity filtering and cursor navigation across desktop, tablet and mobile.               |
| `test:e2e:wave-creation-sandbox`                    | —                             | sandbox  | local       | pr-ci, manual             | 15m     | Wave creation, permissions, and draft recovery on desktop and mobile.                                 |
| `test:e2e:e2ee-sandbox`                             | —                             | sandbox  | local       | manual                    | 30m     | Encrypted DMs and groups across several local browsers against the fake delivery service.             |
| `test:e2e:e2ee-picker-sandbox`                      | —                             | sandbox  | local       | manual                    | 15m     | Encrypted chat recipient selection and the iPhone sign-out dialog.                                    |
| `test:e2e:metamask-bridge`                          | —                             | sandbox  | local       | manual                    | 15m     | Isolated WebKit MetaMask bridge attribution and application-error boundaries.                         |
| `test:e2e:smoke:surface-matrix`                     | —                             | local    | local       | pr-ci, manual             | 15m     | @smoke subset on desktop and mobile web shells.                                                       |
| `test:e2e:surface-matrix`                           | —                             | local    | local       | pr-ci, manual             | 15m     | Core surfaces on desktop and mobile web shells.                                                       |
| `test:e2e:browser-diversity`                        | —                             | local    | local       | pr-ci, manual             | 15m     | Engine-diversity pass on Firefox and WebKit.                                                          |
| `test:e2e:native-sim`                               | —                             | local    | local       | pr-ci, manual             | 15m     | Capacitor and Electron browser-simulation surface pass.                                               |
| `test:e2e:native-shell-readonly`                    | —                             | readonly | local       | pr-ci, manual             | 15m     | Native-shell browser-simulation read-only contracts.                                                  |
| `test:e2e:wcag-i18n`                                | —                             | local    | local       | pr-ci, manual             | 15m     | WCAG and i18n public-route evidence pack.                                                             |
| `test:e2e:wcag-i18n:surface-matrix`                 | —                             | local    | local       | pr-ci, manual             | 15m     | WCAG and i18n evidence on desktop and mobile web.                                                     |
| `test:e2e:staging:smoke`                            | smoke                         | readonly | staging     | manual                    | 15m     | Staging @smoke subset on both web shells.                                                             |
| `test:e2e:staging`                                  | core                          | readonly | staging     | post-deploy, manual       | 15m     | Staging core surfaces on both web shells.                                                             |
| `test:e2e:staging:social-readonly`                  | social-readonly               | readonly | staging     | post-deploy, manual       | 15m     | Staging waves and profile read-only pack.                                                             |
| `test:e2e:staging:input-detection-readonly`         | input-detection-readonly      | readonly | staging     | post-deploy, manual       | 15m     | Staging Windows touch-input detection contract.                                                       |
| `test:e2e:staging:public-groups-tools-readonly`     | public-groups-tools-readonly  | readonly | staging     | post-deploy, manual       | 15m     | Staging public tools and removed Groups route read-only pack.                                         |
| `test:e2e:staging:delegation-readonly`              | delegation-readonly           | readonly | staging     | post-deploy, manual       | 15m     | Staging delegation read-only pack.                                                                    |
| `test:e2e:staging:collections-readonly`             | collections-readonly          | readonly | staging     | post-deploy, manual       | 15m     | Staging collection read-only pack.                                                                    |
| `test:e2e:staging:admin-guards-readonly`            | admin-guards-readonly         | readonly | staging     | post-deploy, manual       | 15m     | Staging admin fail-closed guard pack.                                                                 |
| `test:e2e:staging:public-content-readonly`          | public-content-readonly       | readonly | staging     | post-deploy, manual       | 15m     | Staging public-content read-only pack.                                                                |
| `test:e2e:staging:api-docs-readonly`                | api-docs-readonly             | readonly | staging     | post-deploy, manual       | 15m     | Staging API docs at /tools/api.                                                                       |
| `test:e2e:staging:profile-deep-links-readonly`      | profile-deep-links-readonly   | readonly | staging     | post-deploy, manual       | 15m     | Staging profile deep-link pack.                                                                       |
| `test:e2e:staging:chain-id-redirects-readonly`      | chain-id-redirects-readonly   | readonly | staging     | post-deploy, manual       | 15m     | Staging chain-id URL redirects for waves and profiles.                                                |
| `test:e2e:staging:search-waves-readonly`            | search-waves-readonly         | readonly | staging     | post-deploy, manual       | 15m     | Staging search pack.                                                                                  |
| `test:e2e:staging:media-readonly`                   | media-readonly                | readonly | staging     | post-deploy, manual       | 15m     | Staging media and mint detail read-only pack.                                                         |
| `test:e2e:staging:network-open-data-readonly`       | network-open-data-readonly    | readonly | staging     | post-deploy, manual       | 15m     | Staging network and open-data read-only pack.                                                         |
| `test:e2e:staging:museum-data-architecture`         | museum-data-architecture      | readonly | staging     | post-deploy, manual       | 30m     | Staging Network Museum data-architecture essays.                                                      |
| `test:e2e:staging:museum-institutional-practice`    | museum-institutional-practice | readonly | staging     | post-deploy, manual       | 15m     | Staging Network Museum institutional-practice deployed route smoke.                                   |
| `test:e2e:staging:museum-network-ia`                | museum-network-ia             | readonly | staging     | post-deploy, manual       | 15m     | Staging Network Museum catalogue gate: section navigation, two-click reach, work page, and templates. |
| `test:e2e:staging:museum-about`                     | museum-about                  | readonly | staging     | post-deploy, manual       | 15m     | Staging Network Museum About page smoke.                                                              |
| `test:e2e:staging:museum-inside-system`             | museum-inside-system          | readonly | staging     | post-deploy, manual       | 30m     | Staging Network Museum series pages reached from the retired Inside the System explorers.             |
| `test:e2e:staging:museum-rights`                    | museum-rights                 | readonly | staging     | post-deploy, manual       | 15m     | Staging Network Museum rights essays and a work's licence.                                            |
| `test:e2e:staging:e2ee`                             | e2ee-staging                  | stateful | staging     | manual                    | 75m     | Encrypted DMs, device revocation and live wave unread badges for throwaway users (writes QA data).    |
| `test:e2e:production:home-readonly`                 | home-readonly                 | readonly | production  | post-deploy, manual       | 15m     | Production home-page read-only canary.                                                                |
| `test:e2e:production:social-readonly`               | social-readonly               | readonly | production  | cron, manual, post-deploy | 15m     | Production waves and profile read-only canary.                                                        |
| `test:e2e:production:chain-id-redirects-readonly`   | chain-id-redirects-readonly   | readonly | production  | post-deploy, manual       | 15m     | Production chain-id URL redirects for waves and profiles.                                             |
| `test:e2e:production:media-readonly`                | media-readonly                | readonly | production  | cron, manual, post-deploy | 15m     | Production media and mint detail read-only canary.                                                    |
| `test:e2e:production:delegation-readonly`           | delegation-readonly           | readonly | production  | cron, manual, post-deploy | 15m     | Production delegation read-only canary.                                                               |
| `test:e2e:production:network-open-data-readonly`    | network-open-data-readonly    | readonly | production  | cron, manual, post-deploy | 15m     | Production network and open-data read-only canary.                                                    |
| `test:e2e:production:collections-readonly`          | collections-readonly          | readonly | production  | cron, manual, post-deploy | 15m     | Production collection read-only canary.                                                               |
| `test:e2e:production:public-groups-tools-readonly`  | public-groups-tools-readonly  | readonly | production  | cron, manual, post-deploy | 15m     | Production public tools and removed Groups route read-only canary.                                    |
| `test:e2e:production:admin-guards-readonly`         | admin-guards-readonly         | readonly | production  | cron, manual, post-deploy | 15m     | Production admin fail-closed guard canary.                                                            |
| `test:e2e:production:public-content-readonly`       | public-content-readonly       | readonly | production  | cron, manual, post-deploy | 15m     | Production public-content read-only canary.                                                           |
| `test:e2e:production:profile-deep-links-readonly`   | profile-deep-links-readonly   | readonly | production  | cron, manual, post-deploy | 15m     | Production profile deep-link canary.                                                                  |
| `test:e2e:production:search-waves-readonly`         | search-waves-readonly         | readonly | production  | cron, manual, post-deploy | 15m     | Production search canary.                                                                             |
| `test:e2e:production:museum-data-architecture`      | museum-data-architecture      | readonly | production  | post-deploy, manual       | 30m     | Production Network Museum data-architecture essays.                                                   |
| `test:e2e:production:museum-institutional-practice` | museum-institutional-practice | readonly | production  | cron, post-deploy, manual | 30m     | Production Network Museum institutional-practice deployed route smoke.                                |
| `test:e2e:production:museum-network-ia`             | museum-network-ia             | readonly | production  | cron, post-deploy, manual | 15m     | Production Network Museum catalogue gate: navigation, two-click reach, work page, and templates.      |
| `test:e2e:production:museum-about`                  | museum-about                  | readonly | production  | post-deploy, manual       | 15m     | Production Network Museum About page smoke.                                                           |
| `test:e2e:production:museum-inside-system`          | museum-inside-system          | readonly | production  | post-deploy, manual       | 30m     | Production Network Museum series pages reached from the retired Inside the System explorers.          |
| `test:e2e:production:museum-rights`                 | museum-rights                 | readonly | production  | post-deploy, manual       | 15m     | Production Network Museum rights essays and a work's licence.                                         |
| `test:e2e:production:readonly`                      | readonly                      | readonly | production  | manual                    | 60m     | Combined production-safe release validation.                                                          |

<!-- END GENERATED: e2e-pack-table -->

Test size tags:

- `@small`: single-process unit or helper tests. These normally live under
  `__tests__/`.
- `@medium`: local browser tests against localhost or local services.
- `@large`: deployed-environment tests against staging, production, or a real
  external service.

The same Playwright spec can be `@medium` locally and `@large` when
`PLAYWRIGHT_BASE_URL` targets staging or production. Use
`resolvePlaywrightTestSize(baseURL)` when a helper needs to record the current
size at runtime.

Choosing the test layer:

- The native competition sandbox includes a simulated iPhone voting check that
  samples the sheet during keyboard movement, keeps the background stable, and
  preserves the vote and reply draft. It checks alignment with the app's shared
  keyboard curve; it does not measure a physical iPhone's keyboard or frame rate.

- Use Playwright for browser-specific behavior such as rendering, hydration,
  navigation, responsive layout, accessibility, and runtime integrations.
- Do not add repeated browser assertions across content-equivalent static
  routes to ordinary PR checks. Cover one representative route per distinct
  template and required viewport, then test the complete route/content
  inventory with fast static or Jest contracts.
- Add per-route E2E coverage only when a route has materially different browser
  behavior or risk. Museum packs run only for the Museum pages a change can
  affect (see Museum selection below).

Remote read-only defaults:

- `PLAYWRIGHT_ENV=staging|production` may be used to declare the target.
- `PLAYWRIGHT_READONLY=1` is the default for staging and production.
- Non-GET/HEAD/OPTIONS requests fail unless explicitly allowlisted by the
  read-only mutation guard.
- Known third-party SDK page-load POSTs, such as analytics and wallet SDK
  telemetry, are aborted without failing the read-only run. This keeps remote
  smoke tests private while still failing unknown external POSTs and all
  registered first-party mutations.
- WalletConnect RPC POSTs are body-classified: known read-only JSON-RPC methods
  may continue, while unsafe, unknown, or unparseable calls fail the run.

- For staging, the shared `context` fixture installs the read-only mutation
  guard before the `page` fixture unlocks the access gate. The current access
  gate uses safe GET requests plus a browser cookie.
- Traces are disabled for staging and production by default because they can
  retain credentials or private page state.

Opt-in stateful staging packs:

- Safety `stateful` is the only exception to the read-only default. The
  manifest validator allows it only for staging, with
  `PLAYWRIGHT_READONLY=0`, the manual trigger alone, one worker and traces off,
  so post-deploy (`all`), cron and PR lanes never select it. The runner never
  parallelizes it.
- `test:e2e:staging:e2ee` (alias `e2ee-staging`) proves encrypted DMs (D109)
  between real users on staging. Each run generates throwaway wallets with
  `ethers`; `tests/support/scriptedWallet.ts` injects them as an EIP-1193
  wallet (announced through EIP-6963 and as `window.ethereum`) that answers in
  the test process, so the private keys never enter the page, logs or
  artifacts. Each user signs in through the real wallet modal, gets a
  test-only `e2eeqa_*` profile, and enables encryption. A returning user's
  sign-in grants both permissions (NC8). A new user who already has a
  Signed Posts grant signs one EIP-712 `MlsDeviceGrant` from the enrollment
  card and keeps their existing Signed Posts grant. The spec covers a DM in
  both directions, file-picked and dropped images through the blob store,
  image popup dismissal, downloads and focus return, a group with a
  third user and a revoked second device that can no longer read new messages.
  It also checks sender profile links and levels, plus DM header profile
  links. Its Markdown comparison posts identical formatting, lists, code, tables
  in ordinary and encrypted chats, captures both at desktop and phone widths,
  and checks private footnote navigation and that private Markdown URLs cause
  no automatic requests.
  Ordinary chat uses a separate throwaway session so public traffic stays out
  of the encrypted users' lifetime privacy evidence.
  The same check covers formatted encrypted notification previews in the
  desktop overview and on the notifications page, including fenced code and
  bounded previews at desktop and phone widths.
  Its privacy checks ensure no request URL, body or sent WebSocket
  frame contains any plaintext (raw, hex
  or base64 at any alignment), that the MLS WebAssembly module loads under the
  served CSP (`'wasm-unsafe-eval'` without `'unsafe-eval'`) and that the
  engine logs no errors. A route guard drops writes aimed at production 6529
  hosts and fails the run if any occur.
- The spec skips unless `PLAYWRIGHT_E2EE_STAGING=1` targets
  `https://staging.6529.io`, and skips with a message when the deployed build
  does not serve `/messages/encrypted` (built without
  `NEXT_PUBLIC_E2EE_DM_ENABLED`). Dispatch it with the Staging E2E workflow's
  `pack=e2ee-staging` input; the workflow runs it in its own step with the
  repository staging access secret.

Readiness checks must follow the behavior under test. A visible `main` can
precede hydration, wallet restoration, and API-backed content. Give the
specific rendered data or resolved wallet state the bounded data-readiness
budget. Wait for an API response only when that response is itself part of
the contract; rendered rows may also come from cached data. Use the existing
hydration-ready marker when checking the transition from server HTML to
interactive chrome.

Homepage fixture artwork isolation uses `support/homeArtworkIsolation.ts`
through `installLoadingTestArtwork`, including homepage-based header-search
journeys. This replaces the superseded staging-only artwork fixture rather
than installing two overlapping route handlers. Its direct-child current-drop
document boundary and untouched requests are described with the homepage pack
below; dedicated media coverage remains real.

Use `seedSidebarCollapsedState` from `support/sidebarHydration.ts` for sidebar
session fixtures. Playwright init scripts also run in child frames; the helper
seeds only the top frame so opaque-origin artwork does not throw a storage
`SecurityError`. Do not suppress application page errors to work around this.

Use `expectUrlState` from `support/urlState.ts` for route/query predicates;
Playwright's predicate-based `toHaveURL` also waits for the page load event,
which pending media can delay even after the correct URL is committed. Keep
destination content, focus, scroll restoration, and media assertions separate.
The distribution return coverage also expands its panel after focus returns to
exercise late layout changes. It retains the original URL, focus, and viewport
assertions; the test never scrolls the returned row into view itself.

App PR CI:

- `.github/workflows/app-pr-ci.yml` computes a risk-aware CI plan before
  installing dependencies.
- Pull-request CI is read-only and secret-free. It must not receive staging
  credentials, deployment credentials, external-model API keys, or durable
  artifact-store write credentials.
- PR CI uses changed-file lint, typechecking, related Jest contracts, and a
  production build when the risk plan requires it. Repository-wide Knip runs
  in the installed quality lane for every pull request; test-helper
  typechecking and release-workflow contract suites run only when their owning
  paths change.
- After that production build, `6529 run perf:budget` sums the gzip and
  brotli bytes of first-load JavaScript for the root layout and a few key
  routes, and fails when one grows past `scripts/perf-budget.json` plus a small
  tolerance. Each file is compressed on its own and the sizes are added, so the
  numbers are a stable gate for comparing builds, not the bytes a visitor
  receives. The check evaluates the build's client reference manifests, so run
  it only on builds of this repository. When a change shrinks the numbers, run
  `6529 run perf:budget:update` after a local `6529 run base-build` and commit
  the lower budget. Raise a budget only in a reviewed change that explains the
  new bytes.
- Selected quality/contracts, production-build, smoke-Playwright, and
  critical-shell-Playwright lanes run in parallel. The lightweight final
  `Installed app checks` job preserves the required branch-protection gate and
  succeeds only when every selected lane succeeds.
- PR CI retains the risk-selected small smoke and critical route-shell
  Playwright packs. A separate Museum lane joins the matrix when a change can
  affect a Museum page or the Museum lane itself; Museum unit tests and
  workflows without Museum lanes do not start it.
- The smoke job runs `test:e2e:smoke` in four sequential shards
  (`--shard=N/4`). Each shard starts a fresh dev server and writes its results
  to `test-results/playwright/smoke-N` and `playwright-report/smoke-N`.
  The step runs all four shards and fails if any shard fails.
- The PR critical-shell lane runs `test:e2e:critical-shell` twice with
  complementary `--grep` / `--grep-invert` title filters, so each half gets a
  fresh `next dev` server and every test still runs once. One Turbopack dev
  session that compiles every critical-shell route outgrows the 16 GB runner's
  memory. Those steps also set `NEXT_DEV_TURBOPACK_FS_CACHE=0`, which
  `next.config.ts` maps to `experimental.turbopackFileSystemCacheForDev:
false` because CI dev servers always start cold.
- When the critical-shell check is selected, it runs as five parallel jobs.
  One job runs both route-shell halves and `test:e2e:session-recovery-sandbox`.
  After the mobile Network Back check, that job also runs four desktop
  Chromium cases for changes to the direct message picker, its route, the
  four RTL catalogs or the related browser fixtures and workflow. This step
  only runs when the planner already selected critical shell. It starts a
  separate loopback server and writes reports under the `dm-recipients`
  subdirectory of each browser artifact root.
  The other four each run three consecutive shards of
  `test:e2e:profile-following-sandbox` (`--shard=N/12`) on fresh servers.
  Jobs run shards 1–3, 4–6, 7–9 and 10–12 respectively. Each job runs all
  three shards and returns the first failure. Results and HTML reports go to
  `test-results/playwright/profile-following/N` and
  `playwright-report/profile-following/N`. Playwright divides tests by count.
  The jobs currently cover desktop web, mobile web, simulated iOS and simulated
  Android in that order. A job can span projects if the counts change.
- Four parallel jobs run `test:e2e:native-competition-sandbox`. Each runs two
  consecutive shards of the main group (`--shard=N/8`) on separate fixture
  servers. The pairs are 1–2, 3–4, 5–6 and 7–8. Each job runs both shards
  and returns the first failure. Two sets of cases run separately from the main
  group on fresh servers, even if a main shard fails.
  - Jobs 1 and 2 split Android Back, chat render budget and mobile gestures
    into two shards (`--shard=N/2`).
  - Job 4 runs the shared-post history case on desktop and mobile.
- Each native competition job's artifact keeps results and first-retry traces
  under `test-results/playwright/` and HTML reports under `playwright-report/`.
  Look in `native-competition/N` for each main shard, `native-interactions`
  for the interaction specs and `native-shared-post` for shared-post history.
- Browser matrix jobs do not cancel their siblings on failure, preserving each
  job's results. All selected jobs must still pass `Installed app checks`.
- Museum selection: `scripts/museum-release-selection.cjs` maps each changed
  file to Museum page surfaces through the surface registry and import graph
  (copy keys and `public/museum` assets map through the sources that name
  them), then selects the packs whose specs visit those surfaces. Network IA is
  the PR lane's always-on gate and a separate deployed pack. Lane wiring and
  dependency changes run only the gate. Publication, shared-shell, and
  selection-machinery changes, or any file it cannot map, run every pack.
- Museum publication correctness remains exhaustive in fast Jest contracts.
  Explicit manual Museum pack selection remains available.
- Uploaded PR CI artifacts are short-term debugging evidence. Deployment
  workflows retain their version, health, and validation artifacts in GitHub
  Actions; use approved artifact storage for longer retention, not Git LFS.
- Deployment workflows verify GET `/api/version` against the deployed commit
  and upload their health/E2E evidence. A version check does not replace the
  required Playwright validation.

WCAG and i18n route evidence:

- `test:e2e:wcag-i18n` runs the first dedicated WCAG/i18n browser evidence
  pack under `tests/wcag-i18n`.
- Axe checks use `@axe-core/playwright` with WCAG A/AA tags through 2.2 and
  scope to `main` by default.
- Axe allowlist entries must name an exact route, rule, selector, owner, reason,
  and future expiry. Expired or broad entries fail before the scan runs.
- Locale stress tests should wait for route-specific hydrated content before
  checking axe, keyboard focus, overflow, or locale-preserving links.

Surface matrix:

- `web-desktop-chromium` is the baseline desktop web project.
- `web-mobile-chromium` is the baseline mobile web project.
- `test:e2e` keeps the historical default behavior and runs the full test set
  on `web-desktop-chromium` only.
- `test:e2e:all-projects` intentionally fans out across every configured
  project and should be reserved for train/nightly or targeted compatibility
  runs.
- `test:e2e:smoke:surface-matrix` runs the deployed smoke pack on both
  baseline web projects.
- `test:e2e:surface-matrix` runs the core public route/navigation pack on both
  baseline web projects.
- `test:e2e:social-readonly` runs the public Waves/Profile read-only pack on
  both baseline web projects.
  Its Main Stage app journey validates live vote Activity against a successful
  API response: populated responses must render matching drop controls, and an
  empty response must render the explicit empty state. It does not require live
  votes or enough rows to overflow. Settings and Activity scrolling are covered
  by `test:e2e:native-competition-sandbox` with long fixture terms and 30 vote
  rows for both legacy and native competitions, including the iOS app simulation
  on the mobile project.
- `test:e2e:media-readonly` runs the public media, mint, and detail read-only
  pack on both baseline web projects. Exact ReMemes detail assertions are limited
  to the production pack until local and staging have a stable matching fixture.
- `test:e2e:delegation-readonly` runs the public delegation documentation,
  wallet-checker, disconnected write-route guard, and collection-scope pack on
  both baseline web projects.
- `test:e2e:network-open-data-readonly` runs the public Network, Health, Open
  Data, API docs, restricted-route, and fail-closed route-handler pack on both
  baseline web projects.
- `test:e2e:collections-readonly` runs the public NextGen, The Memes, Meme
  Lab, 6529 Gradient, and ReMemes browse/read-only pack on both baseline web
  projects.
- `test:e2e:public-groups-tools-readonly` verifies the removed Network Groups
  route plus Subscriptions Report and Meme Calendar on both baseline web projects.
- `test:e2e:admin-guards-readonly` runs unauthenticated fail-closed coverage for
  the NextGen manager boundary and Drop Forge gated route boundaries on both
  baseline web projects, with the
  mutation guard enabled even locally.
- `test:e2e:public-content-readonly` runs the public legacy content pack on
  both baseline web projects, with the mutation guard enabled even locally.
- `test:e2e:authenticated-shells-readonly` runs authenticated, read-only
  route-shell coverage for direct messages and own-profile subscriptions/proxy
  tabs on both baseline web projects. It skips unless `PLAYWRIGHT_READONLY=1`,
  `USE_DEV_AUTH=true`, `DEV_MODE_WALLET_ADDRESS`, `DEV_MODE_AUTH_JWT`, and
  `PLAYWRIGHT_DEV_AUTH_PROFILE_HANDLE` are provided by the caller.
- `test:e2e:notifications-mutation-guard` is a local/dev-auth-only negative
  contract for `/notifications`. It verifies that the current authenticated
  mount-time `POST /api/notifications/read` side effect is blocked by the
  read-only mutation guard. It is not a staging or production smoke pack and
  should not be converted into one until notifications have a sandbox-safe or
  product-safe read-only test path.
- `test:e2e:profile-deep-links-readonly` runs public profile legacy deep-link
  redirect coverage on both baseline web projects, with the mutation guard
  enabled even locally.
- `test:e2e:search-waves-readonly` runs global header search keyboard and
  navigation coverage plus wave-local message search coverage on both baseline
  web projects, with the mutation guard enabled even locally.
- `test:e2e:native-shell-readonly` runs simulation-only Capacitor and Electron
  shell contracts with the read-only mutation guard enabled. It covers
  Capacitor runtime signals, iOS Open Data subscription hiding and US-visible
  subscription behavior, Android
  subscription visibility, the Capacitor app-wallet simulated empty state,
  Capacitor `/messages` native app chrome, Electron app-wallet unsupported
  copy, and Electron share-modal desktop handoff suppression.
- `test:native-evidence` runs the native surface evidence classifier. The
  command must pass before native-adjacent PRs claim simulation-contract
  coverage. `test:native-evidence:package-prereqs` is a stricter prerequisites
  gate for checked-in Capacitor/Electron package structure and compatible host
  tooling, but it still does not run package builds or runtime smoke tests.
- `test:e2e:composer-sandbox` runs a local-only authenticated Waves composer
  sandbox on both baseline web projects. It starts a mock API runtime,
  renders a real wave detail route, verifies attachment queue/remove behavior
  and deterministic link previews, stable reading position when expanding
  the latest or an older long drop, and collapse anchoring for older posts.
  This covers delayed link previews. It preserves lists, clickable links, and paragraphs
  in both disclosure states and checks nested quote keyboard and touch behavior, plus
  exact synthetic chat-drop and poll submits. The poll flow
  covers its responsive layout, options, type, closing
  time, audience, and anonymity controls. The mock API allows only those
  queryless `/api/drops` shapes, with signer
  limited to the configured sandbox wallet or the empty unsigned direct-contract
  form; upload and attachment endpoints still fail closed. It must run against a
  loopback base URL, but it is not a full network-isolation harness and is not a
  staging or production smoke pack.
- `test:e2e:reaction-sandbox` runs a local-only authenticated Waves reaction
  sandbox on desktop Chromium. It adds and removes the deterministic quick
  reaction on the synthetic sandbox drop, then verifies that only the exact
  queryless `POST` and `DELETE` reaction mutations for that drop were allowed.
  The standalone script keeps both `PLAYWRIGHT_AUTH_SANDBOX=1` and
  `PLAYWRIGHT_COMPOSER_SANDBOX=1` enabled so its mutation auditor matches the
  aggregate authenticated sandbox pack. All other drop, drop-media, and
  attachment writes remain unsafe.
- `test:e2e:signature-sandbox` runs a local-only authenticated Waves signed
  participation sandbox on desktop Chromium. It starts the same mock API
  runtime, renders a deterministic non-chat Rank wave with required terms and
  `participation.signature_required`, opens the real Submit drop modal, accepts
  the real terms dialog, and fails closed if an unsigned `/api/drops` POST is
  attempted without a wallet signature. It is intentionally not a signing
  backdoor and must never run against staging or production.
- `test:e2e:auth-sandbox` runs the local authenticated sandbox on desktop
  Chromium. It includes the composer checks plus positive `/notifications`
  `/messages/create`, `/waves/create` Chat-wave, quick reaction add/remove, and
  signed terms fail-closed flows with deterministic mock API data. It allows
  only explicit local sandbox mutations such as notification mark-read,
  synthetic direct-message creation, synthetic create-wave group/wave creation,
  exact synthetic chat-drop submit, and exact synthetic drop reaction
  add/remove with sandbox IDs, queryless paths, and request bodies. The
  chat-drop signer is bounded to the configured sandbox wallet or the empty
  unsigned direct-contract form, and the signed-drop path must not submit an
  unsigned `/api/drops` POST. Unknown mock API writes fail the sandbox request
  audit, and unexpected same-origin Next.js API writes or unknown unsafe
  external browser writes are blocked by a browser route guard. Known wallet and
  analytics SDK background writes are still blocked in-browser, but they do not
  fail the test. This pack must never run against staging or production.
  The full pack remains manual. For the critical-shell subset, run
  `6529 run test:e2e:auth-sandbox --grep='RTL recipient picker in (ar|he-IL|fa-IR|ur-PK) selects and removes' --retries=0`.
  These cases select and remove a Latin handle by keyboard in Arabic, Hebrew,
  Persian and Urdu. They check focus, text direction and the absence of a
  conversation creation request. Run the subset manually for changes that
  do not select critical shell, including edits to the spec alone.
- `test:e2e:e2ee-picker-sandbox` runs the real encrypted-compose recipient
  picker in desktop Chromium and iPhone WebKit. It checks completed taps,
  selection and eligibility, search reset, Enter/Space activation, Escape and
  outside dismissal. On iPhone WebKit it also verifies that logout replaces the
  sidebar with the encrypted-messages dialog and that cancel and confirm are
  reachable by touch. This is browser simulation; physical iPhone verification
  remains separate. Like the other local E2EE pack, it is manually owned and
  uses only the loopback delivery service.
- `test:e2e:e2ee-sandbox` runs end-to-end encrypted DMs and groups (D109)
  in several browser contexts at once, each a different local user (alice,
  bob, carol, dave) or another device of the same user, against one Next dev
  server whose public runtime turns `NEXT_PUBLIC_E2EE_DM_ENABLED` and
  `NEXT_PUBLIC_FEATURE_SIGNED_MESSAGES` on, so device setup offers the
  combined grant ("Sign to enable both"). The
  composer sandbox mock API mounts the in-memory fake delivery service
  (`tests/support/e2ee/fakeDeliveryService.cjs`) at `/api/e2ee/*`, acting as
  the profile whose wallet is the synthetic dev JWT's `sub`, and exposes
  loopback-only `/__e2ee-sandbox/*` controls for DM policy, blocks, faults,
  epoch fingerprint tampering, state reads and a plaintext scan of everything
  the service received. It also serves the web sign-in with device grants
  (`tests/support/e2ee/sandboxSignIn.cjs`: `/api/auth/session-nonce`,
  `/api/auth/session-login`, `/api/device-grants`), so the real combined
  sign-in, its challenge check and the sign-in grant registration run end to
  end. Each context sets its dev wallet and JWT through the localhost-only
  dev-auth test override (`services/auth/devAuthTestOverride.ts`) and answers
  the one wallet signature with a throwaway viem key through the test signer
  seams (`components/auth/signedMessagesTestSigner.ts` for the combined
  sign-in, `components/e2ee/e2eeTestSigner.ts` for a separate encryption
  grant); all are inert unless `USE_DEV_AUTH=true`, the build is
  development-like and the page is on `localhost` or `127.0.0.1`. The sandbox has no WebSocket, so
  engines poll (5 s with a chat open, 30 s otherwise) and specs use generous
  `expect` timeouts. The DM spec also runs on mobile Chromium; the others are
  desktop only. It must never run against staging or production.
- `test:e2e:staging:smoke` runs the smoke surface matrix against staging.
- `test:e2e:staging` runs the broader surface matrix against the same
  environment.
- `test:e2e:staging:social-readonly` runs the Waves/Profile read-only pack
  against staging with the remote mutation guard and staging access unlock.
- `test:e2e:staging:media-readonly` runs the media/mint/detail read-only pack
  against staging with the remote mutation guard and staging access unlock.
  Production-only ReMemes fixture assertions are skipped on staging.
- `test:e2e:production:social-readonly` runs the same pack against production
  desktop web only as a public, read-only smoke.
- `test:e2e:production:media-readonly` runs the media/mint/detail pack against
  production desktop web only as a public, read-only smoke.
- `test:e2e:staging:delegation-readonly` runs the delegation read-only pack
  against staging with the remote mutation guard and staging access unlock.
- `test:e2e:production:delegation-readonly` runs the delegation read-only pack
  against production desktop web only as a public, read-only smoke.
- `test:e2e:staging:network-open-data-readonly` runs the Network/Open Data
  read-only pack against staging with the remote mutation guard and staging
  access unlock.
- `test:e2e:production:network-open-data-readonly` runs the Network/Open Data
  read-only pack against production desktop web only as a public, read-only
  smoke.
- `test:e2e:staging:collections-readonly` runs the collections read-only pack
  against staging with the remote mutation guard and staging access unlock.
- `test:e2e:production:collections-readonly` runs the collections read-only
  pack against production desktop web only as a public, read-only smoke.
- `test:e2e:staging:public-groups-tools-readonly` verifies the removed Network
  Groups route plus Subscriptions Report and Meme Calendar against staging with
  the remote mutation guard and staging access unlock.
- `test:e2e:production:public-groups-tools-readonly` runs the same removed-route,
  tools, and calendar pack against production desktop web only as a public,
  read-only smoke.
- `test:e2e:staging:admin-guards-readonly` runs the admin/destructive guard
  pack against staging with the remote mutation guard and staging access
  unlock.
- `test:e2e:production:admin-guards-readonly` runs the admin/destructive guard
  pack against production desktop web only as a public, read-only smoke. Mobile
  web coverage for this pack remains in the local and staging commands, where
  route timing and access-gate retries are less expensive to diagnose.
- `test:e2e:staging:public-content-readonly` runs the public content pack
  against staging with the remote mutation guard and staging access unlock.
- `test:e2e:production:public-content-readonly` runs the public content pack
  against production desktop web only as a public, read-only smoke.
- `test:e2e:staging:profile-deep-links-readonly` runs the profile deep-link
  redirect pack against staging with the remote mutation guard and staging
  access unlock.
- `test:e2e:production:profile-deep-links-readonly` runs the profile deep-link
  redirect pack against production desktop web only as a public, read-only
  smoke.
- `test:e2e:staging:search-waves-readonly` runs the search and wave-detail
  read-only pack against staging with the remote mutation guard and staging
  access unlock.
- `test:e2e:production:search-waves-readonly` runs the search and wave-detail
  read-only pack against production desktop web only as a public, read-only
  smoke.
- `test:e2e:production:readonly` runs the full production-safe read-only pack
  family in one Playwright invocation so release validation fails fast and
  returns one aggregate status. Retain redacted evidence with desktop Chromium
  surface metadata. Use the targeted staging or local readonly scripts when
  a release needs paired mobile-web evidence for one of the aggregate packs.
- `web-desktop-firefox` and `web-desktop-webkit` are browser-diversity
  projects for train, nightly, or targeted compatibility checks.
- `capacitor-ios-sim`, `capacitor-android-sim`, and `electron-shell-sim` are
  browser simulations only. They may catch responsive/runtime branching issues,
  but they are not evidence that the real native or desktop shells were tested.
- The iOS Capacitor simulation seeds the app's current versioned EULA consent
  cookie so route-level smoke tests exercise the page shell instead of the
  legal modal. Boolean or stale-version values intentionally do not bypass the
  native gate.
- Capacitor simulations expose both `CapacitorCustomPlatform` and a minimal
  `globalThis.Capacitor` shim so Playwright can catch hook-based and direct
  runtime-detection drift. This still does not prove native plugin behavior.
- The native evidence classifier records that distinction in executable form:
  current simulator projects are evidence tier `browser-simulation`, while
  package-prerequisite readiness requires Capacitor/Electron package files to be
  committed plus compatible host tooling such as Android build tools, macOS/Xcode
  for iOS, or an Electron main process and package command.

Large-pack ownership:

- `test:e2e:input-detection-readonly` keeps the Windows touch/mouse latch
  assertions on a single hydrated message selected by serial number. Its
  self-contained browser harness also covers row replacement during scrolling,
  delayed replacement insertion, messages arriving during a touch gesture,
  and avoiding author links when tapping the row wrapper. Trusted taps must
  stay on the wave route; a row without safe padding fails explicitly. A tap is
  bound to the hit-tested node, so a later replacement cannot reuse its offset.
  The harness needs no application server; run it with
  `PLAYWRIGHT_SKIP_WEB_SERVER=1 6529 exec playwright test tests/input/win8-touch-latch-readonly.spec.ts --project=web-desktop-chromium --grep 'Touch target harness'`.
- `test:e2e`, `test:e2e:smoke`, and targeted single-route specs are ordinary
  PR-owner checks.
- `test:e2e:surface-matrix` is owned by the PR owner for user-facing route,
  navigation, shell, WCAG, i18n, deployment, or routing changes. Keep it
  read-only and stable enough for staging and production validation.
- `test:e2e:social-readonly` is owned by PR or train owners changing Waves,
  public profile routing, profile tabs, social feed shells, route canonicalizing,
  or read-only mutation guard behavior.
- `test:e2e:media-readonly` is owned by PR or train owners changing The Memes
  detail pages, mint routing, Meme Lab detail pages, ReMemes detail pages,
  media controls, detail tabs, collection image rendering, or read-only mutation
  guard behavior on public media surfaces. ReMemes regressions need production
  pack evidence until the same fixture is stable in local and staging.
- `test:e2e:delegation-readonly` is owned by PR or train owners changing
  delegation routes, wallet-checker read behavior, delegation documentation,
  disconnected wallet gates, or delegation collection management shells.
- `test:e2e:network-open-data-readonly` is owned by PR or train owners changing
  Network, Health metrics, Open Data downloads, public API docs, restricted
  access shells, or the covered fail-closed route handlers.
- `test:e2e:collections-readonly` is owned by PR or train owners changing
  NextGen public collection/token routes, The Memes, Meme Lab, 6529 Gradient,
  ReMemes, collection sorting/filter shells, or collection browse cards.
- `test:e2e:public-groups-tools-readonly` is owned by PR or train owners
  changing the removed Network Groups path, profile Groups redirects, Subscriptions Report, Meme
  Calendar, subscription download affordances, calendar locale/timezone controls,
  or read-only mutation guard behavior.
- `test:e2e:admin-guards-readonly` is owned by PR or train owners changing
  NextGen admin/manager gates, Drop Forge access or claim routes, public Groups
  owner controls, vote-all affordances, wallet/session gating, route protection,
  or read-only mutation guard behavior. It is an unauthenticated fail-closed
  pack: it verifies disconnected users see permission boundaries and do not see
  admin, claim, owner, delete, edit, or bulk-voting controls.
- `test:e2e:public-content-readonly` is owned by PR or train owners changing
  education, museum, OM, news, capital, blog, author, legacy content rendering,
  image/link rendering, route canonicalizing, or read-only mutation guard
  behavior.
- `test:e2e:museum-institutional-practice` covers the Network Museum
  institutional-practice essays ("A field of practice", its adjacent-practice
  study, and the museum profiles) and the redirects from their retired research
  addresses. Selection runs it when a change affects the pages its spec visits
  (essays, artists, acquisitions, or works); manual operators may select the
  pack directly.
- The Network Museum at `/museum/network` is computed from the 6529 Provenance
  registry on Sepolia. Its packs read the live registry unless the server runs
  with `MUSEUM_ONCHAIN_FIXTURE_ROOT` and `PLAYWRIGHT_READONLY=1`. They pin
  subjects from the catalog's first release and assert presence and
  structure, not counts, so later releases do not break them. The retired
  GitHub-backed addresses are checked as 308 redirects to their new homes.
  `test:e2e:museum-onchain-preview` stays manual: its in-browser Verify reads
  the chain from the browser.
- `test:e2e:authenticated-shells-readonly` is owned by PR or train owners
  changing auth restoration, wallet/profile gating, direct messages,
  subscriptions, profile proxy, profile tab visibility, or the read-only
  mutation guard. The pack is explicitly read-only: it may render
  create/assign/top-up affordances but must not click submit, post, assign,
  sign, upload, or otherwise mutate backend state. Authenticated notifications
  are excluded from this read-only pack because the current route marks
  notifications read on mount with `POST /api/notifications/read`; keep that
  behavior covered by a separate mutation-safety follow-up instead of allowing
  it through the read-only guard.
- `test:e2e:notifications-mutation-guard` is owned by PR or train owners
  changing `/notifications`, notification read state, auth restoration, or the
  read-only mutation guard. It is a negative guard contract: it proves the
  mutation is detected and blocked before backend state changes. Full
  remote notification UI coverage requires a disposable sandbox account/backend
  or a user-equivalent product behavior that does not mark notifications read.
- `test:e2e:auth-sandbox` is owned by PR or train owners changing local
  dev-auth behavior, notifications UI/filtering, direct-message creation,
  create-wave wizard behavior, composer shell behavior, wave reaction
  add/remove behavior, or the sandbox mutation auditor. It is the positive
  stateful counterpart to the remote read-only packs and must stay loopback
  only; the mock API and spawned Next dev server are intentionally bound to
  loopback hosts.
- `test:e2e:profile-deep-links-readonly` is owned by PR or train owners
  changing public profile routing, query-preserving profile links, legacy
  waves/groups/followers redirects, profile tab canonicalization, query
  preservation, or read-only mutation guard behavior.
- `test:e2e:search-waves-readonly` is owned by PR or train owners changing
  header search, site search result catalog entries, wave-local message search,
  public wave detail routing, search modal keyboard/focus behavior, or
  read-only mutation guard behavior on search and wave surfaces.
- `test:e2e:native-shell-readonly` is owned by PR or train owners changing
  Capacitor runtime detection, Electron detection, app-wallet support fallback,
  native subscription visibility, native messages shell routing, header
  share/deep-link handoff behavior, mobile-shell viewport setup, or read-only
  mutation guard behavior on
  native-adjacent shells. Treat failures as shell-branching signals, not as
  proof about real secure storage, real mobile plugins, or packaged Electron.
  The Capacitor browser simulation uses Capacitor's web plugin fallback for app
  wallets, so it covers the empty supported wallet shell and not real native
  secure storage.
- `test:native-evidence` is owned by PR or train owners changing native
  simulation config, Capacitor/Electron dependencies, native runtime detection,
  or any PR description that discusses native package evidence. A passing run
  proves the classifier and simulator contracts are present. It does not prove
  real packages. A passing `test:native-evidence:package-prereqs` run proves only
  checked-in package prerequisites; real packaged native/Electron claims still
  require separate package-build and runtime-smoke evidence.
- `test:e2e:composer-sandbox` is owned by PR or train owners changing Waves
  composer input, attachment preview/removal, link preview rendering, dev-auth
  composer eligibility, long-drop timeline rendering, or local sandbox/mock API
  coverage. The pack may use
  local synthetic auth and a mock API, and it may submit only the synthetic
  chat-drop shape modeled by the mock API with the bounded sandbox signer. It
  must never submit drops or upload files to staging or production. Treat it as
  coverage for composer/drop/upload API safety, not as a guarantee that every
  external read-only media or metadata endpoint is isolated.
- `test:e2e:reaction-sandbox` is owned by PR or train owners changing
  `useDropReaction`, quick reactions, reaction chip removal, reaction
  optimistic updates, wave drop action visibility, or local sandbox/mock API
  coverage for drop reaction writes. The pack may use local synthetic auth and
  a mock API, but it must never allow broad `/api/drops/**` writes beyond the
  exact sandbox reaction endpoint and body.
- `test:e2e:e2ee-sandbox` is owned by PR or train owners changing encrypted
  messages (`lib/e2ee`, `components/e2ee`, `hooks/e2ee`,
  `app/messages/encrypted`, the MLS WebAssembly module), device signing
  (`lib/device-signing`, `components/device-signing`,
  `hooks/device-signing`), the sign-in grant path, the dev-auth test
  override, the composer sandbox mock API or the fake delivery service.
- `test:e2e:production:readonly` is owned by the release captain or validation
  agent after a production deploy. It is a production-safe aggregate of the
  individual public read-only packs on desktop Chromium. Do
  not make it a staging requirement unless a real staging aggregate command and
  evidence path exist; use targeted staging/local commands for mobile-web
  follow-up evidence.
- `test:e2e:browser-diversity` is a train/nightly compatibility pack. A PR
  owner should run it when changing browser-sensitive rendering, media,
  focus/keyboard behavior, or CSS layout primitives.
- `test:e2e:native-sim` is the broader native-adjacent smoke pack across an
  explicit allowlist of simulated Capacitor and Electron specs. A PR owner
  should run it when changing native runtime detection, deep links,
  wallet/native shell branching, Electron share handoff behavior, Open Data
  native visibility, app-wallet fallback behavior, or viewport assumptions. Add
  new specs to the allowlist intentionally after verifying skip behavior across
  all three simulation projects.
- `test:e2e:staging:e2ee` is owned by the encrypted messages owner and the
  release coordinator, who dispatch it after a staging deploy that changes
  encrypted messages, the wallet sign-in flow, the CSP or the delivery
  service. It writes throwaway QA data to staging and must never be pointed at
  production.
- Large-pack failures belong to the PR or train owner until they are diagnosed
  as unrelated infrastructure. Do not quarantine, skip, or downgrade a failing
  large pack without recording the reason in the PR or release report.

Real-device evidence (AWS Device Farm):

- `.github/workflows/device-farm-qa.yml` runs the Appium smoke suites in
  `tests/device-farm/` on physical devices in AWS Device Farm. These `.cjs`
  specs use the built-in Node.js test runner. The npm package sits outside
  the pnpm workspace and Playwright's `testMatch` pattern.
- These packs provide the `real-device` evidence tier that the Playwright
  Capacitor/Electron simulations explicitly do not: real Android Chrome and
  iOS Safari rendering of the deployed frontend, plus the real Capacitor shell
  APK (launch, WebView boot of `6529.io`, `mobile6529://` deep links, built-in
  fuzz crash detection).
- Mobile-web smoke, native Android smoke, and native Android fuzz are
  scheduled/dispatch packs, not PR CI packs, and stay read-only against live
  environments.
- Regime documentation, provisioning, cost model, and triage:
  `ops/docs/developer/device-farm-qa.md`.
