/**
 * @jest-environment node
 */
// The standards exports join a work with the entities that name the same token or object number.
// Under profile V1.3 a `counterparty` identifier names a Counterparty asset, as the toolkit's
// `entityTokens` (v0.7.0) reads it; an earlier record gives the scheme no meaning.
import { identityKeys } from "@/lib/museum/catalogue/standards";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";

function entity(profileVersion: string): OnchainMuseumRecord {
  return {
    profile: {
      profileVersion,
      recordType: "PRV_ENTITY",
      kind: "work",
      body: {
        identifiers: [
          { scheme: "counterparty", value: "RAREPEPE" },
          { scheme: "accession_number", value: "6529NM.2026.010.01" },
        ],
      },
    },
  } as unknown as OnchainMuseumRecord;
}

describe("identityKeys", () => {
  it("keys a V1.3 entity by the Counterparty asset it names", () => {
    expect(identityKeys(entity("PRV_PROFILE_V1.3"))).toEqual([
      "accession_number\u00006529NM.2026.010.01",
      "counterparty\u0000RAREPEPE",
    ]);
  });

  it("gives the counterparty scheme no meaning before V1.3", () => {
    expect(identityKeys(entity("PRV_PROFILE_V1.2"))).toEqual([
      "accession_number\u00006529NM.2026.010.01",
    ]);
  });
});
