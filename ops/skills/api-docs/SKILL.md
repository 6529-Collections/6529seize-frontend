---
name: api-docs
description: Keep the self-hosted API docs site (standalone/api-docs, served at /api/docs) in step with the root openapi.yaml, and edit its guides and endpoint reference pages. Use after every change to the frontend's openapi.yaml, including copying a backend contract change into the frontend; when `6529 run api-docs:check` or `6529 run api-docs:build` fails; when writing or editing a guide under standalone/api-docs/content/docs, or when asked to change the old API guide in app/tools/api (6529.io/tools/api), which this site replaces; or when adding, removing, retitling or moving an endpoint reference page. Not for the generated models in generated/ (use `6529 run generate`) or for Swagger on api.6529.io, which the backend serves.
---

# API Docs

The site in `standalone/api-docs/` has two kinds of pages:

- **Reference pages**: one per operation listed in `content/reference.json`,
  generated from the root `openapi.yaml` at build time. Method, path,
  description, parameters, schemas, example responses and auth come from the
  contract; `reference.json` only sets each page's chapter, URL slug and title.
- **Guides**: hand-written MDX in `content/docs/` with curl commands,
  JavaScript examples, response excerpts and prose. Nothing regenerates them.

This site replaces the app's old API guide at 6529.io/tools/api
(`app/tools/api/`). Every guide that was there is here: key concepts, wallet
sign-in, refresh and sign-out, and posting drops with media. Add new guide
content here, never to `app/tools/api/`, and never link to the old guide (the
check fails on it). Until the old pages are retired, keep them accurate when
the check lists them.

## After A Contract Change

Do this whenever `openapi.yaml` changes, in the same task that copies the
backend contract and runs `6529 run generate`:

1. Run `6529 run api-docs:check`. It compares the working-tree contract with
   the merge base of `origin/main`. Pass `-- --since <git-ref>` to compare with
   another revision.
2. Fix every problem it prints (it exits 1 until they are fixed):

   | Problem                                                                   | Fix                                                                                                                               |
   | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
   | `reference.json` selects an `operationId` the contract lacks              | Renamed: update `operationId` and keep `slug`, so the page URL stays. Removed: delete the entry and every guide link to its page. |
   | A guide call matches no path, or not with that method                     | Rewrite the step for the new path or method, and the prose around it.                                                             |
   | A guide sends an undeclared query parameter or a value the schema rejects | Use the contract's new name or value.                                                                                             |
   | A guide leaves out a required query parameter                             | Add it; explain it if the reader has to choose the value.                                                                         |
   | A link points to no guide or reference page                               | Point it at the page that now covers the step.                                                                                    |
   | A JavaScript example has an API URL outside `fetch(...)`'s first argument | Pass the full URL straight to `fetch`, with the method in its options.                                                            |
   | A guide links to 6529.io/tools/api                                        | Link to the page here that covers it; move the content here first if no page does.                                                |

3. For each operation under **Review needed**, read every file listed for it
   against that operation in `openapi.yaml`: request bodies (in `jq` programs
   and `JSON.stringify` calls), field names in `jq` filters and prose, example
   values, response excerpts, enum values, and each sentence about behavior,
   limits or errors. Update what no longer holds. The check reads paths,
   methods and query parameters only, never bodies, so this review is the only
   thing that catches a renamed or newly required body field. Reference pages
   need no edit; they regenerate.
4. Keep response excerpts real: copy them from a response by the new backend
   (staging once it is deployed there, or production) and trim fields rather
   than invent values. If no such response exists yet, report the guide update
   as an explicit follow-up instead of leaving the guide wrong.
5. Run `6529 run api-docs:build`. It reruns the check, builds the site and
   fails if a guide or reference page is missing from the export.
6. In the PR description, state what the check reported and which guides you
   reviewed or changed, including "reviewed, no change needed".

## Changing The Site

- **Add an endpoint page**: add `{ "operationId", "slug", "title" }` to a
  chapter in `content/reference.json`, with the contract's `operationId`, a
  kebab-case slug and a short task title ("List waves"). The reference is
  curated: add pages when asked. Swagger at <https://api.6529.io/docs/> lists
  every endpoint.
- **Retitle or move a page**: change `title` or the chapter. Keep `slug`
  unless the page should get a new URL; then update every link to it.
- **Write or edit a guide**: MDX in `content/docs/`, ordered by
  `content/docs/meta.json`. Write each step's API call as a `curl` command
  with the full `https://api.6529.io/api/...` URL in a `bash` code block. Mark
  non-GET calls with `-X <METHOD>` or a data flag (`--data-binary`, `--json`),
  and use shell variables (`$WAVE_ID`) for values from earlier steps. A
  complete script in JavaScript can follow the steps, in a `js` code block:
  pass each full API URL straight to `fetch` as its first argument (a template
  literal for path values, `${waveId}`) and give non-GET methods in its
  options (`method: "POST"`). The check reads calls in exactly these forms.
  End each step that uses an endpoint with a link to its reference page.
- **Test an example you change**: the check does not run examples. Run a
  changed flow against staging or production with a test profile when you can.
  Otherwise run it against a stand-in that answers like the API, and check
  each request body against the operation's schema and the backend's
  validation, which can disagree with the contract.
- **Mount path**: `API_DOCS_BASE_PATH` in `docs.config.mjs` and in the app's
  `config/apiDocs.ts`; change both (a Jest test checks they match).
- **How it ships**: deploy builds run `6529 run api-docs:bundle`, which builds
  the site without the guide check and copies it into the app's
  `public/api/docs/`. The bundle still fails if an operation listed in
  `content/reference.json` is gone from the contract, and that fails the
  deploy. PR CI does not build the docs, so run `api-docs:build` before the PR
  merges. The README's "How the app serves it" covers the routing.
- **Dependencies**: this folder is its own install root because Fumadocs needs
  Tailwind CSS 4 and the app uses Tailwind CSS 3. Edit
  `standalone/api-docs/package.json`, then run
  `6529 run api-docs:install -- --update-lockfile`. Never add the docs'
  packages to the root `package.json`.

## Validation

- `6529 run api-docs:check` passes. It needs no install and takes seconds.
- `6529 run api-docs:build` passes after any change to a guide,
  `content/reference.json` or the site's code.
- For visible changes, run `6529 run api-docs:preview` and look at
  `http://localhost:3529/api/docs`.
- After a change to how the app serves the docs (`config/apiDocs.ts`, the
  bundle step or the deploy workflows), run `6529 run api-docs:bundle`, then
  build and start the app and load `/api/docs`, a guide, a reference page and
  a missing page (404).

## Anti-Patterns

- Editing reference page text here. It comes from the contract: change
  descriptions, examples and parameter docs in the backend's
  `src/api-serverless/openapi.yaml`, then copy the contract again.
- Changing a page `slug` to follow a renamed `operationId`. Slugs are URLs.
- Restating full schemas in guide prose. The reference page shows the shape;
  a guide shows only what its step uses.
- Writing a guide's API call so the check cannot see it, such as a base URL
  constant or a helper that takes a URL. Use the plain `curl` form or a direct
  `fetch` with the full URL.
- Linking to 6529.io/tools/api, or adding content there. This site replaces
  it.
