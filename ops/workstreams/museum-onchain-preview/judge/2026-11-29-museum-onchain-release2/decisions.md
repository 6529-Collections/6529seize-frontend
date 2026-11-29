# Coordinator notes

## Round 00 (candidate 8f2758ed52)

- Production build of the candidate, reading the live beta.1 registry with Museum release 2
  published (two sealed releases, 589 subjects at version 2, profile V1.2) and 6529 IPFS.
- 54 cells: 45 default cells (no flags: no overflow, broken image, image status left showing or
  HTTP error) and 9 failure-state cells. Failure states were induced on the same build: a second
  server whose registry source does not resolve (registry-unavailable), and on the Themes and
  Variations #210 record, every IPFS gateway request for the image either failing
  (image-unavailable) or returning bytes that do not match the recorded SHA-256 (image-mismatch).
- Interactions recorded on the index at 1440x1000 (mouse) and 390x844 (touch): the title filter
  with a match and with none, a closed list's disclosure, a copy button, and a count of non-inline
  targets under 24 CSS px (one: the site footer's "API" link).
- Two judge outputs (curatorial.json, copy.json) were written in the Windows-1252 code page. They
  were re-encoded to UTF-8 without changing their content (the parsed JSON is identical); visual.json
  was already UTF-8.
- Score: `repair`, total 8.223. Floors failed: J09, J14. Checks
  failed: I2, S4, M2, M4. Open required: C-001, C-002, C-003, C-004, C-005, V-001, V-002, V-003, E-001, E-002, E-003, E-004.

## Repair batch 1 (2079e20b5b)

All twelve required findings are addressed in one batch; see the commit message. One note for the
judges:

- E-003: the connection rows keep a short visible label, "Relation record", because a relation's
  Museum ID ("6529NM-REL-0001") is catalogue jargon. Each link's accessible name names its relation,
  for example "Relation record: Themes and Variations #210, created by Vera Molnár", so no two
  links in a row share a name and each identifies its target.

## Round 01 (candidate 2079e20b5b)

- Evidence recaptured from a production build of 2079e20b5b (45 default cells, no flags; 9
  failure-state cells; interactions as in round 00). Added
  `evidence/accessible-names-record-work-1440x1000.txt`: each link's accessible name on the Themes and
  Variations #210 record, read from the DOM, since page text shows only visible labels.
- All three outputs were written as UTF-8.
- Score: `repair`, total 8.464. No floor or check failed. Open required: E-004.

## Repair batch 2 (ebe25a0533)

E-004 (required) and the optional V-004 and E-005; see the commit message. E-006 concerns the
capture, not the product: from this round the registry-unavailable server runs in its normal
production mode, with requests to the Sepolia RPC host made to fail by a local capture-only
preload, so its banner is the production one. The run record's decision describing the earlier
fixture-path banner no longer applies.

## Round 02 (candidate ebe25a0533)

- Evidence recaptured from a production build of ebe25a0533 (45 default cells, no flags). The
  registry-unavailable cells now come from the production-mode server described under batch 2.
- Score: `accepted` (judge-accepted (uncalibrated)), total 8.545. No floor or check failed, no required
  finding is open, and nothing is unverified. Repair batches used: 2 of 6.

## What is committed

`run.json`, the judge outputs under `rounds/`, the scoring output `score-NN.json`, these notes, and the
small evidence files: `evidence/automated-checks.json` (console errors kept as counts),
`evidence/states-and-interactions.json` and `evidence/accessible-names-record-work-1440x1000.txt`.
Screenshots, contact sheets, page text and the reference page text stay with the run's local copy, as
in the earlier runs of this workstream.

## Repair batch 3 (d791319d37, then 4891a980e3)

After round 02 accepted, a fresh code review found statements the pages made without the records'
support (a work called unminted because it has no token identifier; a catalogue year matched by
title alone). The fixes change what some pages say, so this candidate is judged again in round 03
before the PR opens.

4891a980e3 changes one word on top of d791319d37 (a verified mint status reads "Minted").

## Round 03 (candidate 4891a980e3)

- Evidence recaptured from a production build of 4891a980e3 (45 default cells, no flags; 9
  failure-state cells from the production-mode servers; interactions as before).
- Score: `accepted` (judge-accepted (uncalibrated)), total 8.545. No floor or check failed, nothing is
  unverified, no required finding is open; E-007 (P3, optional) is open. Repair batches used:
  3 of 6. This is the candidate the PR ships.

## After acceptance: CodeRabbit fixes (de4952f7cd)

de4952f7cd fixes five CodeRabbit comments: list-wide title collisions, the rights statement link,
and three footnote cases (continuation paragraphs, references inside code, label case). None
changes what today's pages show, which was checked two ways against the accepted build 4891a980e3:

- the rendered text of all 15 routes of this run: 14 identical, and the index differs only in its
  "Read at block N … UTC" time, which changes with every chain read;
- the text layout of all 186 verified texts of the live registry, old against new code: identical.

The round 03 acceptance therefore stands for de4952f7cd; no further round was run.
