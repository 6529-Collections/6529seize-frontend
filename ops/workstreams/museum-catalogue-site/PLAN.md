# 6529 Network Museum on the Provenance registry: build plan

Working plan for the rebuild of `/museum/network` (29 November 2026). The lead keeps it current; builders
read it before writing code.

## Goal

The owner's words: redo the site, make the Sepolia-backed site the main Museum in the 6529.io menu, and
eliminate the GitHub-backed one; "the computing on chain story is part of the story (6529 Provenance) so this
needs to be front and center".

- `/museum/network` and everything under it is computed from the verified records of the 6529 Provenance
  registry (`lib/museum/onchain`), through the catalogue layer in `lib/museum/catalogue`.
- The GitHub-backed pages under `app/museum/network/**` go away. No redirects (owner, 29 November 2026):
  an old address the new Museum does not use, `/museum/network-onchain/**` included, returns the normal
  404 page; addresses the new Museum kept keep working.
- The structure is the catalogue model: `docs/catalogue-model.md` in `6529-Collections/6529networkmuseum`
  (PR #81, branch `catalogue-model-standard`). Ten kinds, one page template each, one home per text.

## Data

- `lib/museum/catalogue/types.ts` is the contract. Pages read only `Catalogue` and its items.
- `getCatalogue()` in `lib/museum/catalogue/runtime.server.ts` returns `{ status: "ready", catalogue }` or
  `{ status: "unavailable", errorCode }`. Pages call `await connection()` first (the data is live chain
  state, cached ten minutes per server process).
- The lead implements `buildCatalogue` (`lib/museum/catalogue/build.ts`). Until it lands the arrays are
  empty; build against the types.
- **A page shows only what the records establish.** A null field or an empty list renders nothing: no
  heading over an empty section, no "not established", no placeholder. A status word appears only when
  `status` is set.
- Release 2 is live now (589 records: 29 works, 23 artists, 2 organizations, 7 series, 4 acquisitions,
  4 decisions, 186 texts). Release 3 lands tonight with acquisitions .004 to .007, Keys and Gates, the 70
  Assembly artists and 160 works, series, decisions, custody events, paths, funders and the media index.
  Pages must render release 3's extra items without code changes: lists, not fixed counts.

## Addresses

| Kind | Page | Index |
| --- | --- | --- |
| Home | `/museum/network` | |
| Collection | | `/museum/network/collection` (filters: artist, series, acquisition, medium, date, Coming) |
| Work | `/museum/network/works/[workId]` | the Collection |
| Artist | `/museum/network/artists/[slug]` | `/museum/network/artists`, A to Z |
| Organization | `/museum/network/organizations/[slug]` | listed with Artists |
| Acquisition | `/museum/network/acquisitions/[slug]` | `/museum/network/acquisitions` |
| Series | `/museum/network/series/[slug]` | linked from works and artists |
| Decision | `/museum/network/decisions/[id]` | `/museum/network/decisions`, newest first, filter by type and outcome |
| Policy | `/museum/network/policies/[slug]` | under Decisions and About |
| Essay | `/museum/network/essays/[slug]` | `/museum/network/essays` |
| About | `/museum/network/about` | |
| Search | `/museum/network/search` | |

Exhibitions and tools join when the records hold one. Use `museumRoutes` from
`lib/museum/catalogue/routes.ts` for every link; never hand-build a Museum address.

## Navigation and blocks

- Navigation: **Collection · Artists · Acquisitions · Decisions · Essays · About**, plus search.
- Every item is reachable in two clicks from the home page.
- A work page: the work, full width, with zoom and full screen; the tombstone (artist with nationality and
  dates, *title* and date, medium, edition, object number, credit line); the label; the extended entry;
  links to artist, series, acquisition and decision; then **Record** (proof and records) at the foot.
- Every page ends with **Record**: `RecordProof` for the page's subject, and the colophon line in the
  footer, "Computed from N records on the 6529 Provenance registry at block X".

## Shared components (`components/museum/catalogue/`)

Stubs exist with their props; the shell builder implements them. Other builders import them as they are and
never edit them; ask the lead for a prop you need.

- `ArtworkViewer` (client): verified image (fetch by CID, check SHA-256), zoom and full screen. Reuse the
  checking logic now in `components/museum/catalogue/verifiedImage.ts`.
- `WorkCard`: thumbnail, caption (artist, *title*, date), status word, optional path line.
- `StatusLabel`, `PathLine`, `Breadcrumbs` (with BreadcrumbList JSON-LD), `JsonLd`, `RecordProof`,
  `museumMetadata()`.

## Copy

- Every visible string goes through `t(locale, key, params)` from `@/i18n/messages` with
  `DEFAULT_LOCALE`; no ICU, so a singular is its own key (`…One`). Numbers and dates through
  `@/i18n/format` (`formatInteger`, `formatCount`, `formatDate…`); lists through `formatList`.
- One file per area, keys prefixed by area. Edit only your own file:
  - `i18n/messages/museumCatalogue.shell.en-US.json`: `museum.catalogue.shell.*`
  - `i18n/messages/museumCatalogue.home.en-US.json`: `museum.catalogue.home.*`
  - `i18n/messages/museumCatalogue.works.en-US.json`: `museum.catalogue.collection.*`, `.work.*`, `.series.*`
  - `i18n/messages/museumCatalogue.artists.en-US.json`: `museum.catalogue.artists.*`, `.organization.*`,
    `.acquisitions.*`
  - `i18n/messages/museumCatalogue.decisions.en-US.json`: `museum.catalogue.decisions.*`, `.policy.*`,
    `.essays.*`, `.about.*`
- Client components import `@/i18n/namespaces/museum-catalogue` so the browser has the keys.

### The language standard (passes at 8 of 10; the language judge grades every string)

The standard is MoMA, Tate and the Met. In short:

- Browser title: *Title, Artist · 6529 Network Museum* for a work; *Name · 6529 Network Museum*
  otherwise; *Collection · 6529 Network Museum* for an index.
- Meta description: one or two sentences, 110 to 160 characters, written for that page; what it is, who
  made it, when, how the Museum holds it. No "Explore", no list of three.
- H1 is the thing's name; an index's H1 is its kind ("Collection", "Artists"). The home H1 is
  "6529 Network Museum". Section headings are nouns in sentence case: "Label", "Provenance", "Works in the
  Collection", "Record".
- Buttons and links name the destination or action ("All works", "Casey Reas", "Read the essay"). Never
  "Explore", "Discover", "Learn more", "View Wave publication".
- Status words only: **In the Collection**, **Coming**, **Proposed**; decisions **Adopted**,
  **Not adopted**, **Open**. Never a sentence, never an internal value.
- Caption: Artist, *Title*, date. Credit and copyright in a second, smaller line.
- Alt text describes what is seen ("Black-and-white photograph of …"), no "image of".
- Banned: explores/engages with/reflects on, addressing the viewer, "not X but Y", throat-clearing,
  triplets, hedge piles, self-describing sentences ("This page presents …"), slogans, unearned praise
  (iconic, seminal, powerful), metaphor filler (journey, landscape, ecosystem), announced structure.
- Never on a page: internal statuses (`selected_unminted`), record vocabulary (projection, entity,
  `OBJ-*`), loading or fallback strings ("Loading image.", "Image displayed."), research metadata above
  an essay's first paragraph, credit lines used as captions, governance jargon as labels, file names,
  hashes in prose. Record data (subject IDs, digests, CIDs, transactions) appears only in the Record block.

## Design

- Tailwind with the `tw-` prefix; follow `ops/standards/frontend-design-ui-ux.md`,
  `ops/standards/frontend-accessibility-wcag-22-aa.md` and `ops/standards/frontend-i18n-localization.md`.
- Keep the visual language #5107 established for the on-chain pages (dark, catalogue-like, generous
  type; see `components/museum/catalogue/styles.ts` for its tokens). The work comes first;
  the institution's machinery stays at the foot, except on the home page, where the on-chain story is a
  main section.
- Responsive from 390 px to 1440 px; no horizontal scroll; focus visible; reduced motion respected.
- Server Components by default; `"use client"` only for interaction (viewer, filters, the mechanism
  graphic, Verify).

## Rules for builders

- Work only in this worktree, only in the files your brief names. Never run git commit, stash, checkout,
  reset or push; the lead commits.
- Commands only through the repo wrapper from the worktree root: `./bin/6529 run test --maxWorkers=4
  --testPathPatterns=<regex>` and `./bin/6529 exec eslint --config eslint.config.tight.mjs <files>`.
  Do not start a dev server or a build; the lead runs builds and captures.
- Server rule: never run a recursive grep or find from a parent directory. Search this worktree with
  `git grep` or a bounded `find` that prunes `node_modules` and `.next`.
- Write Jest tests for non-trivial pure logic (filters, groupings, path facts), under `__tests__/`.
- Report: files created or changed, message keys added, anything you could not finish, and questions.
