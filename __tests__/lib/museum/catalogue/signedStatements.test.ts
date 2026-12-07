/**
 * @jest-environment node
 */
// A signed statement read from its own record, and the browser's check of
// it: the donor's deed of gift, exactly as signed, recovers the donor's
// address; a one-character change does not.
import deed from "@/__tests__/fixtures/museum-signed-statements/deed-of-gift.json";
import { checkSignedStatement } from "@/components/museum/catalogue/signedStatementCheck";
import { signedStatementOf } from "@/lib/museum/catalogue/statements";
import type { RecordProof } from "@/lib/museum/catalogue/types";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";

const DONOR = "0x6DAA633C23615a29471dEaFae351727867E7dAD1";

const proof: RecordProof = {
  subjectId: `0x${"ab".repeat(32)}`,
  recordType: "PRV_DOCUMENT",
  kind: "title_document",
  versionCount: 1,
  version: 1,
  sequence: 600,
  releaseId: 3,
  digest: `0x${"cd".repeat(32)}`,
  cid: null,
  transactionHash: null,
  blockNumber: null,
};

/** A PRV_DOCUMENT whose payload carries the signature block in `body.signature`. */
function documentRecord(
  signature: Record<string, unknown>,
  recordType = "PRV_DOCUMENT"
): OnchainMuseumRecord {
  return {
    subjectId: proof.subjectId,
    recordType,
    profile: {
      profileVersion: "PRV_PROFILE_V1.2",
      recordType,
      kind: "title_document",
      ns: "6529nm",
      localId: "6529NM-DOC-DEED-2026",
      effectiveAt: "2026-11-29T00:00:00Z",
      status: "current",
      revisionReason: null,
      assertionMode: null,
      lang: "en",
      about: [],
      body: { signature },
    },
    text: null,
    label: "Deed of gift",
  } as unknown as OnchainMuseumRecord;
}

describe("signedStatementOf", () => {
  it("reads the deed of gift from body.signature", () => {
    const statement = signedStatementOf(documentRecord(deed), proof, "Deed");
    expect(statement).toEqual({
      title: deed.instrument,
      // The title names the deed; this shape gives no instrument kind.
      instrument: null,
      message: deed.message_utf8,
      signature: deed.signature,
      scheme: "eip191",
      signer: deed.signer_address,
      signerNames: ["social.punk6529.eth", "social.6529.eth"],
      signedOn: "2026-11-29",
      publishedAt: [],
      lots: [
        "6529NM.2026.001",
        "6529NM.2026.002",
        "6529NM.2026.003",
        "6529NM.2026.005",
        "6529NM.2026.007",
      ],
      proof,
    });
  });

  it("keeps the signed text byte for byte, blank lines included", () => {
    const statement = signedStatementOf(documentRecord(deed), proof, "Deed");
    expect(statement?.message).toBe(deed.message_utf8);
    expect(statement?.message.split("\n\n")).toHaveLength(8);
  });

  it("rejects a signature that is not 65 bytes", () => {
    expect(
      signedStatementOf(
        documentRecord({ ...deed, signature: deed.signature.slice(0, -2) }),
        proof,
        "Deed"
      )
    ).toBeNull();
    expect(
      signedStatementOf(
        documentRecord({
          ...deed,
          signature: `${deed.signature.slice(0, -1)}z`,
        }),
        proof,
        "Deed"
      )
    ).toBeNull();
  });

  it("rejects a malformed signer address", () => {
    expect(
      signedStatementOf(
        documentRecord({
          ...deed,
          signer_address: deed.signer_address.slice(0, -1),
        }),
        proof,
        "Deed"
      )
    ).toBeNull();
    expect(
      signedStatementOf(
        documentRecord({ ...deed, signer_address: "social.punk6529.eth" }),
        proof,
        "Deed"
      )
    ).toBeNull();
  });

  it("reads statements only from documents", () => {
    expect(
      signedStatementOf(documentRecord(deed, "PRV_ATTESTATION"), proof, "Deed")
    ).toBeNull();
  });
});

describe("checkSignedStatement", () => {
  const signed = {
    message: deed.message_utf8,
    signature: deed.signature as `0x${string}`,
    signer: deed.signer_address as `0x${string}`,
  };

  it("recovers the donor's address from the deed and reports a match", async () => {
    await expect(checkSignedStatement(signed)).resolves.toEqual({
      kind: "match",
      recovered: DONOR,
    });
  });

  it("compares the recovered address without regard to case", async () => {
    await expect(
      checkSignedStatement({ ...signed, signer: DONOR })
    ).resolves.toMatchObject({ kind: "match" });
  });

  it("reports a mismatch when one character of the text changes", async () => {
    const changed = signed.message.replace("7 works", "8 works");
    expect(changed).not.toBe(signed.message);
    const result = await checkSignedStatement({ ...signed, message: changed });
    expect(result.kind).toBe("mismatch");
    if (result.kind !== "mismatch") return;
    expect(result.recovered.toLowerCase()).not.toBe(signed.signer);
  });

  it("reports a mismatch against a different recorded signer", async () => {
    await expect(
      checkSignedStatement({
        ...signed,
        signer: "0xbecfa2ba5a782d11e1a0e821e8f2e30b6684178c",
      })
    ).resolves.toEqual({ kind: "mismatch", recovered: DONOR });
  });

  it("reports an error for a signature that cannot be recovered", async () => {
    await expect(
      checkSignedStatement({ ...signed, signature: `0x${"00".repeat(65)}` })
    ).resolves.toEqual({ kind: "error" });
  });
});
