# ACVP vectors for SLH-DSA-SHAKE-128s

These fixtures hold NIST ACVP test cases for the SLH-DSA-SHAKE-128s
parameter set. `tests/acvp.rs` checks every case, and the Jest test
`__tests__/lib/e2ee/pq/pq-wasm.test.ts` checks two `sigver.json` cases
against the built module.

Source: [usnistgov/ACVP-Server](https://github.com/usnistgov/ACVP-Server) at
commit `c719d09ba78c58c8a2083f0967c23fafb2e088bc` (1 December 2026). The
downloaded files matched the git blob SHA-1 of that commit:

| Fixture       | Source files under `gen-val/json-files/`                              | Blob SHA-1                                 |
| ------------- | --------------------------------------------------------------------- | ------------------------------------------ |
| `keygen.json` | `SLH-DSA-keyGen-FIPS205/prompt.json`                                  | `61c63ac44f5bc016b7ee72d30ab99df5fce71d53` |
|               | `SLH-DSA-keyGen-FIPS205/expectedResults.json`                         | `cdf0e928821ded5f7886abb00874a12318f63da2` |
| `siggen.json` | `SLH-DSA-sigGen-FIPS205/prompt.json`                                  | `8509e4f99b526e57d3d86fcebf0ba45b2412ff64` |
|               | `SLH-DSA-sigGen-FIPS205/expectedResults.json`                         | `3858421eacd65b5c71d22c57f343aaf6b0adcdda` |
| `sigver.json` | `SLH-DSA-sigVer-FIPS205/prompt.json`                                  | `185b8cba519cabe418998124bc3b1f18dfb6e839` |
|               | `SLH-DSA-sigVer-FIPS205/expectedResults.json`                         | `b076938898379fb81a2ffcd218f681ee6a9f5419` |
|               | `SLH-DSA-sigVer-FIPS205/internalProjection.json` (the `reason` field) | `cb2d817dd92a877f9c5ab4cb9c985d1bef2427f7` |

Each fixture merges the prompt with its expected results and keeps the ACVP
field names and test case IDs (`tcId`). `totalTests` gives the size of the
source group.

| Fixture       | Group (`tgId`) | Kind                          | Kept of total | `tcId` kept                            |
| ------------- | -------------- | ----------------------------- | ------------- | -------------------------------------- |
| `keygen.json` | 2              | keyGen                        | 10 of 10      | 11 to 20                               |
| `siggen.json` | 25             | pure, external, deterministic | 4 of 7        | 214, 215, 219, 220                     |
| `siggen.json` | 61             | pure, external, hedged        | 4 of 7        | 526, 527, 528, 529                     |
| `sigver.json` | 25             | pure, external                | 8 of 14       | 337, 340, 342, 344, 346, 347, 349, 350 |

The sigGen cases include an empty context (219, 527), a 255-byte context
(215, 529) and a 1-byte message (219, 528). The sigVer cases hold one valid
signature (337) and at least one case for each failure reason in the group.
Those cases are a modified R (346), SIGHT (340) or SIGFORS (347, and 349
with an empty context), a modified message (344), and a signature one byte
too large (342) or too small (350). The other cases were left out to keep
the fixtures under 170 KB each.

The pre-hash (HashSLH-DSA) and internal-interface groups are not included:
the module implements pure SLH-DSA only.
