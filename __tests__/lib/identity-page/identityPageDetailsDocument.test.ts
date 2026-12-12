import {
  decodeProfileDoc,
  matchesCid,
  PROFILE_DOC_KEYS,
} from "@/lib/chain-identity/profileDoc";
import {
  gatewayAnswer,
  IDENTITY_PAGE_FIXTURE as fixture,
  NORTH_DETAILS,
} from "../../../tests/support/identityPageGateway";

/**
 * The identity page sandbox's details document for northlight, a made-up
 * identity: the page's own reader reads it, and it says what 6529.io and
 * the validator app show for northlight.
 */
describe("northlight's details document in the identity page sandbox", () => {
  const north = fixture.northlight;

  it("is a document the page's reader reads, at the CID the chain names", () => {
    expect(matchesCid(NORTH_DETAILS.bytes, NORTH_DETAILS.cid)).toBe(true);
    const doc = decodeProfileDoc(NORTH_DETAILS.bytes);
    expect(doc).not.toBeNull();
    expect(doc?.principal.toLowerCase()).toBe(north.principalId.toLowerCase());
    expect(doc?.version).toBe(1);
  });

  it("holds the About, website, classification and banner colours shown elsewhere, and no name or picture", () => {
    const fields = decodeProfileDoc(NORTH_DETAILS.bytes)?.fields;
    expect(fields?.get(PROFILE_DOC_KEYS.bio)).toBe(
      "Collecting since 2021. Mostly Memes, some generative art."
    );
    expect(fields?.get(PROFILE_DOC_KEYS.website)).toBe(
      "https://northlight.example"
    );
    expect(fields?.get(PROFILE_DOC_KEYS.classification)).toBe("PSEUDONYM");
    expect(fields?.get(PROFILE_DOC_KEYS.banner1)).toBe("#1f3a8a");
    expect(fields?.get(PROFILE_DOC_KEYS.banner2)).toBe("#0f766e");
    expect(fields?.has(PROFILE_DOC_KEYS.displayName)).toBe(false);
    expect(fields?.has(PROFILE_DOC_KEYS.avatar)).toBe(false);
  });

  it("is named on northlight's identity, updated at or after height 212", () => {
    const identity = gatewayAnswer(
      `/v1/identities/by-wallet/${north.primary.toLowerCase()}`
    ) as {
      readonly profile: {
        readonly docCid: string;
        readonly version: number;
        readonly updatedHeight: number;
      } | null;
    };
    expect(identity.profile?.docCid).toBe(NORTH_DETAILS.cid);
    expect(identity.profile?.version).toBe(1);
    expect(identity.profile?.updatedHeight).toBeGreaterThanOrEqual(212);
  });
});
