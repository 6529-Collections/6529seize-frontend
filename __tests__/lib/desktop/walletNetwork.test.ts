import { EN_US_ROOT_MESSAGES } from "@/i18n/messages/en-US";
import networkMessages from "@/i18n/messages/browserWalletNetwork.en-US.json";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256, type Hex } from "viem";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import {
  buildNetworkVectors,
  hexTextSettleLane,
  NETWORK_SETTLE_LANE_VECTORS,
  NETWORK_VECTOR_ID,
  NETWORK_VECTOR_NOW,
  NETWORK_VECTOR_WALLET,
  type NetworkVector,
} from "@/__tests__/fixtures/desktop-wallet-network/vectors";
import {
  DELEGATION_USE_CASES,
  PRIMARY_ADDRESS_USE_CASE,
  SUB_DELEGATION_USE_CASE,
  SUPPORTED_COLLECTIONS,
} from "@/components/delegation/delegation-constants";
import {
  domainSeparator,
  type Eip712Domain,
  hashStruct,
  typedDataDigest,
} from "@/lib/chain/codec/eip712";
import { primaryStruct } from "@/lib/chain/codec/envelope";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { PTDH_PARAMS } from "@/lib/chain/codec/rules";
import type { CeType } from "@/lib/chain/codec/schema";
import { controlCancel } from "@/lib/chain-identity/identityOps";
import { sessionOpsFor } from "@/lib/chain-identity/session";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { ptdhGrantRequest } from "@/lib/chain-ptdh/ops";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import { parseWalletRequest } from "@/lib/desktop/wallet-forwarding";
import { walletBridgeSignsNetwork } from "@/lib/desktop/wallet-network/capability";
import { NETWORK_PROXY_TDH } from "@/lib/desktop/wallet-network/checkProxyTdh";
import {
  NETWORK_SETTLE_LANES,
  networkSettleLane,
} from "@/lib/desktop/wallet-network/rules";
import {
  canonicalNetworkJson,
  NETWORK_DELEGATION,
  NETWORK_GRANT_OPS,
  NETWORK_OPERATION_LANES,
  NETWORK_OPERATIONS,
  networkOperationTypes,
  walletNetworkHash,
} from "@/lib/desktop/wallet-network/table";
import { canonicalJson } from "@/lib/desktop/wallet-transactions/hash";
import { describeWalletRequest } from "@/lib/desktop/walletRequestDescribe";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

const FIXTURES = path.join(__dirname, "../../fixtures/desktop-wallet-network");
const TABLE_FIXTURE = path.join(FIXTURES, "website-network.json");
const VECTORS_FIXTURE = path.join(FIXTURES, "website-network-vectors.json");
/** Set to rewrite the JSON fixtures from the sources (then review the diff). */
const UPDATE = process.env["UPDATE_DESKTOP_TX_FIXTURES"] === "1";

function readFixture(file: string, expected: unknown): unknown {
  if (UPDATE) writeFileSync(file, `${JSON.stringify(expected, null, 2)}\n`);
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

const ORIGIN = "http://localhost:6529";

beforeEach(() => {
  setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID });
});

afterAll(() => {
  setTestPublicEnv({});
});

function describeVector(vector: NetworkVector, now = NETWORK_VECTOR_NOW) {
  const parsed = parseWalletRequest(
    {
      method: vector.method,
      params: [...vector.params],
      address: NETWORK_VECTOR_WALLET,
      chainId: 1,
    },
    [1, 11_155_111]
  );
  if (!parsed.ok) throw new Error(`${vector.name}: ${parsed.problem}`);
  return describeWalletRequest(parsed.value, ORIGIN, now);
}

const vectors = buildNetworkVectors();

describe("6529 Network vectors", () => {
  it.each(vectors.map((vector) => [vector.name, vector] as const))(
    "%s",
    (_name, vector) => {
      const described = describeVector(vector);
      if (!vector.expect.ok) {
        expect(described).toEqual({
          ok: false,
          refusal: vector.expect.problem,
        });
        return;
      }
      if (!described.ok) throw new Error(described.refusal);
      const { value } = described;
      if (value.kind === "message") {
        expect(value.format).toBe(vector.expect.title);
        expect(value.payloadHash).toBeNull();
        return;
      }
      if (value.kind === "typedData") {
        // The post-quantum enrolment of encrypted chats (D258(b)).
        expect(value.schema).toBe(vector.expect.title);
        return;
      }
      if (value.kind !== "network") throw new Error(value.kind);
      expect(value.network.title).toBe(vector.expect.title);
    }
  );

  it("have unique names and cover every operation", () => {
    const names = vectors.map((vector) => vector.name);
    expect(new Set(names).size).toBe(names.length);
    const accepted = new Set(
      vectors.flatMap((vector) => {
        if (!vector.expect.ok || vector.method !== "eth_signTypedData_v4") {
          return [];
        }
        return [JSON.parse(vector.params[1]).primaryType as string];
      })
    );
    for (const operation of [
      ...NETWORK_OPERATIONS,
      "ProfileDocument",
      "PqEnrolment",
    ]) {
      expect(accepted).toContain(operation);
    }
  });

  it("matches the shared JSON vectors", () => {
    const shared = {
      wallet: NETWORK_VECTOR_WALLET,
      networkId: NETWORK_VECTOR_ID,
      now: NETWORK_VECTOR_NOW,
      vectors,
      settleLanes: NETWORK_SETTLE_LANE_VECTORS,
    };
    expect(readFixture(VECTORS_FIXTURE, shared)).toEqual(
      JSON.parse(JSON.stringify(shared))
    );
  });
});

/** A value of signed typed data as the codec reads it: integers as bigints. */
function codecValue(type: CeType, value: unknown): unknown {
  switch (type.kind) {
    case "uint":
    case "int":
      return BigInt(value as string);
    case "list":
    case "set":
      return (value as readonly unknown[]).map((item) =>
        codecValue(type.item, item)
      );
    case "optional":
      return codecValue(type.inner, value);
    case "struct": {
      const object = value as Readonly<Record<string, unknown>>;
      return Object.fromEntries(
        type.fields.map(([name, field]) => [
          name,
          codecValue(field, object[name]),
        ])
      );
    }
    default:
      return value;
  }
}

describe("the Transactions page's signatures of the same operations", () => {
  // The Transactions page signs a permission given or ended, and a waiting
  // change stopped, with its own encodings (SIGNED_OPS): each must write
  // the digest of every shared vector 6529 Desktop accepts for it.
  it.each(["CAPABILITY_GRANT", "CAPABILITY_REVOKE", "POLICY_CANCEL"] as const)(
    "%s writes the shared vectors' digests",
    (name) => {
      const { codec } = SIGNED_OPS[name];
      const primary = primaryStruct(codec);
      const shared = vectors.flatMap((vector) => {
        if (!vector.expect.ok || vector.method !== "eth_signTypedData_v4") {
          return [];
        }
        const typed = JSON.parse(vector.params[1]) as {
          readonly primaryType: string;
          readonly domain: Eip712Domain;
          readonly message: unknown;
        };
        return typed.primaryType === codec.primaryType
          ? [{ name: vector.name, digest: vector.digest, typed }]
          : [];
      });
      expect(shared.length).toBeGreaterThan(0);
      for (const { name: vectorName, digest, typed } of shared) {
        const written = typedDataDigest(
          domainSeparator(typed.domain),
          hashStruct(primary, codecValue(primary, typed.message))
        );
        expect([vectorName, written]).toEqual([vectorName, digest]);
      }
    }
  );
});

describe("6529 Network signatures", () => {
  const vector = (name: string) => {
    const found = vectors.find((item) => item.name === name);
    if (!found) throw new Error(name);
    return found;
  };

  it("are refused without this build's network id", () => {
    setTestPublicEnv({});
    expect(describeVector(vector("handle-claim"))).toEqual({
      ok: false,
      refusal: "unknown-typed-data",
    });
  });

  it("refuses a header that starts far ahead of the page's clock", () => {
    const early = NETWORK_VECTOR_NOW - 30 * 60_000;
    expect(describeVector(vector("handle-claim"), early)).toEqual({
      ok: false,
      refusal: "network-rule",
    });
  });

  it("describes the identity, fee, validity and every field", () => {
    const described = describeVector(vector("vote-set"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    const { network, details } = described.value;
    expect(network).toMatchObject({
      operation: "VoteSet",
      principal: `0x${"11".repeat(32)}`,
      maxFee: 2_250_000_000_000_000n,
      expiresAtMs: 1_800_003_600_000n,
      grant: null,
      summary: {
        amount: "1000",
        entry: `0x${"e1".repeat(32)}`,
        decision: `0x${"d1".repeat(32)}`,
      },
    });
    expect(details.map((detail) => detail.label)).toEqual(
      expect.arrayContaining([
        "header.tipPerRU",
        "header.maxFee",
        "body.amount",
      ])
    );
  });

  it("lists every signed field of a grant's budgets", () => {
    const described = describeVector(vector("capability-grant"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    const { details } = described.value;
    expect(details.some((detail) => detail.value.includes("[object"))).toBe(
      false
    );
    expect(details).toEqual(
      expect.arrayContaining([
        { label: "body.budgets.0.limit", value: "576460752303423488" },
        {
          label: "body.budgets.2.assetId",
          value:
            "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e",
        },
      ])
    );
  });

  it("keeps the individual rating limits from the grant as exact integers", () => {
    const grant = vector("capability-grant");
    const payload = JSON.parse(grant.params[1]) as {
      message: {
        body: { budgets: [{ limit: string }, { limit: string }, unknown] };
      };
    };
    const [rep, nic] = payload.message.body.budgets;
    rep.limit = "9007199254740993";
    nic.limit = "42000";
    const described = describeVector({
      ...grant,
      params: [grant.params[0], JSON.stringify(payload)],
    });
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network.grant).toMatchObject({
      repBudget: 9_007_199_254_740_993n,
      nicBudget: 42_000n,
    });
  });

  it("states what a session-key grant allows", () => {
    const described = describeVector(vector("capability-grant"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network.grant).toEqual({
      ops: [0x0102, 0x0606, 0x0608, 0x0701],
      expiresAtMs: 1_800_000_000_000n + 30n * 86_400_000n,
      repBudget: 576_460_752_303_423_488n,
      nicBudget: 576_460_752_303_423_488n,
      feeBudget: 900_000_000_000_000_000n,
      feeAsset:
        "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e",
    });
  });

  it("describes a settle: the decision, its result, the entries and the fee, for no identity", () => {
    const described = describeVector(vector("settlement-request"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    const { network, details } = described.value;
    expect(network).toEqual({
      operation: "SettlementRequest",
      title: "SettlementRequest",
      summary: {
        decision: `0x${"db".repeat(32)}`,
        result: "3",
        entries: "27",
      },
      principal: null,
      maxFee: 2_250_000_000_000_000n,
      expiresAtMs: 1_800_000_600_000n,
      grant: null,
      recipient: null,
      joining: null,
      delegation: null,
      wave: null,
      decisionAdmin: null,
      proxyTdh: null,
    });
    expect(details).toEqual(
      expect.arrayContaining([
        { label: "header.nonceLane", value: "4" },
        { label: "body.occurrence", value: "2" },
        { label: "body.maxEntries", value: "27" },
      ])
    );
  });

  it("describes a transfer: the exact amount and the identity it goes to, paid by the wallet", () => {
    const described = describeVector(vector("balance-transfer"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    const { network, details } = described.value;
    expect(network).toEqual({
      operation: "BalanceTransfer",
      title: "BalanceTransfer",
      summary: {
        tokens: "25000000000000000000",
        recipient: `0x${"11".repeat(32)}`,
      },
      principal: null,
      maxFee: 2_250_000_000_000_000n,
      expiresAtMs: 1_800_003_600_000n,
      grant: null,
      recipient: `0x${"11".repeat(32)}`,
      joining: null,
      delegation: null,
      wave: null,
      decisionAdmin: null,
      proxyTdh: null,
    });
    expect(details).toEqual(
      expect.arrayContaining([
        { label: "header.nonceLane", value: "0" },
        { label: "body.recipientKind", value: "1" },
        { label: "body.amount", value: "25000000000000000000" },
      ])
    );
  });

  it("describes a wallet leaving: the wallet itself, for its identity", () => {
    const described = describeVector(vector("identity-remove"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "IdentityRemove",
      title: "IdentityRemove",
      summary: { wallet: NETWORK_VECTOR_WALLET.toLowerCase() },
      principal: `0x${"11".repeat(32)}`,
      recipient: null,
    });
    // Never another wallet of the identity.
    expect(describeVector(vector("identity-remove-other-wallet"))).toEqual({
      ok: false,
      refusal: "network-rule",
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({ IdentityRemove: 0 });
  });

  it("describes the first signature of a join: the wallet it adds, on lane 1", () => {
    const described = describeVector(vector("identity-join"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "IdentityJoin",
      title: "IdentityJoin",
      summary: { wallet: "0x4444444444444444444444444444444444444444" },
      principal: `0x${"11".repeat(32)}`,
      joining: "0x4444444444444444444444444444444444444444",
      recipient: null,
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({ IdentityJoin: 1 });
    // The joining wallet's own signature is not forwarded.
    expect(describeVector(vector("identity-join-joiner-signature"))).toEqual({
      ok: false,
      refusal: "wrong-wallet",
    });
  });

  it("describes a wave settings change: the wave, its groups as signed and the new document, on lane 0", () => {
    const described = describeVector(vector("wave-policy-replace"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "WavePolicyReplace",
      title: "WavePolicyReplace",
      summary: { wave: `0x${"05".repeat(32)}` },
      principal: `0x${"11".repeat(32)}`,
      wave: {
        waveId: `0x${"05".repeat(32)}`,
        expectedVersion: 1,
        readGroup: { groupId: `0x${"00".repeat(32)}`, version: 0 },
        postGroup: { groupId: `0x${"00".repeat(32)}`, version: 0 },
        adminGroup: { groupId: `0x${"41".repeat(32)}`, version: 0 },
        metadataCid: `0x01551220${"e5".repeat(32)}`,
      },
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({ WavePolicyReplace: 0 });
    // Never a decision's scope, a new controller or a decision config.
    for (const name of [
      "wave-policy-replace-decision-scope",
      "wave-policy-replace-new-controller",
      "wave-policy-replace-decision-rolling",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("describes the cancel of a waiting change: kind 4, the change, for the identity, on lane 0", () => {
    const described = describeVector(vector("policy-cancel"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "PolicyCancel",
      title: "PolicyCancel",
      summary: { change: `0x${"c4".repeat(32)}` },
      principal: `0x${"11".repeat(32)}`,
      recipient: null,
      wave: null,
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({ PolicyCancel: 0 });
    // Only kind 4, only a change with an id, only for an identity.
    for (const name of [
      "policy-cancel-kind-1",
      "policy-cancel-kind-2",
      "policy-cancel-kind-3",
      "policy-cancel-zero-proposal",
      "policy-cancel-no-identity",
      "policy-cancel-join-lane-1",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("refuses a cancel whose change id is zero, which the identity page never drafts", () => {
    const zero = vector("policy-cancel-zero-proposal");
    const body = (
      JSON.parse(zero.params[1]) as {
        message: { body: Record<string, string> };
      }
    ).message.body;
    expect(body).toEqual({ kind: "4", proposalId: `0x${"00".repeat(32)}` });
    expect(describeVector(zero)).toEqual({
      ok: false,
      refusal: "network-rule",
    });
    expect(() =>
      controlCancel(
        `0x${"11".repeat(32)}`,
        NETWORK_VECTOR_WALLET,
        `0x${"00".repeat(32)}`
      )
    ).toThrow(RangeError);
  });

  it("describes a decision's pause: the decision, its version and a start equal to the expiry, on lane 0", () => {
    const described = describeVector(vector("wave-pause-set"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "WavePauseSet",
      title: "WavePauseSet",
      summary: { decision: `0x${"da".repeat(32)}`, start: "1800000220000" },
      principal: `0x${"11".repeat(32)}`,
      expiresAtMs: 1_800_000_220_000n,
      wave: null,
      decisionAdmin: {
        action: "pause",
        decisionId: `0x${"da".repeat(32)}`,
        expectedConfigVersion: 4,
        start: 1_800_000_220_000n,
      },
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({ WavePauseSet: 0 });
    // Only a new pause with no end, reason OTHER, starting at its expiry.
    for (const name of [
      "wave-pause-set-change",
      "wave-pause-set-with-end",
      "wave-pause-set-reason-holiday",
      "wave-pause-set-valid-after-start",
      "wave-pause-set-valid-before-start",
      "wave-pause-set-no-identity",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("describes a resume and an archive: the decision, the pause or the version, on lane 0", () => {
    const resume = describeVector(vector("wave-pause-remove-later-version"));
    const archive = describeVector(vector("decision-archive"));
    if (
      !resume.ok ||
      resume.value.kind !== "network" ||
      !archive.ok ||
      archive.value.kind !== "network"
    ) {
      throw new Error("not a network signature");
    }
    expect(resume.value.network).toMatchObject({
      operation: "WavePauseRemove",
      summary: { decision: `0x${"da".repeat(32)}`, pause: "9" },
      decisionAdmin: {
        action: "resume",
        decisionId: `0x${"da".repeat(32)}`,
        pauseId: 9,
        pauseVersion: 3,
      },
    });
    expect(archive.value.network).toMatchObject({
      operation: "DecisionArchive",
      summary: { decision: `0x${"da".repeat(32)}` },
      decisionAdmin: {
        action: "archive",
        decisionId: `0x${"da".repeat(32)}`,
        expectedConfigVersion: 4,
      },
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({
      WavePauseRemove: 0,
      DecisionArchive: 0,
    });
    for (const name of [
      "wave-pause-remove-pause-zero",
      "wave-pause-remove-version-zero",
      "wave-pause-remove-join-lane-1",
      "decision-archive-disposition-2",
      "decision-archive-config-version-zero",
      "decision-archive-safety-lane-8",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("describes making and changing a group: for the identity, on lane 0", () => {
    const made = describeVector(vector("group-create"));
    if (!made.ok || made.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(made.value.network).toMatchObject({
      operation: "GroupCreate",
      title: "GroupCreate",
      summary: {},
      principal: `0x${"11".repeat(32)}`,
      recipient: null,
      wave: null,
    });
    const changed = describeVector(vector("group-replace"));
    if (!changed.ok || changed.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(changed.value.network).toMatchObject({
      operation: "GroupReplace",
      title: "GroupReplace",
      summary: { group: `0x${"6a".repeat(32)}` },
      principal: `0x${"11".repeat(32)}`,
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({
      GroupCreate: 0,
      GroupReplace: 0,
    });
    // Never a controller other than the signer's identity, a group that
    // admits everyone, or a list entry that isn't a wallet.
    for (const name of [
      "group-create-controller",
      "group-create-no-limits",
      "group-create-identity-listed",
      "group-replace-new-controller",
      "group-replace-no-limits",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("signs a group's sets in the encoded order groupOps writes", () => {
    const body = (
      JSON.parse(vector("group-create").params[1]) as {
        message: {
          body: {
            clauses: { metric: string }[];
            includes: { kind: string; value: string }[];
          };
        };
      }
    ).message.body;
    expect(body.clauses.map((clause) => clause.metric)).toEqual([
      "1",
      "2",
      "3",
    ]);
    const listed = body.includes.map((member) => member.value);
    expect(listed).toEqual([...listed].sort());
    expect(body.includes.every((member) => member.kind === "2")).toBe(true);
  });

  it("describes a disqualification: one entry of a wave, for the identity, on lane 0", () => {
    const described = describeVector(vector("moderation-decide"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "ModerationDecide",
      title: "ModerationDecide",
      summary: { entry: `0x${"e1".repeat(32)}`, wave: `0x${"05".repeat(32)}` },
      principal: `0x${"11".repeat(32)}`,
      wave: null,
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({ ModerationDecide: 0 });
    for (const name of [
      "moderation-decide-action-2",
      "moderation-decide-two-entries",
      "moderation-decide-until",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("describes a new wave: for the identity, its groups following their latest version, on lane 0", () => {
    const described = describeVector(vector("wave-create"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "WaveCreate",
      title: "WaveCreate",
      summary: {},
      principal: `0x${"11".repeat(32)}`,
      wave: null,
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({ WaveCreate: 0 });
    for (const name of [
      "wave-create-controller",
      "wave-create-pinned-group",
      "wave-create-dag-pb-document",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("has the page's sentence for every accepted vector", () => {
    const messages: Readonly<Record<string, string>> = networkMessages;
    for (const item of vectors) {
      if (!item.expect.ok || item.method !== "eth_signTypedData_v4") {
        continue;
      }
      const described = describeVector(item);
      if (!described.ok) throw new Error(described.refusal);
      if (described.value.kind === "typedData") {
        expect(EN_US_ROOT_MESSAGES).toHaveProperty([
          `browserConnector.wallet.schema.${item.expect.title}`,
        ]);
        continue;
      }
      expect(messages).toHaveProperty([
        `browserConnector.network.title.${item.expect.title}`,
      ]);
    }
  });

  it("describes a proxy TDH grant: its holders, amounts, scope and end day, for the identity, on lane 0", () => {
    const described = describeVector(vector("ptdh-grant-many"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "PtdhGrant",
      title: "PtdhGrant.many",
      summary: { holders: "3" },
      principal: `0x${"11".repeat(32)}`,
      recipient: null,
      proxyTdh: {
        kind: "grant",
        holders: [
          { kind: "identity", id: `0x${"22".repeat(32)}`, amount: 100n },
          { kind: "wallet", id: `0x${"44".repeat(20)}`, amount: 200n },
          { kind: "identity", id: `0x${"33".repeat(32)}`, amount: 300n },
        ],
        scope: {
          flags: 2,
          categories: [repCategoryId("Art"), repCategoryId("Music")].sort(),
          repWaves: [],
          waves: [],
          decisions: [],
        },
        endDay: Math.floor(NETWORK_VECTOR_NOW / 86_400_000) + 30,
      },
    });
    const one = describeVector(vector("ptdh-grant"));
    if (!one.ok || one.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(one.value.network).toMatchObject({
      title: "PtdhGrant.identity",
      summary: { amount: "1000", holder: `0x${"22".repeat(32)}` },
    });
    expect(NETWORK_OPERATION_LANES).toMatchObject({
      PtdhGrant: 0,
      PtdhRevoke: 0,
      PtdhEndSet: 0,
      PtdhRate: 0,
    });
    for (const name of [
      "ptdh-grant-no-identity",
      "ptdh-grant-join-lane-1",
      "ptdh-grant-holder-is-the-grantor",
      "ptdh-grant-holder-is-the-signing-wallet",
      "ptdh-grant-scope-everything-and-a-wave",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("describes the end of proxy TDH grants: for an identity, or for a wallet that holds them on its own", () => {
    const ended = describeVector(vector("ptdh-revoke"));
    if (!ended.ok || ended.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(ended.value.network).toMatchObject({
      operation: "PtdhRevoke",
      title: "PtdhRevoke",
      summary: { grants: "2" },
      principal: `0x${"11".repeat(32)}`,
      proxyTdh: {
        kind: "end",
        grantIds: [`0x${"9a".repeat(32)}`, `0x${"9b".repeat(32)}`],
      },
    });
    const own = describeVector(vector("ptdh-revoke-held-by-wallet"));
    if (!own.ok || own.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(own.value.network).toMatchObject({
      title: "PtdhRevoke.one",
      summary: { grant: `0x${"9a".repeat(32)}` },
      principal: null,
      proxyTdh: { kind: "end", grantIds: [`0x${"9a".repeat(32)}`] },
    });
  });

  it("refuses a grant whose end day has come or is past the latest, by the page's clock", () => {
    for (const name of [
      "ptdh-grant-ends-today",
      "ptdh-grant-ends-in-367-days",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
    // 6529 Desktop has no clock: it takes both (the vectors' host verdict).
    for (const name of [
      "ptdh-grant-ends-today",
      "ptdh-grant-ends-in-367-days",
    ]) {
      expect(vector(name).host).toEqual({
        ok: true,
        title: "PtdhGrant.identity",
      });
    }
  });

  it("keeps proxy TDH's limits at the rule set's and the drafting code's", () => {
    expect(NETWORK_PROXY_TDH).toMatchObject({
      maxHolders: PTDH_PARAMS.MAX_GRANTEES_PER_TX,
      maxScopeItems: PTDH_PARAMS.MAX_SCOPE_ITEMS,
      maxGrantIds: PTDH_PARAMS.MAX_REVOKES_PER_TX,
      minAmount: PTDH_PARAMS.MIN_GRANT_AMOUNT,
    });
    // The drafting code's own cap once a holder is a wallet: 18 holders.
    const wallet = NETWORK_VECTOR_WALLET.toLowerCase() as Hex;
    const tdhDay = Math.floor(NETWORK_VECTOR_NOW / 86_400_000);
    const grant = (identities: number) =>
      ptdhGrantRequest(
        {
          principal: `0x${"11".repeat(32)}`,
          signer: { kind: "wallet", address: wallet },
        },
        {
          scope: {
            flags: 1,
            categories: [],
            repWaves: [],
            waves: [],
            decisions: [],
          },
          endDay: tdhDay + 30,
          tdhDay,
          grantees: [
            ...Array.from({ length: identities }, (_, index) => ({
              kind: "identity" as const,
              principalId: `0x${(0x30 + index).toString(16).repeat(32)}` as Hex,
              wallet: null,
            })),
            {
              kind: "wallet",
              principalId: null,
              wallet: `0x${"44".repeat(20)}`,
            },
          ],
          amounts: [1n],
          grantorWallets: [wallet],
        }
      );
    const most = NETWORK_PROXY_TDH.maxHoldersWithWallets;
    // Identities beside the one wallet holder.
    expect(() => grant(most - 1)).not.toThrow();
    expect(() => grant(most)).toThrow();
  });

  it("describes a delegation: delegate, collection, use case, tokens and expiry", () => {
    const described = describeVector(vector("delegation-set-wallet-one-token"));
    if (!described.ok || described.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(described.value.network).toMatchObject({
      operation: "DelegationSet",
      title: "DelegationSet.wallet",
      principal: null,
      delegation: {
        delegate: "0x4444444444444444444444444444444444444444",
        collection: "0x0c58ef43ff3032005e472cb5709f8908acb00205",
        useCase: 5,
        tokenId: 0n,
        highImpact: false,
      },
    });
    const identity = describeVector(vector("delegation-set-identity"));
    if (!identity.ok || identity.value.kind !== "network") {
      throw new Error("not a network signature");
    }
    expect(identity.value.network.delegation).toMatchObject({
      useCase: 2,
      tokenId: null,
      expiry: 0n,
      highImpact: true,
    });
  });

  it("offers the Delegation Center's own collections and use cases", () => {
    expect([...NETWORK_DELEGATION.collections].sort()).toEqual(
      SUPPORTED_COLLECTIONS.map((item) => item.contract.toLowerCase()).sort()
    );
    expect([...NETWORK_DELEGATION.useCases].sort((a, b) => a - b)).toEqual(
      [
        ...DELEGATION_USE_CASES,
        PRIMARY_ADDRESS_USE_CASE,
        SUB_DELEGATION_USE_CASE,
      ]
        .map((item) => item.use_case)
        .sort((a, b) => a - b)
    );
  });

  it("refuses a delegation whose expiry has passed by the page's clock", () => {
    expect(describeVector(vector("delegation-set-expired"))).toEqual({
      ok: false,
      refusal: "network-rule",
    });
  });

  it("pins a transfer to lane 0 and to the wallet's own account", () => {
    expect(NETWORK_OPERATION_LANES).toMatchObject({ BalanceTransfer: 0 });
    for (const name of [
      "balance-transfer-join-lane-1",
      "balance-transfer-settle-lane-4",
      "balance-transfer-safety-lane-8",
      "balance-transfer-from-identity",
    ]) {
      expect(describeVector(vector(name))).toEqual({
        ok: false,
        refusal: "network-rule",
      });
    }
  });

  it("refuses a settle on any lane but its decision's, before the wallet is asked", () => {
    const settle = vector("settlement-request");
    const payload = JSON.parse(settle.params[1]) as {
      message: { header: Record<string, unknown> };
    };
    for (let lane = 0; lane <= 15; lane += 1) {
      payload.message.header["nonceLane"] = lane;
      const described = describeVector({
        ...settle,
        params: [settle.params[0], JSON.stringify(payload)],
      });
      expect(described.ok).toBe(lane === 4);
    }
  });

  it("refuses a drip message with content attached", () => {
    const drip = vector("fee-drip");
    const parsed = parseWalletRequest(
      {
        method: "personal_sign",
        params: [...drip.params],
        address: NETWORK_VECTOR_WALLET,
        chainId: 1,
        context: '{"v":1}',
      },
      [1]
    );
    if (!parsed.ok) throw new Error(parsed.problem);
    expect(describeWalletRequest(parsed.value, ORIGIN)).toEqual({
      ok: false,
      refusal: "context-mismatch",
    });
  });
});

describe("the settle nonce lane", () => {
  it.each(NETWORK_SETTLE_LANE_VECTORS.map((row) => [row.decisionId, row]))(
    "%s settles on its pinned lane",
    (_id, row) => {
      expect(networkSettleLane(row.decisionId)).toBe(row.lane);
      // Upper-case hex is the same bytes, so the same lane.
      expect(
        networkSettleLane(`0x${row.decisionId.slice(2).toUpperCase()}`)
      ).toBe(row.lane);
    }
  );

  it("hashes the id's bytes: the rows catch a client that hashes its text", () => {
    const rows = NETWORK_SETTLE_LANE_VECTORS;
    for (const row of rows) {
      expect(hexTextSettleLane(row.decisionId)).toBe(row.hexTextLane);
    }
    expect(rows.some((row) => row.hexTextLane !== row.lane)).toBe(true);
  });

  it("uses every lane of the set, and only the set", () => {
    expect([...NETWORK_SETTLE_LANES]).toEqual([1, 4, 5, 6, 7]);
    expect(new Set(NETWORK_SETTLE_LANE_VECTORS.map((row) => row.lane))).toEqual(
      new Set(NETWORK_SETTLE_LANES)
    );
  });
});

describe("6529 Network table", () => {
  it("lets a session key's grant list every operation the website grants it", () => {
    expect([...NETWORK_GRANT_OPS]).toEqual(sessionOpsFor([0x0606, 0x0608]));
  });

  it("uses the website's own pinned types", () => {
    for (const operation of NETWORK_OPERATIONS) {
      expect(networkOperationTypes(operation)).toEqual(pinnedTypes(operation));
    }
    // Forwarded from rc.6: the transfer, leaving, a join's first signature,
    // delegations, a moved wave's settings and the cancel of a waiting
    // change; from rc.7 a decision's pause, resume and archive; each with
    // its pinned types.
    for (const operation of [
      "BalanceTransfer",
      "IdentityRemove",
      "IdentityJoin",
      "DelegationSet",
      "DelegationRevoke",
      "WavePolicyReplace",
      "PolicyCancel",
      "WavePauseSet",
      "WavePauseRemove",
      "DecisionArchive",
      "GroupCreate",
      "GroupReplace",
      "ModerationDecide",
      "WaveCreate",
      // Proxy TDH: a grant (with GrantScope and PtdhGrantee) and an end.
      "PtdhGrant",
      "PtdhRevoke",
      "PtdhRate",
      "PtdhEndSet",
    ]) {
      expect(networkOperationTypes(operation)).toEqual(pinnedTypes(operation));
      expect(networkOperationTypes(operation)).not.toBeNull();
    }
    // Pinned on this site but not forwarded: opening a decision with a
    // deposit, and creating a poll.
    for (const operation of ["DecisionOpen", "PollCreate"]) {
      expect(pinnedTypes(operation)).not.toBeNull();
      expect(networkOperationTypes(operation)).toBeNull();
    }
  });

  it("matches the shared table and its hash", () => {
    const shared = {
      sha256: walletNetworkHash(NETWORK_VECTOR_ID),
      canonical: JSON.parse(canonicalNetworkJson(NETWORK_VECTOR_ID)),
    };
    expect(readFixture(TABLE_FIXTURE, shared)).toEqual(shared);
  });

  it("matches the Desktop table and preserves the hashes of earlier releases", () => {
    // The hash 6529 Desktop reports as networkSignatures for this table.
    expect(walletNetworkHash(NETWORK_VECTOR_ID)).toBe(
      "b16c790d9eb2c7956c7bc1db16d9facd28694de19ee25c2bd6d1120a0f10c791"
    );
    const table = JSON.parse(canonicalNetworkJson(NETWORK_VECTOR_ID)) as {
      operations: Record<string, unknown>;
      opLanes: Record<string, number>;
    };
    const hashOfTable = () =>
      sha256(new TextEncoder().encode(canonicalJson(table))).slice(2);
    for (const operation of [
      "PtdhGrant",
      "PtdhRevoke",
      "PtdhEndSet",
      "PtdhRate",
    ]) {
      expect(table.opLanes[operation]).toBe(0);
      expect(Object.keys(table.operations)).toContain(operation);
      delete table.operations[operation];
      delete table.opLanes[operation];
    }
    expect(hashOfTable()).toBe(
      "90b60188e39b6072357fb14032343608afbd028a7ab212db850ee81e0acf93ea"
    );
    for (const operation of [
      "GroupCreate",
      "GroupReplace",
      "ModerationDecide",
      "WaveCreate",
    ]) {
      expect(table.opLanes[operation]).toBe(0);
      expect(Object.keys(table.operations)).toContain(operation);
      delete table.operations[operation];
      delete table.opLanes[operation];
    }
    expect(hashOfTable()).toBe(
      "9e5d9aac61137518bc39d0ae5fdd2e2714b0243cc29597bd5f84e26e0af90e0c"
    );
    for (const operation of [
      "WavePauseSet",
      "WavePauseRemove",
      "DecisionArchive",
    ]) {
      expect(table.opLanes[operation]).toBe(0);
      expect(Object.keys(table.operations)).toContain(operation);
      delete table.operations[operation];
      delete table.opLanes[operation];
    }
    // Without them, the table is the entry edit's: SubmissionEdit its last.
    expect(hashOfTable()).toBe(
      "c536acd69527dba6f18a55341ea7e2293d6cd15045248e3ada58c55106fc0b60"
    );
    // An entry edit takes no pinned lane, as an entry and a withdrawal.
    expect(table.opLanes["SubmissionEdit"]).toBeUndefined();
    expect(Object.keys(table.operations)).toContain("SubmissionEdit");
    delete table.operations["SubmissionEdit"];
    // Without it too, the table is rc.6's: PolicyCancel its last.
    expect(hashOfTable()).toBe(
      "9c3a29de330d5aa7ab553e1860ed31ad48709d9e44f65e46f7938819d633e655"
    );
  });

  it("is signed only by a 6529 Desktop with the same table and network", () => {
    const capabilities = {
      version: 1,
      methods: ["personal_sign", "eth_signTypedData_v4"],
      networkSignatures: walletNetworkHash(NETWORK_VECTOR_ID),
    };
    expect(walletBridgeSignsNetwork(capabilities)).toBe(true);
    expect(
      walletBridgeSignsNetwork({ ...capabilities, networkSignatures: "00" })
    ).toBe(false);
    expect(
      walletBridgeSignsNetwork({ ...capabilities, methods: ["personal_sign"] })
    ).toBe(false);
    setTestPublicEnv({});
    expect(walletBridgeSignsNetwork(capabilities)).toBe(false);
  });
});
