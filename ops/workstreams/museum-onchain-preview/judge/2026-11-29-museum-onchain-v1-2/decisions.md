# Coordinator notes

## Round 00 (candidate 38a043bc62)

- Production build of the candidate, reading the live v1.0.0-beta.1 registry (release 1, profile
  V1.1) and 6529 IPFS. 45 cells captured, each scrolled through first: all 22 index images
  verified at every width, no horizontal overflow, no broken image, no image status left showing.
- Before the captures, the rendered text of all 15 routes was compared with production
  (b9d76e2fa6 on 6529.io): 13 routes are identical, and the other two differ only in the host a
  text was served by, which comes from environment configuration. The candidate changes nothing
  on screen for today's data; its release-2 behaviour is covered by unit tests.
- First scoring: `invalid_judge_output` ("J11 is below 8 with no open required finding"). The
  visual judge was rerun once with the error quoted and raised V-004 to P2.
- Score: `incomplete`. Unverified: J10, S2, S4 (no pending or failure state is pinned or captured)
  and M3. Floors failed: J03, J04, J07, J08, J11, J14. Check failed: I2. Open required: C-001,
  C-002, C-003, V-001, V-002, V-004, E-001 to E-008.

### Every finding predates this change

Each finding is on a page whose text equals production. Mapped to the ledger of run
2026-11-28-museum-onchain-beta1 (waived for PR #5101):

- C-001 = C-001 (Casey Reas list leads without images).
- C-002 = E-005 (CENTURY #31 "Documented by" contradicts the no-still lead).
- C-004 and E-005 = C-003/E-008 (caption repeats the credit line).
- C-006 = E-003 (media reference shows only type and bytes).
- V-001 = V-001 (mobile reading column).
- V-002 = V-002 (index length, repeated back links).
- V-003 = V-004 (square image runs past the fold).
- E-001 and E-003 = E-006 (text titles and type labels from record data).
- E-002 = E-003 (machine-assembled decision statement).
- E-006 = E-009 (catalogue jargon in headings).
- E-007 = E-008/C-004 (raw source prose, duplicate "Part of").
- E-008 = E-007 (589 vs 403 + 186 not related in words).
- E-009 = E-001 ("exact bytes recorded on-chain").

New observations of the same unchanged content (not caused by this change): C-003 (accession
6529NM.2026.002 shows no lot or decision; record data), C-005 (two images repeat on the index
and their records), C-007 (essay without author or date), V-004 (masonry caption baselines),
and E-004 (essay shows its editorial version log; record data). They join the design follow-up.

## Later commits (head b45c90a476)

Review fixes after round 00 changed no rendered text for today's data. On a production build of
b45c90a476 the text comparison was run again: 13 of 15 routes identical to production, and the
other two differ only in the host a text was served by, which is environment configuration. "How
this is checked" names the profile version the verified records are written in, which reads
"version 1.1", as production does, until release 2 is published. The round 00 captures therefore
show the head's pages as they render today.

## Notes on the committed record

- The judge outputs cite captures under `evidence/` (full pages, tiles, contact sheets and page
  text) that are not committed, as in the earlier runs of this workstream: only
  `evidence/automated-checks.json` is kept in the repository. The captures were taken from a
  production build of 38a043bc62 and stay with the run's local copy.
- The judges' outputs are kept as they wrote them. The curatorial lens marks M4 as passing while
  its finding C-005 records two images that repeat on the index and their own records; the run
  record names no such reuse. Read M4 as unresolved, covered by the waiver below. Likewise the
  visual lens's J10 note groups unexercised controls with unpinned states; both are why J10 is
  unverified.

## Owner waiver (29 November 2026)

The owner waived the Museum visual release gate for this PR in their words, "no you have the
waiver", for a gate that fails only on findings that already existed. No finding is caused by this PR. The release carries no "judge-accepted"
label. The design findings are the next piece of work, to be taken through the repair loop until
the gate accepts on its own.
