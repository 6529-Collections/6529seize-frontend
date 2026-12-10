/**
 * @jest-environment node
 */
jest.mock("server-only", () => ({}), { virtual: true });

import {
  accessManagerAbi,
  accountsAbi,
  assetAllowlistAbi,
  consolidationAdapterAbi,
  contentStoreAbi,
  economicsResolverAbi,
  englishAuctionAbi,
  governedVaultAbi,
  independentEditionAuctionAbi,
  independentStream6529Abi,
  independentStreamDeployerAbi,
  independentStreamEditions6529Abi,
  independentStreamRegistryAbi,
  packageRegistryAbi,
  revenueEscrowAbi,
  saleStarterAbi,
  sepoliaOpenGateAbi,
  splitLedgerAbi,
  statementLogAbi,
  stream6529Abi,
  streamDirectory6529Abi,
  streamEditions6529Abi,
  streamTermsAbi,
  streamWorkFacts6529Abi,
  uniformEditionAuctionAbi,
  workDeliveryAbi,
  workRulesAbi,
} from "@6529-collections/stream-sdk/abis";
import fs from "node:fs";
import path from "node:path";

import { encodeFunctionData, zeroAddress, type Abi, type AbiFunction, type AbiParameter, type Hex } from "viem";

import { ACCOUNT_PARAMETERS, refuseCalldata, STREAM_WRITES } from "@/lib/stream-server/callRules";

const STREAM = "0x1111111111111111111111111111111111111111";
const STRANGER = "0x4444444444444444444444444444444444444444";
const ACCOUNT = "0x7777777777777777777777777777777777777777";
const isTarget = async (address: unknown) => typeof address === "string" && address.toLowerCase() === STREAM;

/**
 * Every read the pages and the SDK make, by ABI: the function names in
 * lib/stream, components/stream-sepolia, components/stream, app/stream and
 * the SDK's reads and actions (functionName literals and reads.ts
 * read("…")), plus the network settings getters, kept where the ABI has them
 * as view or pure.
 */
const PAGE_READS: Readonly<Record<string, readonly string[]>> = {
  accessManagerAbi: ["getSchedule", "getTargetFunctionRole", "hasRole", "network", "pendingNetwork"],
  accountsAbi: [
    "activeAuthorityOf", "artist", "artistIdOf", "changeDigest", "changeNonce", "isPayoutAllowed",
    "isWallet", "payoutAddress", "pendingChange", "stream",
  ],
  assetAllowlistAbi: ["incrementFloor", "isActive", "openingBid"],
  consolidationAdapterAbi: ["isConsolidated"],
  contentStoreAbi: ["chunkPointer", "fileInfo", "isComplete", "read"],
  economicsResolverAbi: ["cc0TextFileId", "economics", "museum", "networkFeeRecipient"],
  englishAuctionAbi: [
    "RESTART_DELAY", "allowlist", "auction", "auctionClock", "claimable", "config", "economics",
    "minimumBid", "paused", "pendingDelivery", "refusableAt", "stream",
  ],
  governedVaultAbi: ["destination"],
  independentEditionAuctionAbi: [
    "CLOSE_OFFSET", "abandonable", "auction", "bidOf", "bidOutcome", "claimable", "clearing", "config",
    "economics", "endTimes", "ladder", "paused", "quote", "settlementOrderFor", "stepPrice", "stepTotals",
    "stream",
  ],
  independentStream6529Abi: [
    "artistId", "balanceOf", "collectionCount", "collectionOf", "contractURI", "isMinter", "itemHashOf",
    "moduleDelay", "moduleOf", "name", "ownerOf", "pendingModule", "rescueDelay", "royaltyInfo",
    "tokenOfContent", "tokenURI", "workOf",
  ],
  independentStreamDeployerAbi: ["deployed"],
  independentStreamEditions6529Abi: [
    "artistId", "balanceOf", "contractURI", "editionOf", "isMinter", "moduleOf", "name", "rebindDelay",
    "royaltyInfo", "stream", "uri",
  ],
  independentStreamRegistryAbi: [
    "economics", "isActive", "isBarred", "itemOf", "listingOf", "listingSubject", "preview", "releasedTo",
    "templateOf",
  ],
  packageRegistryAbi: [
    "acceptanceDigest", "acceptedAs", "cc0TextFileId", "economics", "isBarred", "isMoveNonceUsed",
    "moveDigest", "packageOf", "preview", "releasedTo", "stream",
  ],
  revenueEscrowAbi: ["expirableAt", "owed"],
  sepoliaOpenGateAbi: ["attestationOf", "oneItemPackage", "stream"],
  splitLedgerAbi: [
    "isWallet", "network", "nonceUsed", "releasable", "releaseDigest", "released", "walletFor",
  ],
  statementLogAbi: ["chainOf", "latestDisputeOutcome", "nonceUsed"],
  stream6529Abi: [
    "balanceOf", "collectionCount", "collectionOf", "contractURI", "isMinter", "itemHashOf", "moduleDelay",
    "moduleOf", "name", "ownerOf", "pendingModule", "rescueDelay", "royaltyInfo", "tokenOfContent",
    "tokenURI", "workOf",
  ],
  streamDirectory6529Abi: ["moduleDelay", "moduleOf", "payoutAddress", "pendingModule", "unclaimedPeriod"],
  streamEditions6529Abi: [
    "balanceOf", "contractURI", "editionOf", "isMinter", "moduleDelay", "moduleOf", "name", "pendingModule",
    "rebindDelay", "royaltyInfo", "stream", "uri",
  ],
  streamTermsAbi: ["stream"],
  streamWorkFacts6529Abi: ["cc0TextFileId", "factsOf"],
  uniformEditionAuctionAbi: [
    "CLOSE_OFFSET", "abandonable", "auction", "bidOf", "bidOutcome", "claimable", "clearing", "config",
    "economics", "endTimes", "ladder", "paused", "quote", "settlementOrderFor", "stepPrice", "stepTotals",
    "stream",
  ],
  workDeliveryAbi: ["locators"],
  workRulesAbi: ["finalizeNoticeAt", "renouncedPowers", "versionOf", "workStateHash"],
};

/** Every write the pages simulate, by ABI: exactly what STREAM_WRITES lists. */
const PAGE_WRITES: readonly (readonly [Abi, readonly string[]])[] = [
  [accountsAbi, ["cancelChange", "executeChange", "stageChange"]],
  [contentStoreAbi, ["registerManifest", "writeChunk"]],
  [
    englishAuctionAbi,
    ["bid", "claim", "claimDelivery", "restart", "sendRescuedToMuseum", "settle", "settleOrRefund", "start", "withdrawBid"],
  ],
  [uniformEditionAuctionAbi, ["abandon", "bid", "claim", "claimBid", "open", "raise", "settle"]],
  [independentEditionAuctionAbi, ["abandon", "bid", "claim", "claimBid", "open", "raise", "settle"]],
  [independentStreamDeployerAbi, ["deploy"]],
  [independentStreamRegistryAbi, ["approveItem", "register"]],
  [sepoliaOpenGateAbi, ["createCollection"]],
  [packageRegistryAbi, ["acceptPackage", "registerPackage", "revokeMove"]],
  [saleStarterAbi, ["start"]],
  [splitLedgerAbi, ["release", "releaseWithAuthorization", "revokeNonce"]],
  [streamWorkFacts6529Abi, ["markOnChainComplete", "open"]],
  [workRulesAbi, ["finalize", "setRecord"]],
];

const ABIS: Readonly<Record<string, Abi>> = {
  accessManagerAbi,
  accountsAbi,
  assetAllowlistAbi,
  consolidationAdapterAbi,
  contentStoreAbi,
  economicsResolverAbi,
  englishAuctionAbi,
  governedVaultAbi,
  independentEditionAuctionAbi,
  independentStream6529Abi,
  independentStreamDeployerAbi,
  independentStreamEditions6529Abi,
  independentStreamRegistryAbi,
  packageRegistryAbi,
  revenueEscrowAbi,
  sepoliaOpenGateAbi,
  splitLedgerAbi,
  statementLogAbi,
  stream6529Abi,
  streamDirectory6529Abi,
  streamEditions6529Abi,
  streamTermsAbi,
  streamWorkFacts6529Abi,
  uniformEditionAuctionAbi,
  workDeliveryAbi,
  workRulesAbi,
};

/**
 * SDK actions whose function the relay does not simulate: no page imports
 * them (the pages' startCuratedSale and startIndependentSale are their own, in
 * lib/stream). forward is refused everywhere.
 */
const SDK_ONLY: Readonly<Record<string, string>> = {
  addLocator: "addLocator",
  attestComplete: "attestFileComplete",
  claimBidFor: "claimEditionBidFor",
  expire: "expireEscrow",
  flush: "flushEscrow",
  forward: "forwardVault",
  releaseTo: "releaseFromVaultTo",
  renounce: "renouncePowers",
  startWithBid: "startCuratedSale startIndependentSale",
};

const PAGE_ROOTS = ["lib/stream", "lib/stream-server", "components/stream-sepolia", "components/stream", "app/stream", "app/(stream-sepolia)"];
const SDK_DIST = path.join(path.dirname(require.resolve("@6529-collections/stream-sdk/package.json")), "dist");

// Only the fixed PAGE_ROOTS and SDK dist folders, and the names listed in them, reach fs here.
function sourceFiles(dir: string, deep: boolean): string[] {
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  if (!fs.existsSync(dir)) return [];
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return deep ? sourceFiles(file, deep) : [];
    return /\.(tsx?|js)$/.test(entry.name) ? [file] : [];
  });
}

/** The function names a file sends: functionName literals and reads.ts-style read("…") calls. */
function functionNamesIn(file: string): string[] {
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  const text = fs.readFileSync(file, "utf8");
  return [
    ...[...text.matchAll(/functionName:\s*"([A-Za-z0-9_]+)"/g)].map((match) => match[1] ?? ""),
    ...[...text.matchAll(/\bread(?:<[^()]*>)?\("([A-Za-z0-9_]+)"/g)].map((match) => match[1] ?? ""),
  ];
}

/**
 * A value for a parameter, as a page would pass it: a plain account for an
 * account parameter, a Stream contract for any other address, ETH (zero) for
 * an asset.
 */
function sample(parameter: AbiParameter): unknown {
  const array = /^(.*)\[(\d*)\]$/.exec(parameter.type);
  if (array) {
    const element = { ...parameter, type: array[1] ?? "" } as AbiParameter;
    return array[2] ? Array.from({ length: Number(array[2]) }, () => sample(element)) : [sample(element)];
  }
  if (parameter.type === "address") {
    if (parameter.name === "asset" || parameter.name === "currency") return zeroAddress;
    return ACCOUNT_PARAMETERS.has(parameter.name ?? "") ? ACCOUNT : STREAM;
  }
  if (parameter.type === "bool") return false;
  if (parameter.type === "string") return "";
  if (parameter.type === "bytes") return "0x";
  if (parameter.type.startsWith("bytes")) return `0x${"00".repeat(Number(parameter.type.slice(5)))}`;
  if (/^u?int\d*$/.test(parameter.type)) return 1n;
  if (parameter.type === "tuple" && "components" in parameter) {
    return Object.fromEntries(parameter.components.map((component) => [component.name ?? "", sample(component)]));
  }
  throw new Error(`no sample for ${parameter.type}`);
}

function functions(abi: Abi, name: string): AbiFunction[] {
  return abi.filter((item): item is AbiFunction => item.type === "function" && item.name === name);
}

function encoded(abi: Abi, name: string): Hex[] {
  const items = functions(abi, name);
  expect(items.length).toBeGreaterThan(0);
  return items.map((item) => encodeFunctionData({ abi: [item], functionName: name, args: item.inputs.map(sample) } as never));
}

describe("refuseCalldata", () => {
  it("passes every read the pages make, alone and inside a multicall", async () => {
    let count = 0;
    for (const [abiName, names] of Object.entries(PAGE_READS)) {
      const abi = ABIS[abiName] as Abi;
      for (const name of names) {
        for (const data of encoded(abi, name)) {
          await expect(refuseCalldata([abi], data, false, isTarget)).resolves.toBeNull();
          await expect(refuseCalldata([abi], data, true, isTarget)).resolves.toBeNull();
          count++;
        }
      }
    }
    expect(count).toBeGreaterThan(150);
  });

  it("passes every write the pages simulate, and lists exactly those writes", async () => {
    for (const [abi, names] of PAGE_WRITES) {
      expect([...(STREAM_WRITES.get(abi) ?? [])].sort()).toEqual([...names].sort());
      for (const name of names) {
        for (const data of encoded(abi, name)) {
          // Sent from the account the sample arguments deliver to.
          await expect(refuseCalldata([abi], data, false, isTarget, ACCOUNT)).resolves.toBeNull();
          await expect(refuseCalldata([abi], data, true, isTarget, ACCOUNT)).resolves.toBe("A multicall may only read.");
        }
      }
    }
    expect(STREAM_WRITES.size).toBe(PAGE_WRITES.length);
  });

  it("covers every function the pages and the SDK send", () => {
    const covered = new Set([...Object.values(PAGE_READS).flat(), ...PAGE_WRITES.flatMap(([, names]) => names)]);
    const pageFiles = PAGE_ROOTS.flatMap((root) => sourceFiles(root, true));
    expect(pageFiles.length).toBeGreaterThan(100);
    const pageNames = new Set(pageFiles.flatMap(functionNamesIn));
    expect([...pageNames].filter((name) => !covered.has(name))).toEqual([]);
    const sdkFiles = [
      ...sourceFiles(path.join(SDK_DIST, "reads"), true),
      ...sourceFiles(path.join(SDK_DIST, "actions"), true),
      ...sourceFiles(SDK_DIST, false),
    ];
    const sdkNames = new Set(sdkFiles.flatMap(functionNamesIn));
    expect(sdkNames.size).toBeGreaterThan(100);
    expect([...sdkNames].filter((name) => !covered.has(name) && !(name in SDK_ONLY))).toEqual([]);
    // No page imports an SDK action the relay does not simulate.
    const sdkOnlyActions = new Set(Object.values(SDK_ONLY).flatMap((names) => names.split(" ")));
    for (const file of pageFiles) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename
      const text = fs.readFileSync(file, "utf8");
      for (const match of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*"@6529-collections\/stream-sdk[^"]*"/g)) {
        const imported = (match[1] ?? "").split(",").map((name) => name.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0] ?? "");
        expect(imported.filter((name) => name && sdkOnlyActions.has(name))).toEqual([]);
      }
    }
  });

  it("treats deployer as a contract: register calls it", async () => {
    const templateOf = (deployer: string) =>
      encodeFunctionData({ abi: independentStreamRegistryAbi, functionName: "templateOf", args: [deployer as Hex] });
    await expect(refuseCalldata([independentStreamRegistryAbi], templateOf(STREAM), true, isTarget)).resolves.toBeNull();
    await expect(refuseCalldata([independentStreamRegistryAbi], templateOf(ACCOUNT), true, isTarget)).resolves.toBe(
      "The call's deployer argument must be a 6529 Stream contract."
    );
    const register = functions(independentStreamRegistryAbi, "register")[0] as AbiFunction;
    const args = register.inputs.map(sample) as [unknown, Record<string, unknown>];
    const withDeployer = (deployer: string) =>
      encodeFunctionData({ abi: [register], functionName: "register", args: [args[0], { ...args[1], deployer }] } as never);
    await expect(refuseCalldata([independentStreamRegistryAbi], withDeployer(STREAM), false, isTarget, ACCOUNT)).resolves.toBeNull();
    await expect(refuseCalldata([independentStreamRegistryAbi], withDeployer(STRANGER), false, isTarget, ACCOUNT)).resolves.toBe(
      "The call's deployer argument must be a 6529 Stream contract."
    );
  });

  it("lets listingOf name any token: it reads only its own storage", async () => {
    const listingOf = (token: string) =>
      encodeFunctionData({ abi: independentStreamRegistryAbi, functionName: "listingOf", args: [token as Hex] });
    await expect(refuseCalldata([independentStreamRegistryAbi], listingOf(STRANGER), true, isTarget)).resolves.toBeNull();
    // Another registry read that names a token still needs a Stream contract.
    const isActive = encodeFunctionData({ abi: independentStreamRegistryAbi, functionName: "isActive", args: [STRANGER] });
    await expect(refuseCalldata([independentStreamRegistryAbi], isActive, true, isTarget)).resolves.toBe(
      "The call's token argument must be a 6529 Stream contract."
    );
  });

  it("simulates claimDelivery only to the call's own from", async () => {
    const claimDelivery = (to: string) =>
      encodeFunctionData({ abi: englishAuctionAbi, functionName: "claimDelivery", args: [1n, to as Hex] });
    const refused = "The relay simulates claimDelivery only to the call's own from.";
    await expect(refuseCalldata([englishAuctionAbi], claimDelivery(ACCOUNT), false, isTarget, ACCOUNT)).resolves.toBeNull();
    await expect(
      refuseCalldata([englishAuctionAbi], claimDelivery(ACCOUNT), false, isTarget, ACCOUNT.toUpperCase().replace("0X", "0x"))
    ).resolves.toBeNull();
    await expect(refuseCalldata([englishAuctionAbi], claimDelivery(STRANGER), false, isTarget, ACCOUNT)).resolves.toBe(refused);
    await expect(refuseCalldata([englishAuctionAbi], claimDelivery(ACCOUNT), false, isTarget)).resolves.toBe(refused);
  });

  it("refuses transfers, forwards and execute everywhere", async () => {
    const routes: readonly (readonly [Abi, string])[] = [
      [streamEditions6529Abi, "safeTransferFrom"],
      [streamEditions6529Abi, "safeBatchTransferFrom"],
      [stream6529Abi, "safeTransferFrom"],
      [stream6529Abi, "transferFrom"],
      [governedVaultAbi, "forward"],
      [accessManagerAbi, "execute"],
    ];
    for (const [abi, name] of routes) {
      for (const data of encoded(abi, name)) {
        for (const inMulticall of [false, true]) {
          await expect(refuseCalldata([abi], data, inMulticall, isTarget)).resolves.toBe(`The relay does not run ${name}.`);
        }
      }
    }
  });

  it("refuses a contract argument that is not a Stream contract, and zero except for an asset", async () => {
    const isArtist = (token: string) =>
      encodeFunctionData({ abi: accountsAbi, functionName: "isArtist", args: [token as Hex, 1n, ACCOUNT] });
    await expect(refuseCalldata([accountsAbi], isArtist(STREAM), true, isTarget)).resolves.toBeNull();
    await expect(refuseCalldata([accountsAbi], isArtist(STRANGER), true, isTarget)).resolves.toBe(
      "The call's token argument must be a 6529 Stream contract."
    );
    await expect(refuseCalldata([accountsAbi], isArtist(zeroAddress), true, isTarget)).resolves.toBe(
      "The call's token argument must be a 6529 Stream contract."
    );
    const observed = (asset: string) =>
      encodeFunctionData({ abi: splitLedgerAbi, functionName: "observed", args: [ACCOUNT, asset as Hex] });
    await expect(refuseCalldata([splitLedgerAbi], observed(zeroAddress), true, isTarget)).resolves.toBeNull();
    await expect(refuseCalldata([splitLedgerAbi], observed(STRANGER), true, isTarget)).resolves.toBe(
      "The call's asset argument must be a 6529 Stream contract."
    );
  });

  it("treats an address argument with an unclassified name as a contract", async () => {
    const abi = [
      { type: "function", name: "peek", stateMutability: "view", inputs: [{ name: "gizmo", type: "address" }], outputs: [] },
    ] as const satisfies Abi;
    const peek = (address: string) => encodeFunctionData({ abi, functionName: "peek", args: [address as Hex] });
    await expect(refuseCalldata([abi], peek(STREAM), false, isTarget)).resolves.toBeNull();
    await expect(refuseCalldata([abi], peek(ACCOUNT), false, isTarget)).resolves.toBe(
      "The call's gizmo argument must be a 6529 Stream contract."
    );
  });
});
