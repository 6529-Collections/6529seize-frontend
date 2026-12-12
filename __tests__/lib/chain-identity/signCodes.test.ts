import type { Hex } from "viem";
import { getSourceMessage } from "@/i18n/messageRegistry";
import "@/i18n/namespaces/chain-sign-check";
import "@/i18n/namespaces/transactions";
import { KeyType } from "@/lib/chain/codec/envelope";
import { ObjectKind } from "@/lib/chain/codec/ids";
import {
  GRANT_SCOPE_FLAG,
  OpType,
  PTDH_GRANTEE_KIND,
  RECIPIENT_KIND,
} from "@/lib/chain/codec/ops";
import {
  CANCEL_CONTROL,
  DELEGATION_SCOPE,
  IDENTITY_SESSION_OPS,
  RATING_MATTER,
  controlCancel,
  delegationRevoke,
  delegationSet,
  fundIdentity,
  ratingSet,
  sessionKeyGrant,
} from "@/lib/chain-identity/identityOps";
import {
  CODED_FIELDS,
  codeMeaning,
  type Meaning,
} from "@/lib/chain-identity/signCodes";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { wordsFor } from "@/lib/chain-transactions/records";

const PRINCIPAL: Hex = `0x${"11".repeat(32)}`;
const TARGET: Hex = `0x${"22".repeat(32)}`;
const ASSET: Hex = `0x${"33".repeat(32)}`;
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const DELEGATE: Hex = "0x2222222222222222222222222222222222222222";
const COLLECTION: Hex = "0x3333333333333333333333333333333333333333";

/** The keys of a meaning; a shown name as its text. */
const keys = (meaning: readonly Meaning[]) =>
  meaning.map((part) => ("key" in part ? part.key : `text:${part.text}`));

const mean = (struct: string, field: string, code: number | bigint) =>
  keys(codeMeaning(struct, field, BigInt(code)));

/** A body value the builders write, as the signed message carries it. */
const codeIn = (
  built: { readonly request: { readonly body: unknown } },
  name: string
) => BigInt((built.request.body as Record<string, number>)[name] ?? -1);

const PINNED = [
  "RatingSet",
  "CapabilityGrant",
  "PolicyCancel",
  "DelegationSet",
  "DelegationRevoke",
  "BalanceTransfer",
  "PtdhGrant",
].map((primaryType) => pinnedTypes(primaryType) ?? {});

it("gives meanings only to fields the wallet is asked to sign", () => {
  for (const coded of CODED_FIELDS) {
    const [struct = "", field = ""] = coded.split(".");
    const found = PINNED.some((types) =>
      (types[struct] ?? []).some((member) => member.name === field)
    );
    expect([coded, found]).toEqual([coded, true]);
  }
});

it("has words for every code its definitions name", () => {
  const all: [string, string, Readonly<Record<string, number>>][] = [
    ["RatingSetBody", "matter", RATING_MATTER],
    ["Scope", "objectKind", ObjectKind],
    ["DelegationRevokeBody", "scope", DELEGATION_SCOPE],
    ["BalanceTransferBody", "recipientKind", RECIPIENT_KIND],
    ["GrantScope", "flags", GRANT_SCOPE_FLAG],
    ["PtdhGrantee", "kind", PTDH_GRANTEE_KIND],
  ];
  for (const [struct, field, codes] of all) {
    for (const [name, code] of Object.entries(codes)) {
      const meaning = mean(struct, field, code);
      expect([struct, field, name, meaning.length]).toEqual([
        struct,
        field,
        name,
        1,
      ]);
    }
  }
});

it("names each kind of transaction the records have words for, and no other", () => {
  for (const [name, code] of Object.entries(OpType)) {
    expect([name, mean("CapabilityGrantBody", "ops", code)]).toEqual([
      name,
      wordsFor(name) === null ? [] : [`transactions.records.${name}.label`],
    ]);
  }
});

it("has every word it gives in the message files, the records' included", () => {
  const tried = new Set<number>([
    ...Array.from({ length: 33 }, (_, code) => code),
    ...Object.values(OpType),
    ...Object.values(ObjectKind),
    998,
    999,
  ]);
  let words = 0;
  for (const coded of CODED_FIELDS) {
    const [struct = "", field = ""] = coded.split(".");
    for (const code of tried) {
      for (const part of codeMeaning(struct, field, BigInt(code))) {
        if ("key" in part) {
          words += 1;
          expect([part.key, getSourceMessage(part.key)]).not.toEqual([
            part.key,
            undefined,
          ]);
        }
      }
    }
  }
  expect(words).toBeGreaterThan(60);
});

it("reads a rating's codes as ratingSet writes them", () => {
  const rep = ratingSet(
    PRINCIPAL,
    { kind: "wallet", address: WALLET },
    {
      matter: "REP",
      target: TARGET,
      category: "Art",
      value: 5n,
      priorVersion: 0,
    }
  );
  const nic = ratingSet(
    PRINCIPAL,
    { kind: "wallet", address: WALLET },
    {
      matter: "NIC",
      target: TARGET,
      category: null,
      value: 5n,
      priorVersion: 0,
    }
  );
  expect(mean("RatingSetBody", "matter", codeIn(rep, "matter"))).toEqual([
    "chainSignCheck.code.repRating",
  ]);
  expect(mean("RatingSetBody", "matter", codeIn(nic, "matter"))).toEqual([
    "chainSignCheck.code.nicRating",
  ]);
  expect(
    mean("RatingSetBody", "targetKind", codeIn(rep, "targetKind"))
  ).toEqual(["chainSignCheck.code.identity"]);
  // The records' own word for kind 2 is a wave.
  expect(wordsFor("RATING_SET")?.fields?.["targetKind"]?.words).toEqual({
    "2": "transactions.records.words.wave",
  });
  expect(mean("RatingSetBody", "targetKind", 2)).toEqual([
    "chainSignCheck.code.wave",
  ]);
});

it("reads a browser key's grant as sessionKeyGrant writes it", () => {
  const grant = sessionKeyGrant(PRINCIPAL, WALLET, {
    keyId: TARGET,
    publicKeyHex: "0x04ab",
    currencyAsset: ASSET,
    feeBudget: 1000n,
    expiresAtMs: 1_764_003_600_000,
  });
  const body = grant.request.body as {
    readonly ops: readonly number[];
    readonly budgets: readonly { readonly kind: number }[];
  };
  expect(
    mean("CapabilityGrantBody", "granteeKind", codeIn(grant, "granteeKind"))
  ).toEqual(["chainSignCheck.code.appOrDevice"]);
  expect(
    mean(
      "CapabilityGrantBody",
      "granteeKeyType",
      codeIn(grant, "granteeKeyType")
    )
  ).toEqual(["chainSignCheck.code.browserKey"]);
  expect(KeyType.ED25519).toBe(Number(codeIn(grant, "granteeKeyType")));
  expect(
    mean("CapabilityGrantBody", "acceptMode", codeIn(grant, "acceptMode"))
  ).toEqual(["chainSignCheck.code.noAcceptance"]);
  // REP and NIC up to the rating bound, then the fee budget in the asset.
  expect(body.budgets.map((b) => mean("BudgetLimit", "kind", b.kind))).toEqual([
    ["chainSignCheck.code.rep"],
    ["chainSignCheck.code.nic"],
    ["chainSignCheck.code.fees"],
  ]);
  expect(body.ops).toEqual(IDENTITY_SESSION_OPS);
  expect(body.ops.map((op) => mean("CapabilityGrantBody", "ops", op))).toEqual([
    ["transactions.records.PROFILE_REPLACE.label"],
    ["transactions.records.RATING_SET.label"],
  ]);
  // The records' grantee kinds: 1 an app or device, 2 an identity.
  expect(wordsFor("CAPABILITY_GRANT")?.fields?.["granteeKind"]?.words).toEqual({
    "1": "transactions.records.words.appOrDevice",
    "2": "transactions.records.words.identity",
  });
  expect(mean("CapabilityGrantBody", "granteeKind", 2)).toEqual([
    "chainSignCheck.code.identity",
  ]);
  expect(KeyType.SECP256K1).toBe(1);
  expect(mean("CapabilityGrantBody", "granteeKeyType", 1)).toEqual([
    "chainSignCheck.code.walletKey",
  ]);
});

it("reads delegations, a cancel and a transfer as the site writes them", () => {
  const delegation = {
    collection: COLLECTION,
    delegate: DELEGATE,
    useCase: 999,
  };
  const all = delegationSet(
    PRINCIPAL,
    WALLET,
    { ...delegation, tokenId: null },
    0n
  );
  const one = delegationSet(
    PRINCIPAL,
    WALLET,
    { ...delegation, tokenId: 7n },
    0n
  );
  expect(
    mean("DelegationSetBody", "allTokens", codeIn(all, "allTokens"))
  ).toEqual(["chainSignCheck.code.yes"]);
  expect(
    mean("DelegationSetBody", "allTokens", codeIn(one, "allTokens"))
  ).toEqual(["chainSignCheck.code.no"]);
  expect(mean("DelegationSetBody", "useCase", codeIn(all, "useCase"))).toEqual([
    "text:Consolidation",
  ]);
  const revoke = delegationRevoke(PRINCIPAL, WALLET, {
    ...delegation,
    tokenId: null,
    scope: DELEGATION_SCOPE.WALLET,
    holder: WALLET,
  });
  expect(
    mean("DelegationRevokeBody", "scope", codeIn(revoke, "scope"))
  ).toEqual(["chainSignCheck.code.oneWallet"]);
  expect(wordsFor("DELEGATION_REVOKE")?.fields?.["scope"]?.words).toEqual({
    "1": "transactions.records.words.scopeIdentity",
    "2": "transactions.records.words.scopeWallet",
  });
  const cancel = controlCancel(PRINCIPAL, WALLET, TARGET);
  expect(codeIn(cancel, "kind")).toBe(BigInt(CANCEL_CONTROL));
  expect(mean("PolicyCancelBody", "kind", codeIn(cancel, "kind"))).toEqual([
    "chainSignCheck.code.cancelChange",
  ]);
  const fund = fundIdentity(WALLET, PRINCIPAL, ASSET, 5n);
  expect(
    mean("BalanceTransferBody", "recipientKind", codeIn(fund, "recipientKind"))
  ).toEqual(["chainSignCheck.code.identity"]);
});

it("reads a proxy's flags as the records word them, and gives none to an unnamed bit", () => {
  expect(
    mean("GrantScope", "flags", GRANT_SCOPE_FLAG.NIC | GRANT_SCOPE_FLAG.REP)
  ).toEqual([
    "transactions.records.PTDH_GRANT.covers.nic",
    "transactions.records.PTDH_GRANT.covers.repAll",
  ]);
  expect(mean("GrantScope", "flags", 0)).toEqual([]);
  expect(mean("GrantScope", "flags", GRANT_SCOPE_FLAG.REP | 32)).toEqual([]);
});

it("gives no meaning to a code no definition names, or to a field that isn't a code", () => {
  expect(mean("BudgetLimit", "kind", 3)).toEqual([]);
  expect(mean("RatingSetBody", "targetKind", 9)).toEqual([]);
  expect(mean("CapabilityGrantBody", "granteeKeyType", 5)).toEqual([]);
  expect(mean("CapabilityGrantBody", "flags", 1)).toEqual([]);
  expect(mean("RatingSetBody", "value", 1)).toEqual([]);
  expect(mean("CapabilityGrantBody", "ops", 0xffff)).toEqual([]);
  expect(codeMeaning("RatingSetBody", "matter", 1)).toEqual([]);
});
