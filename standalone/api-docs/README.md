# 6529 API docs (static export)

A self-hosted documentation site for the public 6529 API, built with
[Fumadocs](https://www.fumadocs.dev/) on Next.js (`output: "export"`). The
build is a folder of static files: pages, styles, scripts, fonts and a
browser-side search index. Deploy builds copy it into the app's `public/`,
and the app serves it at `/tools/api` on 6529.io and staging.6529.io (see
[How the app serves it](#how-the-app-serves-it)).

## Commands

Run from the frontend repository root:

| Command                     | What it does                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `6529 run api-docs:check`   | Checks the guides and reference against `openapi.yaml` and lists what a contract change touches. Needs no install. Add `-- --since <git-ref>` to compare with another revision. |
| `6529 run api-docs:build`   | Runs the check, installs this folder's dependencies (frozen), then builds the site into `standalone/api-docs/out/`.                                                             |
| `6529 run api-docs:bundle`  | What deploy builds run: builds the site without the check, then copies `out/` into the app's `public/tools/api/`.                                                               |
| `6529 run api-docs:preview` | Serves `out/` at `http://localhost:3529/tools/api`, the path the site is built for, answering URLs the way the app does.                                                        |
| `6529 run api-docs:install` | Installs dependencies only. Add `-- --update-lockfile` after a reviewed change to `package.json`.                                                                               |

To see an edit, run `api-docs:build` again; a running preview serves the new
files on the next page load.

## Where things live

| To change                        | Edit                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| A guide's text                   | `content/docs/*.mdx`                                                                          |
| Shared terms (glossary)          | `content/docs/concepts.mdx`                                                                   |
| Guide order and sidebar chapters | `content/docs/meta.json`                                                                      |
| Which endpoints get a page       | `content/reference.json` (`operationId`, URL slug and title, grouped into chapters, in order) |
| Where the site is mounted        | `API_DOCS_BASE_PATH` in `docs.config.mjs` and in the app's `config/apiDocs.ts`, kept equal    |
| Colors and font                  | `src/app/global.css` (6529 iron and primary tokens), `src/app/layout.tsx`                     |

## How the app serves it

`Web Deploy - STAGING` and the production build artifact workflow run
`6529 run api-docs:bundle` after installing dependencies and before the app
build. The bundle skips the guide check so that guide wording never blocks a
release; the build still fails if an operation in `content/reference.json` is
gone from the contract. It copies the export into `public/tools/api/`, which
git ignores, and the deploy artifact ships it with the rest of `public/`.

Pages export as files such as `concepts.html`. `config/apiDocs.ts` reads the
bundle when the app is built and adds a rewrite for each page, so
`/tools/api/concepts` serves `concepts.html`. `/tools/api.txt`, where the
docs' router loads the home page's payload, serves `index.txt`. Scripts,
styles and the search index are served as they are. Any other path under `/tools/api` answers a plain
404 rather than reaching the app's profile routes, and a trailing slash
redirects to the URL without it, as everywhere in the app. The app's security
headers apply. Keep app pages out of `app/tools/api/`: Next matches static
app pages before these rewrites, so a page there would shadow the docs page at
the same URL. On staging, the docs and their files sit behind the access gate like
the rest of the site.

PR CI builds do not bundle the docs, so `/tools/api` answers 404 in them and in
any app build made before `api-docs:bundle`. The staging E2E pack
`api-docs-readonly` checks the deployed site; Jest checks the rewrites
(`__tests__/apiDocs.rewrites.test.ts`) and the deploy steps.

## Endpoint reference

Reference pages are generated at build time from `openapi.yaml` at the
repository root: the frontend's copy of the backend contract. Frontend PRs
update that copy (`scripts/refresh-api.sh` downloads the backend's `main`
version); nothing syncs it automatically. A backend change to an endpoint
shows here once the copy is updated and the docs are rebuilt. The build
reads the whole contract, keeps the selected operations and every component
they reference (so all `$ref`s resolve), points the server at
`https://api.6529.io/api` and drops the backend's internal `x-6529-router`
metadata. If a selected `operationId` disappears from the contract, the build
fails and names it.

## Keeping it in step with the API

After every change to `openapi.yaml`, run `6529 run api-docs:check`. It fails
when a guide (its `curl` steps or its JavaScript `fetch` calls) uses a path,
method, query parameter or value the contract no longer has, or leaves out a
required query parameter. It also fails when a guide links to a page that does
not exist, or to one of the site's pages by its full 6529.io URL. Then it
lists the operations the docs use whose contract changed since the merge base
with `origin/main`, with the guides to re-read. It does not read request
bodies; the skill says how to review those. The whole process is in
[the API docs skill](../../ops/skills/api-docs/SKILL.md); the backend's API
skill points there from its contract sync step.

The reference is read-only: the request playground needs a proxy server,
which a static export does not have. Each page links out to the full
reference at <https://api.6529.io/docs/>.

## Dependencies

This folder is its own install root, with its own `package.json`,
`pnpm-lock.yaml` and `pnpm-workspace.yaml`. Fumadocs UI needs Tailwind CSS 4
and the app uses Tailwind CSS 3, so the two cannot share one dependency tree.
Installs run through `scripts/run-secure-pnpm.cjs` with this folder as the
repository root. The same Socket Firewall and public-package checks apply
as in `6529 ci`. The app and docs both set `minimumReleaseAge: 0` to allow
newly published fixes immediately. The policy requires this folder's
`pnpm-workspace.yaml` to carry the app's `allowBuilds` list and overrides.

The app's ESLint, TypeScript, and knip configs skip this folder; `next build`
type-checks it with `tsconfig.json` here.

The 6529 wordmark and the Montserrat font are copied from the app
(`public/6529.svg`, `assets/montserrat/`) at build time instead of being kept
as copies in git.
