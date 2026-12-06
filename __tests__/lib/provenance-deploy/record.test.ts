/**
 * @jest-environment node
 */
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { REGISTRY_RELEASE } from "@/lib/provenance-deploy/build";
import { formatCoin } from "@/lib/provenance-deploy/format";
import {
  releaseRecord,
  releaseRecordJson,
  type RecordInput,
} from "@/lib/provenance-deploy/record";

const INPUT: RecordInput = {
  chainId: 11155111,
  chainName: "Sepolia",
  registry: "0xD21b24aE64D82685B0752db11Fe6af473999A55C",
  owner: {
    kind: "safe",
    address: "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68",
    owners: ["0xd4957eFe0D658A945D33e2D285D7ef103C3669de"],
    threshold: 1,
    version: "1.4.1",
  },
  salt: "0xf81df43f775e5d5dec885c50fe6aa8e30455bcde11eba1e2896f7fddd5785c08",
  saltPhrase: "6529networkmuseum.sepolia.v1.0.0-beta.3",
  initCodeHash:
    "0xc506ec0fa61efb502a191d8069252927435226715dbb6ca890a0a04ee74fb9b6",
  deployer: "0x26A3f4505145b5E6164260cc868e50ddd9863697",
  transaction:
    "0x19d4e17534d670ed35c82a07f8565282c5cfd99447a95b3a44fd322f2a3e4b26",
  block: 12_271_232n,
  gasUsed: 37_015_619n,
  gasLimit: 40_000_000n,
  check: {
    blockNumber: 12_271_232n,
    codeHash: REGISTRY_RELEASE.runtimeCodeHash,
    codeMatches: true,
    owner: "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68",
    ownerMatches: true,
    pendingOwner: "0x0000000000000000000000000000000000000000",
    noPendingOwner: true,
    interfacesMatch: true,
    ok: true,
  },
  endpoints: ["ethereum-sepolia-rpc.publicnode.com"],
  secondCheck: null,
  writtenAt: new Date("2026-12-06T12:00:00Z"),
};

/** The fields these tests read from a release record. */
interface RecordShape {
  readonly $comment: string;
  readonly chainId: number;
  readonly registry: string;
  readonly contract: Readonly<Record<string, unknown>>;
  readonly owner: { readonly kind: string };
  readonly deployment: {
    readonly block: number | null;
    readonly gasUsed: number | null;
    readonly secondCheck: {
      readonly stepThreeMet: boolean;
      readonly statement: string;
    };
  };
}

describe("releaseRecord", () => {
  it("keeps the fields of the contract repository's release records", () => {
    const record = releaseRecord(INPUT) as unknown as RecordShape;
    expect(record.chainId).toBe(11155111);
    expect(record.registry).toBe(INPUT.registry);
    expect(record.contract).toEqual({
      release: "v1.0.0-beta.3",
      repository: "6529-Collections/6529-provenance",
      tagCommit: "943a3e7bc147556fdbb7798870a70083d8d857b6",
      runtimeCodeHash:
        "0x8db79d74b0818f766048928187d7d186a7688f0e1c3494bc6db122830207b958",
      runtimeBytes: 23573,
      creationCodeHash:
        "0x8122d59ae0291703e9dedcd72b949a77145bc68e56cad8e16f5f69a8344441ed",
      creationBytes: 24014,
      interfaceId: "0xbaf53c64",
    });
    expect(record.deployment.block).toBe(12_271_232);
    expect(record.deployment.gasUsed).toBe(37_015_619);
    expect(record.deployment.secondCheck).toEqual({
      stepThreeMet: false,
      statement: "No second person recomputed the values.",
    });
    expect(record.owner.kind).toBe("Safe");
    expect(record.$comment).toContain("2026-12-06");
  });

  it("writes two-space JSON with a final newline", () => {
    const json = releaseRecordJson({
      ...INPUT,
      secondCheck: "Ana, own laptop",
    });
    expect(json.endsWith("}\n")).toBe(true);
    expect(JSON.parse(json).deployment.secondCheck).toEqual({
      stepThreeMet: true,
      statement: "Ana, own laptop",
    });
  });
});

describe("formatCoin", () => {
  it("rounds a cost up and a balance down to six decimals", () => {
    expect(formatCoin(DEFAULT_LOCALE, 1n, "up")).toBe("0.000001");
    expect(formatCoin(DEFAULT_LOCALE, 1n, "down")).toBe("0");
    expect(formatCoin(DEFAULT_LOCALE, 1_234_567_890_000_000_000n, "down")).toBe(
      "1.234567"
    );
    expect(formatCoin(DEFAULT_LOCALE, 12_000n * 10n ** 18n, "up")).toBe(
      "12,000"
    );
  });
});
