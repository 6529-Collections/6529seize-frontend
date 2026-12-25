# Run notes

## Round 00 (candidate 4310fbbf5f)

- The candidate is a production build of 4310fbbf5f from `6529 run build:ci`, the command the
  production artifact workflow runs, served by `next start` on port 3293.
- `6529 run build` was tried first. Its `lint:quiet` step ran out of heap at Node's default limit.
  With a 16 GB heap it fails on `ops/scripts/sync-provenance-core-plan.d.mts`, a file from main
  that this PR does not touch. The Next build step is the same in both commands.
- The candidate reads the beta.3 registry on Sepolia (3,467 records, one release) and 6529 IPFS.
  Production, the before, reads the beta.1 registry (3,447 records, releases 1 to 3).
- Route choice: `evidence/text-diff.json` compares the text of every `/museum/network` page
  reachable from the home page, production against the candidate (496 and 497 pages). All 16
  page templates changed; the run pins 28 routes that cover each template and each kind of
  content change (run.json `decisions`).
- 84 default cells at 1440x1000, 820x1000 and 390x844. Automated checks: all 200, no horizontal
  overflow, no broken, pending or distorted image, no visible clipped text, focus visible.
  Console errors are the local shell's requests to `localhost:3000` (refused by CSP) and the
  accelerometer notice from live generator frames, which production also logs.
- Verify ran to "Verified 3,467 of 3,467 records" in about 10 seconds at 1440 (mouse) and 390
  (touch). Stop gave "Stopped after 82 of 3,467 records".
- The home's public-collections disclosure, a Collection filter by artist at 1440 and 390, the
  IIIF manifest disclosure on W-0008 and a search all worked. W-0008's manifest carries CC0
  `rights`. All of these are in `evidence/states-and-interactions.json`.
- Each lens ran in a fresh context, on a different model from the builder.
- Score: `repair`, total 7.918. Floors failed: J01, J02, J05, J07, J09, J14. Checks failed:
  I2, M1. Open required: C-001 to C-006, V-001 to V-005, E-001 to E-007.

### Where each required finding comes from

Each finding was compared with production, which shows the before. The ledger holds each
finding's severity.

| Finding | Origin                                                                                                                                                                    | Same on production         | Disposition                            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | -------------------------------------- |
| C-001   | Seven Salgado works have no presentation image recorded, and the card and work page show a blank panel                                                                    | yes                        | Later: template and records            |
| C-002   | Live generator cards are black in full-page captures                                                                                                                      | n/a                        | Evidence gap, below                    |
| V-001   | Same as C-002                                                                                                                                                             | n/a                        | Evidence gap, below                    |
| C-003   | The new correction decision states its outcome and a one-sentence text that the page does not show (see below the table)                                                  | no, new record             | Later: template change                 |
| E-005   | Same record as C-003                                                                                                                                                      | no, new record             | Later, with C-003                      |
| C-004   | Assembly work pages are thin. W-0195 is titled by its token name and dated 1974 by the records. The rights record's terms, which name the copyright holder, are not shown | title and date are new     | Records: reported. Rights terms: later |
| C-005   | Keys and Gates funding labels ("Price 7.5 ETH")                                                                                                                           | yes                        | Later: template                        |
| C-006   | An About text transcribes the program's opening facts with no link to the current record                                                                                  | yes, text unchanged        | Records: reported                      |
| V-002   | The Keys and Gates ledger repeats 16 selections and 15 payments                                                                                                           | yes                        | Later: template                        |
| V-003   | Size of the "In museum standards" block on work pages                                                                                                                     | yes                        | Later: template                        |
| V-004   | Museum nav cut at 390, and two search controls                                                                                                                            | yes                        | Later: template                        |
| V-005   | Acquisition cards stretch to the tallest neighbour                                                                                                                        | yes                        | Later: template                        |
| E-001   | Internal codes in record prose (OUT-001, pass_with_conditions, [E], 6529NM-CA codes)                                                                                      | yes                        | Records: reported                      |
| E-002   | Seven decisions titled by identifier                                                                                                                                      | yes                        | Later: records and display             |
| E-003   | Rights disclosures open only the registry block. In Copyright has no holder. The token shows as a raw CAIP-19 string                                                      | the rights records are new | Later: template                        |
| E-004   | W-0001's Record says "Licensed under CC BY-NC 4.0" more firmly than its body                                                                                              | yes                        | Records: reported                      |
| E-006   | Keys and Gates ledger rows name no work, and the funding figures are unexplained                                                                                          | yes                        | Later: template                        |
| E-007   | Captions double the year ("Ad Campaign, 1975, 1975"). Assembly photographs are classified only as non-fungible tokens                                                     | yes                        | Later: display and records             |

The decision in C-003 and E-005 is `6529NM.2026.001.FIELD-AMD-01`, of kind `correction`, with
outcome `amended`. The catalogue reads an unknown kind as Governance and an unknown outcome as no
act. The decision page has no place for a decision's own text. Showing it needs a decision type, a
page section and messages in every locale.

No required finding comes from the reader, the registry constants or the toolkit this PR changes,
so this PR makes no repair batch.

### Evidence gap: live generator cards (C-002, V-001)

`LiveThumbnail` mounts a card's generator frame only when the card is within 200 px of the
viewport. A full-page capture keeps the viewport at the top of the page. Every live card below
the first screen is therefore an empty black box in the capture, which is not what a visitor sees
while scrolling.

The added evidence covers every live card on the Collection, Acquisitions and the new decision
page: 20 cards per width, at all three widths. Each card was scrolled into view and captured 0.8 s
and 4 s after its frame attached (`interactions/live-cards-<viewport>.png`, the
`live-generator-cards` step). All 60 painted by 0.8 s. Round 01 rejudges the same candidate with
this evidence, which spends no repair budget.

## Round 01 (candidate 4310fbbf5f, rejudged with the added evidence)

- The curatorial and visual lenses rejudged in fresh contexts with the round 00 ledger and the
  live-card evidence. The copy lens's evidence did not change, so its round 00 output is carried
  forward unchanged as `rounds/01/copy.json`.
- C-002 and V-001 are resolved: every live card paints once in view. J01, J14 and J09 rose to 8.
- Score: `repair`, total 8.050. Floors failed: J02, J05, J07. Checks failed: I2 (E-001), M1
  (C-001). Open required: C-001, C-003 to C-006, V-002 to V-005, E-001 to E-007. Nothing is
  unverified.

## After round 01

Round 01 was not accepted. Its 16 open required findings came from records, or from templates and
components 4310fbbf5f did not change (table above). The run then went on with a template repair
batch on the PR branch and a second release of the Museum's records.

## Repair batch 1 (be6daec83a)

- Template repairs: bccaf7de, e43a8da8 and be6daec8, on top of the toolkit v0.5.5 re-vendor
  e958dfb1. See the commit messages. They address these findings:
  - C-001;
  - C-003 and E-005;
  - C-004 and E-003: the rights holder, record labels and the token;
  - C-005, V-002 and E-006: the Keys and Gates ledger and funding;
  - V-003, V-004 and V-005;
  - E-002: decision names from their own titles;
  - E-007: no doubled year.
- Records: release 2 of the beta.3 registry, sealed in blocks 12,274,032 to 12,274,037. It covers
  E-001, E-004, C-006, the Salgado images, the Keys and Gates place-10 payment (16 payments,
  8 ETH), 12 decision titles and the photograph classification on 157 works. W-0195's title and
  date are unchanged.
- run.json's `release_intent` and route decisions describe the data as round 00 found it (one
  release, 3,467 records). They are frozen fields and stay as written.

## Round 02 (candidate be6daec83a)

- Production build of be6daec83a (`6529 run build:ci`). The build waited for Sepolia to finalize
  block 12,274,037; the site read at finalized block 12,274,048: "Drawn from 3,469 records".
  Pages show records at Version 2 and Release 2 where release 2 changed them.
- All 84 cells recaptured: all 200, no overflow, no broken, pending or distorted image, no visible
  clipped text, focus visible. Console errors as in round 00.
- Verify: "Verified 3,469 of 3,469 records in 9 seconds" at 1440 (mouse) and 390 (touch); Stop
  gave "Stopped after 204 of 3,469 records". The live-card capture was repeated: all 60 painted.
- No production captures this round; the round 00 table keeps each finding's origin.
- Score: `repair`, total 8.377. No floor or check failed. Open required: C-004, V-003, E-001.

### The three open required findings

| Finding | Remaining cause                                                                                                                                                        | Disposition                                                                         |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| C-004   | W-0195's page gives no basis for the token-name title and the 1974 date. The work record holds it, in the creation date's evidence notes; no template shows that field | Needs new copy for the note, so it goes to the language judge first; not in batch 2 |
| V-003   | The closed standards block is about 909 px tall at 390, against about 700                                                                                              | Template: batch 2                                                                   |
| E-001   | Record text: two Keys and Gates record titles carry OUT-011 and OUT-004, and the Assembly rights text cites 6529NM-COLLECTION-DISPLAY-01                               | Records: reported                                                                   |

## Repair batch 2 (e7e77449dd)

e7e77449dd moves each standard's line about who keeps it from the closed row into the row's open
panel, above the document. No visitor string changes. It also stops exporting `recordLineKind`,
which only `events.ts` uses (Knip). The standards block appears on work, artist, organization,
acquisition, series and decision pages, so round 03 recaptures those routes.

## Round 03 (candidate e7e77449dd)

- Production build (`6529 run build:ci`) of the branch at 00be7981ab. Its tree differs from
  e7e77449dd only in this run directory. The first attempt stopped on a locked file while copying
  the standalone output; the second passed. The site read 3,469 records at finalized block
  12,274,186.
- Recaptured the 16 routes that carry the standards section, at all three widths. The other 12
  routes are carried forward from round 02. Automated checks: all 200, no overflow, no broken,
  pending or distorted image, no visible clipped text, focus visible.
- The `standards-section-height` step records the closed section on every pinned route that has
  one. With four standards it is 641 px at 390 (909 px in round 02), 569 px at 820 and 569 px at 1440. Opening a row shows the line about who keeps the standard above the document.
- Verify: "Verified 3,469 of 3,469 records in 9 seconds" at 1440 and 8 seconds at 390. All 60
  live cards painted.
- Score: `repair`, total 8.427. No floor or check failed. V-003 is resolved. Open required:
  C-004 and E-001.

## Result after round 03

Not accepted. The two open required findings:

- C-004 (template): W-0195's page does not say where its title and its 1974 date come from. The
  work record holds the account in the creation date's evidence notes. Showing it needs new copy
  on the work page, which goes to the language judge before a batch can use it. The loop stops
  here for that.
- E-001 (records): two Keys and Gates record titles carry OUT-011 and OUT-004, and the Assembly
  rights text cites 6529NM-COLLECTION-DISPLAY-01. The records need the change; the site prints
  their text as written.

The best round is 03 at e7e77449dd. Repair batches used: 2 of 6.

## Repair batch 3 (825a0dbb2d)

- Template: notes on work pages, "About the date" and "About the title", written from the
  record's own evidence with linked sources (C-004); the title note reads `profile.title_basis`.
  The release check follows the registry. CI fixes: the decision template's heading, a selector
  lint and two test type errors.
- Records: release 3 of the beta.3 registry, sealed at block 12,275,366. It removes E-001's last
  internal codes and gives W-0194 and W-0195 a `title_basis`. The registry holds 3 releases with
  4,401 versions of 3,469 subjects.

## Round 04 (candidate 825a0dbb2d, captured from staging)

- Source: https://staging.6529.io, deployment ff75327805 (Web Deploy STAGING run 47513319703),
  which `/api/version` reported. CI built it as a production build of 825a0dbb2d merged with the
  staged state of PR #5098. #5098 changes no Museum route, layout, header, navigation or style:
  its shared files are one React Query key, its own i18n namespace registration, tooling config
  and the e2e route manifest. No Museum route reads the merged `ops/help/help-index.json`.
  `candidate.deployment` in run.json records the deployment.
- Captures ran in a headless browser carrying the staging access cookie, as the repo's staging
  Playwright helpers set it. The code came from Windows Credential Manager into the capture
  process only. A check of every file the run wrote found no copy of it.
- All 84 cells captured between 11:35 and 11:49 UTC: all 200, no access gate, no overflow, no
  broken, pending or distorted image, no visible clipped text, focus visible. The site read
  "3,469 records" at block 12,275,629. Each page logged one 404 resource error (URL not recorded)
  and the accelerometer notice from live generator frames.
- Verify: "Verified 3,469 of 3,469 records in 9 seconds" at 1440 (mouse) and 390 (touch). Verify
  counts subjects, so it does not show the 4,401 versions. Stop gave "Stopped after 153 of 3,469
  records". All 60 live cards painted in view. The closed standards section measures 641 px at 390
  on a four-standard work page.
- No running build was open to the lenses this round; they judged from the captures and the
  recorded interactions.
- Score: `accepted`, label `judge-accepted (uncalibrated)`, total 8.545. No floor or check
  failed, no required finding is open, nothing is unverified. C-004 and E-001 are resolved.
  Repair batches used: 3 of 6.

## Result

Accepted at round 04, candidate 825a0dbb2d: `judge-accepted (uncalibrated)`. These optional
findings stay open:

- C-007: the Molnár still under the live frame;
- C-008: MAX PAIN has no display image in its record;
- V-006: image and title alignment on work pages;
- V-007: the length of Keys and Gates at 390;
- E-008: mixed British and US spelling;
- E-009: two thin essay summaries.

## What is committed

`run.json`, the lens outputs under `rounds/`, the scoring output `score-NN.json`, these notes, and
small evidence files, each per-cell result keeping console errors as counts:

- `evidence/automated-checks.json`, `evidence/states-and-interactions.json` and
  `evidence/text-diff.json`: round 00;
- `evidence/round-02/`, `evidence/round-03/` and `evidence/round-04/`: the automated checks and
  interactions of those rounds.

The run's local copy keeps the contact sheets, as JPEG, in `evidence/contact-sheets/round-NN/`.
To save disk space, the other captures and the page text are deleted after each round, so
`evidence_index` in run.json names files that are gone. A new round captures them again.
