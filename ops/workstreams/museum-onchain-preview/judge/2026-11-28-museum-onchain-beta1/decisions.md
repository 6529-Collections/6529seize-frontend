# Coordinator notes

## Round 00 (candidate c4c5ed0120)

- Production build of the candidate, reading the live v1.0.0-beta.1 registry on Sepolia at its
  finalized block and 6529 IPFS. 45 cells captured (15 routes at 1440x1000, 820x1000 and
  390x844), each scrolled through first so lazily verified images load: all 22 index images
  verified at every width, no horizontal overflow, no broken image, no image status left showing.
  Console errors are the known localhost:3000 CSP requests of a locally served build.
- Score: `repair`, total 7.859. Floors failed: J02, J05, J07, J10, J14. Checks I1-I3, S1-S6 and
  M1-M4 pass. Open required: C-001, C-002, V-001, V-002, V-003, E-001, E-002, E-003, E-004,
  E-005, E-006, E-007, E-009. Open P3: C-003, C-004, V-004, V-005, E-008.
- E-007's wording part (How this is checked said profile "version 1") was caused by this change
  and is fixed in c88f874856; the declaration record's own title, "profile v1", is record data.
- The other findings concern the preview's existing templates and the Museum's record data, which
  the 23 November run accepted on the same templates.

## Owner waiver (28 November 2026)

The owner waived the Museum visual release gate for this registry switch ("waive and ship
today"), relayed by the provenance coordination session. No repair batch was run, and the run
is not accepted: the release carries no "judge-accepted" label. The open findings are follow-up
work, split in the pull request into frontend design items and Museum record-data items; the
record-data items need a new release on the beta.1 registry and come from the provenance side.
