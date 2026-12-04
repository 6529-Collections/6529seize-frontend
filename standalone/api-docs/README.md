# 6529 API docs (static export)

A self-hosted documentation site for the public 6529 API, built with
[Fumadocs](https://www.fumadocs.dev/) on Next.js (`output: "export"`). The
build is a folder of static files: pages, styles, scripts, fonts and a
browser-side search index. It needs no server beyond a static file host.

## Commands

Run from the frontend repository root:

| Command                     | What it does                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `6529 run api-docs:check`   | Checks the guides and reference against `openapi.yaml` and lists what a contract change touches. Needs no install. Add `-- --since <git-ref>` to compare with another revision. |
| `6529 run api-docs:build`   | Runs the check, installs this folder's dependencies (frozen), then builds the site into `standalone/api-docs/out/`.                                                             |
| `6529 run api-docs:preview` | Serves `out/` with a plain static file server at `http://localhost:3529/api/docs/`, the same path the site is built for.                                                        |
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
| Where the site is mounted        | `docs.config.mjs` (`API_DOCS_BASE_PATH`, today `/api/docs`)                                   |
| Colors and font                  | `src/app/global.css` (6529 iron and primary tokens), `src/app/layout.tsx`                     |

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
method, query parameter or value the contract no longer has, leaves out a
required query parameter, links to a page that does not exist, or links to the
app's old API guide at 6529.io/tools/api. It also lists the operations the
docs use whose contract changed since the merge base with `origin/main`, with
the guides to re-read, including the old guide under `app/tools/api/` while it
exists. It does not read request bodies; the skill says how to review those. The whole process is in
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
repository root: the same Socket Firewall, public-package policy and
seven-day release age as `6529 ci`. The policy requires this folder's
`pnpm-workspace.yaml` to carry the app's `allowBuilds` list and overrides.

The app's ESLint, TypeScript, and knip configs skip this folder; `next build`
type-checks it with `tsconfig.json` here.

The 6529 wordmark and the Montserrat font are copied from the app
(`public/6529.svg`, `assets/montserrat/`) at build time instead of being kept
as copies in git.
