# Run notes

## Evidence

- Every capture comes from a development server of the candidate commit on the build host. No
  production build can show the confirmed state before registry release 9, and no staging deploy
  was available before this change shipped.
- Round 00 read the live registry (release 8). For the confirmed state, a local fixture overlaid
  release 9's two manifest changes. The fixture is in no commit. It set MAX PAIN's size limit,
  confirmed, at 448 CSS px, and gave the Chromie Squiggle #6529 how-to text.
- Round 01 read release 9 itself, sealed at Sepolia block 12,284,902, with no fixture. The
  gated-still cells carry forward from round 00, because the repairs do not change that state and
  no work is in it after release 9.
- `score.mjs` stops at the run record, because a Museum run must judge a production build. The
  gate is read on the brief's bar instead: every dimension at 8 or more and no failed check that
  this change causes.

## Round 00, candidate faa7b339964

- Scores: curatorial J01 8.0, J14 8.5; visual J02 8.5, J03 8, J04 7.5, J05 8.5, J06 8.5, J08 8.5,
  J09 8.5, J10 8, J11 8; copy J07 8.0, J12 9.0. M2 failed; M1, M3, M4 and I1 to I3 passed.
- C-001 and E-001 named the work text's Flashing paragraph, which gave 512 CSS px beside the
  player's 448. That paragraph is record text, and release 9 changes it to 448.
- E-006 asked the Squiggle's how-to text to cover touch. It is record text, and the release
  session takes it to the next release after checking that a tap works on phones.
- The repair batch at c005f6456f5 made four changes. The playing stage is black (V-001). Both
  labels share one grid cell, so Stop sits in Play's box (V-002). The how-to line has its own
  paragraph (V-004). A line explains the missing animation under reduced motion (E-004, V-005).
- Not taken: C-002's line for the gated state, because the brief keeps that page as today plus the
  frame label, and no work is in that state after release 9. V-003 keeps the hero size every work
  page uses. E-002, E-003 and E-005 are optional wording.

## Round 01, candidate c005f6456f5

- Scores: curatorial J01 8.5, J14 8.5; visual J02 8.5, J03 9, J04 9, J05 8.5, J06 9, J08 9,
  J09 8.5, J10 9, J11 8.5; copy J07 8.5, J12 9.0. Every dimension is 8.5 or more.
- Resolved: C-001, E-001, V-001, V-002, V-004, V-005 and E-004.
- M2 fails on C-003, which E-007 repeats. Release 9 revised the MAX PAIN and Squiggle entries, but
  each entry's own lines "Published by …, version 1, <date>" and "Suggested citation: … version 1"
  did not change, while the Record panel reads "Version 2 of 2 · Release 9". Those lines are the
  entries' Markdown in the Museum repository, and the site renders them as written. They went to
  the release session for the next release.
- V-006 found that under reduced motion at 390 px the hidden playing label held a second line. It
  is fixed after this round, checked by a unit test and in the production readback, and was not
  recaptured.
- Left open as optional: V-003, C-002, E-002, E-003, E-005, and E-006 in the record.
- The curatorial and copy files keep every score, status and acceptance check as the reviewers gave
  them; some resolved findings' observation text is shortened.
