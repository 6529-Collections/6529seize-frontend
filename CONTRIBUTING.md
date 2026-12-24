# Contributing

Thank you for helping improve the 6529seize frontend. This project is a large
production application, so the best contributions are focused, accurate, and
easy for maintainers to review.

Agents and automated coding tools should also follow [AGENTS.md](AGENTS.md).

## Contributing inference

Before you start, check the [help wanted
issues](https://github.com/6529-Collections/6529seize-frontend/labels/help%20wanted). If
you contribute from outside the team, claim an available issue with that label before
preparing a pull request. Start with
[`tests/social/search-waves-readonly.spec.ts`](tests/social/search-waves-readonly.spec.ts).

### Check search across languages and devices

Follow a search from the first keystroke to opening a Wave and returning to the results.
Compare the focus order, visible labels and spoken names. Try a narrow window, larger
text and a language with longer labels. Record the browser, viewport, locale and the
first step where the result differs.

Give each agent a different combination of device and language. Reproduce a reported
difference yourself. A screenshot can show clipping. For a spoken announcement, say
which screen reader you used and what you heard. Send wording corrections to [6529
Translate](https://github.com/6529-Collections/6529-translate). Keep a layout or
interaction fix here.

You can give an AI agent this starting prompt.

> Check whether someone using the keyboard can still find the selected search result
> after changing languages. Identify the relevant source and one counterexample to try.
> Give me a plan, the expected result and what remains unverified. Use only public
> material. Do not post, push or take any live action.

Check each suggestion yourself. Share one reproducible example with the revision you
checked and what you ruled out. Combine duplicate findings before submitting a report.
Use [SECURITY.md](SECURITY.md) for sensitive reports.

## Reporting bugs and ideas

Report bugs, feature ideas and documentation problems as
[issues](https://github.com/6529-Collections/6529seize-frontend/issues/new/choose).
The forms ask for what a maintainer needs to reproduce a bug.

- Search the open and closed issues first. If the bug is already there, add a
  thumbs-up, or a comment with details the issue lacks.
- Report one bug per issue.
- Report only bugs you have seen happen yourself. A report written with an AI
  tool is welcome when you have reproduced the bug and checked every step and
  detail in it. Do not file unverified findings from an AI or automated audit
  of the code, alone or in bulk.
- Do not post seed phrases, private keys, signatures, private messages or
  other people's personal data. Blur what you do not want public in
  screenshots.
- Report security problems privately, as [SECURITY.md](SECURITY.md)
  describes, never in a public issue.
- Not on GitHub? Post in the
  [6529 Tech Feedback wave](https://6529.io/waves/e933d8d6-0c78-4e8f-aa12-f67d8c11b4dc)
  on 6529.io.

Wrong data or errors from api.6529.io belong in
[6529seize-backend](https://github.com/6529-Collections/6529seize-backend/issues/new/choose).
If you do not know which repository a bug belongs in, file it here.
Maintainers move issues between repositories.

## Pull requests from outside the team

For now, maintainers accept pull requests from outside the team only for
issues labelled
[`help wanted`](https://github.com/6529-Collections/6529seize-frontend/labels/help%20wanted).

1. Comment on the issue to claim it before you start, and check that nobody
   else has claimed it.
2. Sign off every commit, as
   [Contributor Certificate of Origin](#contributor-certificate-of-origin)
   describes.
3. Add or update tests that cover the change, and run the checks that
   [Development Workflow](#development-workflow) lists.

## Contributor Certificate of Origin

This repository uses Developer Certificate of Origin signoffs on contributor
commits.

Before committing, confirm that Git is configured with your intended developer
identity:

```bash
git config --get user.name
git config --get user.email
```

Create commits with `git commit -s ...` so Git adds a `Signed-off-by:` trailer
from your configured `user.name` and `user.email`.

Do not add a `Signed-off-by:` trailer for another person.

## Local Setup

Use the repo-local `6529` wrapper for project commands. Do not use plain
`pnpm install`, `pnpm dev`, or `npm run ...`; repository scripts intentionally
require the `6529` command path.

From a fresh clone:

```bash
./bin/6529 bootstrap
```

Open a new shell, or activate the wrapper in the current shell:

```bash
source <(./bin/6529 bootstrap --print-export)
```

Dependencies come from public npm. No package token or private-registry setup is required. Install the exact
lockfile through the existing secure wrapper:

```bash
6529 ci
```

See
[pnpm and Socket Firewall](ops/docs/developer/pnpm-and-socket-firewall.md) for
the package command boundary and dependency security checks.

Create a local `.env` file from [.env.sample](.env.sample), then start the app:

```bash
6529 run dev
```

The default app port is `3001`.

## Development Workflow

- Create a topic branch for each focused change.
- Follow existing patterns before introducing new abstractions.
- Keep changes scoped to the requested behavior.
- Add dependencies only through `6529 add <package>` or
  `6529 add -D <package>`.
- Avoid editing generated files directly unless regenerating them from source.
- Update user-facing documentation under `ops/docs/` when user-visible behavior
  changes.
- For new or touched frontend UI, follow the accessibility and localization
  standards in [ops/standards](ops/standards/README.md). Do not add new
  accessibility or i18n debt when a touched surface can reasonably meet the
  standard.

Useful commands:

```bash
6529 run dev
6529 run build
6529 run test
6529 run test:e2e
6529 run typecheck:tests
6529 run lint:changed
6529 run typecheck:changed
6529 run check:changed
```

`lint:changed` runs the tight ESLint rules through `eslint.config.diff.mjs`,
reporting only lines changed from the branch's merge base with `origin/main`.
Legacy violations on untouched lines do not block a focused contribution.

The one exception is the Rules of Hooks. The main config keeps
`react-hooks/rules-of-hooks` off, so `6529 run lint:hooks` runs it across the
whole repo with the minimal, non-type-aware `eslint.config.hooks.mjs` and the
main config's ignore list. The Debt ratchet workflow runs it on every PR. Inline
`eslint-disable` comments do not apply to it: rename a non-hook helper that
starts with `use`, or restructure the component, instead of suppressing the
finding.

Changed-file lint and format commands use a Node runner to select files and
split large lists into bounded chunks before invoking the installed tools.
Paths with spaces, brackets, and parentheses stay intact, including when pnpm
uses the default Windows shell. An empty change set skips the tool, and any
failing chunk makes the command fail.

E2E selectors have a separate gate: `6529 run lint:e2e-selectors` checks all
JavaScript and TypeScript under `tests/` and `e2e/`, including helpers and TSX.
Start element queries with `getByRole`, `getByLabel`, or another Playwright
`getBy*` query; `getByTestId` is also supported, though it does not establish
accessibility. CSS/XPath narrowing may follow that query in the same chain,
for example `page.getByRole("button", { name: "Save" }).locator("svg")`.
Standalone `html`, `body`, `head`, and `meta[name="..."]` or
`meta[property="..."]` selectors are explicit document-state exceptions.

The gate reads existing violations from the Git merge base with `origin/main`
(CI supplies its exact base SHA). It allows only the same call text and count
in the same file. New or duplicated calls in an old file fail; deleted calls
lose their allowance once merged. Moving a call to another file or changing
its formatting requires migrating that call too. There is no editable legacy
allowlist, and inline ESLint disables cannot bypass this gate. The rule checks
direct `.locator()` calls regardless of receiver name, including template and
dynamic arguments; it does not perform Page type inference or resolve method
aliases. Keep narrowing in a direct accessible chain so the scope is visible
to both readers and the rule. Run `6529 run test:e2e-selectors` when changing
this policy.

Same-repository PRs run both selector commands in the installed quality lane.
Fork PRs retain the existing untrusted-PR policy and skip installed app checks;
run the commands locally and validate the contribution on a maintainer-owned
branch before merging. This gate does not expand dependency execution on forks.

Use focused checks for narrow changes. Use `6529 run build` when changes touch
build-time behavior, generated API models, Next.js configuration, routing, or
deployment-sensitive code.

### Test Type Safety

Production, Jest, and Playwright code use separate TypeScript checks. Run the
complete test-code check with:

```bash
6529 run typecheck:tests
```

The Jest command compares current diagnostics with a per-file debt baseline:

```bash
6529 run typecheck:jest
```

Inspect the current dependency-sensitive diagnostic classification without
changing the baseline:

```bash
6529 run typecheck:jest --inventory
```

The baseline is tied to the pinned TypeScript version, lockfile, and TypeScript
configs. It is an observed compatibility snapshot, not a permanent error-count
claim. When a change removes existing Jest diagnostics or legitimately refreshes
an unchanged toolchain result, lock the result into the same PR:

```bash
6529 run typecheck:jest:update-baseline
```

The update command refuses any per-file increase or a newly affected file.
Fix new diagnostics instead of widening the baseline.

### Time Zones In Tests

Jest is pinned to UTC (`jest.config.js` sets `TZ` before it forks workers), so
a result never depends on the machine that ran it. A pinned zone cannot catch
zone bugs by itself, so test date code in other zones on purpose:

- `runInTimeZone` in `__tests__/utils/timeZoneHarness.ts` runs an exported
  function in a fresh Node process in any IANA zone and returns the results.
  It is the authoritative check, because `Date`, `toLocale*String` and
  `Intl` all follow the real zone. Batch many inputs into one call.
- `withHostTimeZone` in the same file makes `Intl.DateTimeFormat` default to
  a zone inside a callback, for rendering components in-process. It does not
  change `Date` getters or `toLocale*String`.
- `mockDefaultTimeZone` in `__tests__/utils/timeZoneHydration.ts` does the same
  for `Intl.DateTimeFormat` and for `Date#toLocaleDateString`,
  `toLocaleTimeString` and `toLocaleString`, so use it for components that
  format through those. Restore it in a `finally` block.
- `TEST_TIME_ZONES` (UTC, Los Angeles, Auckland) and `EXTREME_TIME_ZONES`
  (UTC-11, UTC+14) are the zones to cover. Assigning `process.env.TZ` inside a
  test does nothing: Jest gives each test a copy of the environment.

Write each date expectation so it holds in every zone. If the code shows a
viewer-local time, run it in each of `TEST_TIME_ZONES` and expect a literal
string per zone, not one string that happens to be right in UTC. If the code
shows a UTC or calendar value, name `timeZone: "UTC"` or use a date-only string
in the test. If the code works in local wall-clock time, build the fixtures
from local parts (`new Date(2035, 4, 1, 9, 15)`), not from a `...Z` instant.

To run a suite or file in another zone, set `JEST_TZ` to an IANA zone name. A
plain `TZ` is ignored on purpose, because shells often set it. In PowerShell:

```powershell
$env:JEST_TZ = "America/Los_Angeles"
node_modules\.bin\jest.cmd <test path> --coverage=false
Remove-Item Env:JEST_TZ
```

In Git Bash, prefix the command instead:
`JEST_TZ=Pacific/Auckland node_modules/.bin/jest.cmd <test path> --coverage=false`.
Do not use `TZ=` there: on Windows, Git Bash drops a `TZ` value that contains a
slash (such as `America/Los_Angeles`) before Node starts.
`runInTimeZone` sets the zone through the process API and works from any shell.

Playwright is not pinned. A spec that depends on the browser zone must set
`test.use({ timezoneId })` itself, as
`tests/critical-shell/public-hydration-readonly.spec.ts` does.

## Generated Files

The OpenAPI source is [openapi.yaml](openapi.yaml). Generated TypeScript models
live in `generated/` and are produced by:

```bash
6529 run generate
```

If generated output changes, include the source change and the regenerated
files in the same pull request so reviewers can verify the relationship.

The API docs site in [standalone/api-docs](standalone/api-docs/README.md) is
built from the same file. After changing `openapi.yaml`, run
`6529 run api-docs:check` and update the guides it reports, following
[the API docs skill](ops/skills/api-docs/SKILL.md), in the same pull request.

## Pull Requests

Before opening a pull request:

- Confirm the branch contains only the intended changes.
- Run the focused checks relevant to your change.
- Include docs updates for user-visible behavior changes.
- Make sure all commits include the DCO signoff.
- Explain the user-visible behavior, test coverage, and any operational impact.

For documentation-only changes, a concise summary plus the relevant Markdown
validation or changed-file checks is usually enough.

## Documentation Style

User-facing documentation should describe current product behavior, not commit
history. Prefer concrete route, action, state, and recovery details over broad
claims.

Start at [ops/docs/README.md](ops/docs/README.md) to find the canonical area for the
behavior you are changing.
