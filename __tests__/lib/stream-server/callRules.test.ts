/**
 * @jest-environment node
 */
jest.mock("server-only", () => ({}), { virtual: true });

import { sepoliaR10 } from "@6529-collections/stream-sdk";
import * as sdkAbis from "@6529-collections/stream-sdk/abis";
import fs from "node:fs";
import path from "node:path";

import { encodeFunctionData, zeroAddress, type Abi, type AbiFunction, type AbiParameter, type Hex } from "viem";

import { ACCOUNT_PARAMETERS, BATCHED_WRITES, refuseCalldata, STREAM_WRITES } from "@/lib/stream-server/callRules";

const {
  accessManagerAbi,
  accountsAbi,
  englishAuctionAbi,
  governedVaultAbi,
  independentStreamRegistryAbi,
  splitLedgerAbi,
  stream6529Abi,
  streamEditions6529Abi,
} = sdkAbis;

const STREAM = "0x1111111111111111111111111111111111111111";
const STRANGER = "0x4444444444444444444444444444444444444444";
const ACCOUNT = "0x7777777777777777777777777777777777777777";
const isTarget = async (address: unknown) => typeof address === "string" && address.toLowerCase() === STREAM;

/** An SDK ABI by its export name. */
function abiNamed(name: string): Abi {
  const abi = (sdkAbis as unknown as Readonly<Record<string, Abi | undefined>>)[name];
  if (!abi) throw new Error(`no SDK ABI ${name}`);
  return abi;
}

/**
 * Every (contract ABI, view function) the pages and the SDK send, as the
 * coverage test below finds them: each call site's ABI and function, the
 * EXPLICIT_CALLS, the network settings getters, and the TARGETS_OF expansion.
 */
const PAGE_READS: Readonly<Record<string, readonly string[]>> = {
  accessManagerAbi: ["getSchedule", "getTargetFunctionRole", "hasRole", "network", "pendingNetwork"],
  accountsAbi: [
    "activeAuthorityOf", "artist", "artistIdOf", "changeDigest", "changeNonce", "isPayoutAllowed", "isWallet",
    "payoutAddress", "pendingChange",
  ],
  assetAllowlistAbi: ["incrementFloor", "isActive", "openingBid"],
  consolidationAdapterAbi: ["isConsolidated"],
  contentStoreAbi: ["chunkHash", "chunkPointer", "fileInfo", "isComplete", "missingChunks", "read", "readChunk"],
  economicsResolverAbi: ["economics", "museum", "networkFeeRecipient"],
  englishAuctionAbi: [
    "RESTART_DELAY", "allowlist", "auction", "auctionClock", "claimable", "config", "expiresAt", "minimumBid", "paused",
    "pendingDelivery", "refusableAt",
  ],
  governedVaultAbi: ["destination"],
  independentEditionAuctionAbi: [
    "CLOSE_OFFSET", "abandonable", "auction", "bidOf", "bidOutcome", "claimable", "clearing", "creditExpiresAt", "endTimes", "ladder",
    "paused", "quote", "settlementOrderFor", "stepPrice", "stepTotals",
  ],
  independentStream6529Abi: [
    "artistId", "collectionCount", "collectionOf", "contractURI", "isMinter", "itemHashOf", "moduleDelay",
    "moduleOf", "name", "ownerOf", "rescueDelay", "royaltyInfo", "tokenOfContent", "tokenURI",
    "workOf",
  ],
  independentStreamDeployerAbi: ["deployed"],
  independentStreamEditions6529Abi: ["balanceOf", "editionOf", "isMinter", "rebindDelay", "stream", "uri"],
  independentStreamRegistryAbi: ["isBarred", "itemOf", "listingOf", "listingSubject", "releasedTo"],
  packageRegistryAbi: [
    "acceptanceDigest", "acceptedAs", "isBarred", "isMoveNonceUsed", "moveDigest", "packageOf", "preview",
    "releasedTo",
  ],
  revenueEscrowAbi: ["expirableAt", "owed"],
  sepoliaOpenGateAbi: ["attestationOf", "oneItemPackage"],
  splitLedgerAbi: ["isWallet", "nonceUsed", "releasable", "releaseDigest", "released", "walletFor"],
  statementLogAbi: ["chainOf", "latestDisputeOutcome"],
  stream6529Abi: [
    "collectionCount", "collectionOf", "contractURI", "isMinter", "itemHashOf", "moduleDelay", "moduleOf", "name",
    "ownerOf", "pendingModule", "rescueDelay", "royaltyInfo", "tokenOfContent", "tokenURI", "workOf",
  ],
  streamDirectory6529Abi: ["moduleDelay", "moduleOf", "pendingModule", "unclaimedPeriod"],
  streamEditions6529Abi: [
    "balanceOf", "editionOf", "isMinter", "moduleDelay", "moduleOf", "pendingModule", "rebindDelay", "stream", "uri",
  ],
  streamWorkFacts6529Abi: ["cc0TextFileId", "factsOf"],
  uniformEditionAuctionAbi: [
    "CLOSE_OFFSET", "abandonable", "auction", "bidOf", "bidOutcome", "claimable", "clearing", "creditExpiresAt", "endTimes", "ladder",
    "paused", "quote", "settlementOrderFor", "stepPrice", "stepTotals",
  ],
  workDeliveryAbi: ["locators"],
  workRulesAbi: ["finalizeNoticeAt", "renouncedPowers", "versionOf", "workStateHash"],
};

/** Every (contract ABI, write) the pages simulate: exactly what STREAM_WRITES lists. */
const PAGE_WRITES: Readonly<Record<string, readonly string[]>> = {
  accountsAbi: ["cancelChange", "executeChange", "stageChange"],
  contentStoreAbi: ["registerManifest", "writeChunk"],
  englishAuctionAbi: [
    "bid", "claim", "claimDelivery", "restart", "sendRescuedToMuseum", "settle", "settleOrRefund", "start",
    "withdrawBid",
  ],
  independentEditionAuctionAbi: ["abandon", "bid", "claim", "claimBid", "open", "raise", "settle"],
  independentStreamDeployerAbi: ["deploy"],
  independentStreamRegistryAbi: ["approveItem", "register"],
  packageRegistryAbi: ["acceptPackage", "registerPackage", "revokeMove"],
  saleStarterAbi: ["start"],
  sepoliaOpenGateAbi: ["createCollection"],
  splitLedgerAbi: ["release", "releaseWithAuthorization", "revokeNonce"],
  streamWorkFacts6529Abi: ["markOnChainComplete", "open"],
  uniformEditionAuctionAbi: ["abandon", "bid", "claim", "claimBid", "open", "raise", "settle"],
  // Linking art stored on IPFS: sent by the artist's wallet itself, never inside a multicall.
  workDeliveryAbi: ["addLocator"],
  workRulesAbi: ["finalize", "setRecord"],
};

/**
 * The page writes a create run sends as one Multicall3 transaction
 * (lib/stream/batch.ts): exactly what BATCHED_WRITES lists. Every other page
 * write is refused inside a multicall.
 */
const BATCHED_PAGE_WRITES: Readonly<Record<string, readonly string[]>> = {
  contentStoreAbi: ["registerManifest", "writeChunk"],
  englishAuctionAbi: ["start"],
  independentEditionAuctionAbi: ["open"],
  packageRegistryAbi: ["acceptPackage", "registerPackage"],
  saleStarterAbi: ["start"],
  streamWorkFacts6529Abi: ["markOnChainComplete", "open"],
  uniformEditionAuctionAbi: ["open"],
};

/**
 * Writes only the SDK sends, by (ABI, function), with the SDK action that sends
 * each. No page imports these actions (the pages' own starts are in
 * lib/stream), and the relay does not simulate them. forward is refused
 * everywhere.
 */
const SDK_ONLY: Readonly<Record<string, string>> = {
  "claimRouterAbi.claim": "claimMany",
  "contentStoreAbi.attestComplete": "attestFileComplete",
  "englishAuctionAbi.startWithBid": "startCuratedSale startIndependentSale",
  "governedVaultAbi.forward": "forwardVault",
  "independentEditionAuctionAbi.claimBidFor": "claimEditionBidFor",
  "revenueEscrowAbi.expire": "expireEscrow",
  "revenueEscrowAbi.flush": "flushEscrow",
  "splitLedgerAbi.releaseTo": "releaseFromVaultTo",
  "uniformEditionAuctionAbi.claimBidFor": "claimEditionBidFor",
  "workRulesAbi.renounce": "renouncePowers",
};

/**
 * Call sites the scan cannot read: a function name given as a variable, or an
 * ABI given as a variable. Each entry names its file, its sites there (the
 * function name's expression, or the literal name whose ABI is unread, once per
 * site), and the (ABI, functions) they send. A pass-through site (no ABI) only
 * forwards a call object whose own site is scanned. The coverage test asserts
 * these sites equal the unreadable ones, site for site. Where `union` is set,
 * the file types the name as a union of literals, and the test asserts the
 * union equals `functions`.
 */
const EXPLICIT_CALLS: readonly {
  readonly file: string;
  readonly sites: readonly string[];
  readonly abi?: string;
  readonly functions: readonly string[];
  readonly union?: boolean;
}[] = [
  {
    // anyone(functionName): the calls anyone may make on a 1/1 sale.
    file: "components/stream-sepolia/OneOfOnePanel.tsx",
    sites: ["functionName"],
    abi: "englishAuctionAbi",
    functions: ["settle", "settleOrRefund", "restart", "withdrawBid", "sendRescuedToMuseum"],
    union: true,
  },
  // readModules: each holder's moduleDelay, with the holder's own ABI.
  { file: "lib/stream/network.ts", sites: ["moduleDelay"], abi: "stream6529Abi", functions: ["moduleDelay"] },
  { file: "lib/stream/network.ts", sites: [], abi: "streamEditions6529Abi", functions: ["moduleDelay"] },
  { file: "lib/stream/network.ts", sites: [], abi: "streamDirectory6529Abi", functions: ["moduleDelay"] },
  // Pass-throughs: the transaction senders forward their caller's call object.
  { file: "components/stream-sepolia/sendStreamTx.ts", sites: ["request.functionName"], functions: [] },
  // The batch encodes each inner call. The shared digest encodes the request for retry checks.
  { file: "lib/stream/batch.ts", sites: ["inner.functionName"], functions: [] },
  { file: "lib/stream/streamTx.ts", sites: ["request.functionName"], functions: [] },
  { file: "lib/stream/sdkClients.ts", sites: ["request.functionName"], functions: [] },
  { file: "dist/actions/shared.js", sites: ["call.functionName", "call.functionName", "call.functionName"], functions: [] },
  // The read helpers, whose read("…") calls the scan reads.
  { file: "lib/stream/reads.ts", sites: ["functionName as never", "functionName as never"], functions: [] },
];

/**
 * Contracts a code ABI's calls also reach, read there by another ABI with the
 * same function: the pages read Independent tokens with the Stream token ABIs
 * (the relay checks a listed token against the Independent ABIs), call the
 * Independent edition auction with the uniform auction's ABI, read the
 * token contracts' module slots with the directory's ABI (network.ts), and
 * read content state on the Independent registry with the package registry's
 * ABI (the SDK's reads/creation.js readContentState). TARGETS_ONLY narrows a
 * pair of ABIs to the functions that reach the second contract.
 */
const TARGETS_OF: Readonly<Record<string, readonly string[]>> = {
  packageRegistryAbi: ["independentStreamRegistryAbi"],
  stream6529Abi: ["independentStream6529Abi"],
  streamEditions6529Abi: ["independentStreamEditions6529Abi"],
  uniformEditionAuctionAbi: ["independentEditionAuctionAbi"],
  streamDirectory6529Abi: ["stream6529Abi", "streamEditions6529Abi"],
};

/** readContentState sends only isBarred and releasedTo to the Independent registry; preview goes to the package registry. */
const TARGETS_ONLY: Readonly<Record<string, readonly string[]>> = {
  "packageRegistryAbi independentStreamRegistryAbi": ["isBarred", "releasedTo"],
};

// lib/stream-server is left out: its reads go to the RPC directly, never through the relay.
const PAGE_ROOTS = ["lib/stream", "components/stream-sepolia", "components/stream", "app/stream", "app/(stream-sepolia)"];
const SDK_DIST = path.join(path.dirname(require.resolve("@6529-collections/stream-sdk/package.json")), "dist");

// Only the fixed PAGE_ROOTS and the SDK's dist folder, and the names listed in them, reach fs here.
function sourceFiles(dir: string): string[] {
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  if (!fs.existsSync(dir)) throw new Error(`missing source root ${dir}`);
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    // The SDK's generated ABIs hold no calls.
    if (entry.isDirectory()) return entry.name === "generated" ? [] : sourceFiles(file);
    return /\.(tsx?|js)$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [file] : [];
  });
}

/** lib/stream/abis.ts's export names, mapped to the SDK's. */
function abiAliases(): Readonly<Record<string, string>> {
  const aliases: Record<string, string> = {};
  for (const match of fs.readFileSync("lib/stream/abis.ts", "utf8").matchAll(/export \{ (\w+)(?: as (\w+))? \}/g)) {
    aliases[match[2] ?? match[1] ?? ""] = match[1] ?? "";
  }
  return aliases;
}

interface Scan {
  /** (ABI, function) pairs found, as "abi.function". */
  readonly pairs: Set<string>;
  /**
   * Sites the scan cannot read, once per site: "file function" where the ABI
   * is unread, "file expression" where the function name is not a literal.
   */
  readonly unread: string[];
}

/**
 * The (ABI, function) of each call site: a functionName literal, its ABI the
 * call object's nearest `abi: X`, or the nearest `...helper` spread whose last
 * definition before the call names the ABI; and reads.ts-style read("…")
 * calls, whose ABI is the last `const read = …` helper's. A functionName
 * property whose value is not a string literal (shorthand included) is an
 * unread site. A literal followed by `|` is a type union, not a site.
 */
function scan(files: readonly string[], base: string): Scan {
  const aliases = abiAliases();
  const known = (abi: string | null | undefined) => (abi ? (aliases[abi] ?? (/^\w+Abi$/.test(abi) ? abi : null)) : null);
  const pairs = new Set<string>();
  const unread: string[] = [];
  for (const file of files) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const text = fs.readFileSync(file, "utf8");
    const rel = path.relative(base, file).split(path.sep).join("/");
    for (const match of text.matchAll(/functionName:\s*"(\w+)"(?!\s*\|)/g)) {
      const index = match.index ?? 0;
      const marks = [...text.slice(Math.max(0, index - 600), index).matchAll(/\babi:\s*([\w.]+)|\.\.\.(\w+)/g)];
      const last = marks.at(-1);
      let abi: string | null = last?.[1] ?? null;
      if (last?.[2]) {
        const helper = new RegExp(String.raw`(?:const|let|function)\s+${last[2]}\b[\s\S]{0,400}?\babi:\s*(\w+)`, "g");
        abi = [...text.slice(0, index).matchAll(helper)].at(-1)?.[1] ?? null;
      }
      const resolved = known(abi);
      if (resolved) pairs.add(`${resolved}.${match[1]}`);
      else unread.push(`${rel} ${match[1]}`);
    }
    for (const match of text.matchAll(/[{,]\s*functionName(?:\s*:\s*([^,}\n"]+?))?\s*[,}\n]/g)) {
      unread.push(`${rel} ${match[1]?.trim() ?? "functionName"}`);
    }
    for (const match of text.matchAll(/\bread(?:<[^()]*>)?\("(\w+)"/g)) {
      const helpers = [...text.slice(0, match.index ?? 0).matchAll(/const read = [\s\S]*?abi:\s*(\w+)/g)];
      const resolved = known(helpers.at(-1)?.[1]);
      if (resolved) pairs.add(`${resolved}.${match[1]}`);
      else unread.push(`${rel} read ${match[1]}`);
    }
  }
  return { pairs, unread };
}

function isView(abi: string, name: string): boolean {
  const items = functions(abiNamed(abi), name);
  expect(items.length).toBeGreaterThan(0);
  return items.every((item) => item.stateMutability === "view" || item.stateMutability === "pure");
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
      const abi = abiNamed(abiName);
      for (const name of names) {
        for (const data of encoded(abi, name)) {
          await expect(refuseCalldata([abi], data, false, isTarget)).resolves.toBeNull();
          await expect(refuseCalldata([abi], data, true, isTarget)).resolves.toBeNull();
          count++;
        }
      }
    }
    expect(count).toBeGreaterThan(140);
  });

  it("passes every write the pages simulate, and lists exactly those writes", async () => {
    expect(STREAM_WRITES.size).toBe(Object.keys(PAGE_WRITES).length);
    for (const [abiName, names] of Object.entries(PAGE_WRITES)) {
      const abi = abiNamed(abiName);
      expect([...(STREAM_WRITES.get(abi) ?? [])].sort()).toEqual([...names].sort());
      for (const name of names) {
        for (const data of encoded(abi, name)) {
          // Sent from the account the sample arguments deliver to.
          await expect(refuseCalldata([abi], data, false, isTarget, ACCOUNT)).resolves.toBeNull();
          // Inside a multicall only a create run's calls are simulated; the caller there is Multicall3.
          const batched = BATCHED_PAGE_WRITES[abiName]?.includes(name) ?? false;
          await expect(refuseCalldata([abi], data, true, isTarget)).resolves.toBe(
            batched ? null : `The relay does not simulate ${name} inside a multicall.`
          );
        }
      }
    }
  });

  it("simulates inside a multicall exactly a create run's calls, each a page write", () => {
    expect(BATCHED_WRITES.size).toBe(Object.keys(BATCHED_PAGE_WRITES).length);
    for (const [abiName, names] of Object.entries(BATCHED_PAGE_WRITES)) {
      const abi = abiNamed(abiName);
      expect([...(BATCHED_WRITES.get(abi) ?? [])].sort()).toEqual([...names].sort());
      for (const name of names) expect(STREAM_WRITES.get(abi)?.has(name)).toBe(true);
    }
  });

  it("lists exactly the (contract, function) pairs the pages and the SDK send", () => {
    const repo = process.cwd();
    const pageFiles = PAGE_ROOTS.flatMap((root) => sourceFiles(path.join(repo, root)));
    const sdkFiles = sourceFiles(SDK_DIST);
    expect(pageFiles.length).toBeGreaterThan(100);
    expect(sdkFiles.length).toBeGreaterThan(30);
    const pages = scan(pageFiles, repo);
    const sdk = scan(sdkFiles, path.dirname(SDK_DIST));
    // Every site the scan cannot read is an EXPLICIT_CALLS site, and every listed site exists, site for site.
    expect([...pages.unread, ...sdk.unread].sort()).toEqual(
      EXPLICIT_CALLS.flatMap((entry) => entry.sites.map((site) => `${entry.file} ${site}`)).sort()
    );
    for (const entry of EXPLICIT_CALLS.filter((call) => call.union)) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const unions = [...fs.readFileSync(path.join(repo, entry.file), "utf8").matchAll(/functionName:\s*("\w+"(?:\s*\|\s*"\w+")+)/g)];
      expect(unions).toHaveLength(1);
      const members = [...(unions[0]?.[1] ?? "").matchAll(/"(\w+)"/g)].map((member) => member[1]);
      expect(members.sort()).toEqual([...entry.functions].sort());
    }
    const sent = new Set([...pages.pairs, ...sdk.pairs]);
    for (const entry of EXPLICIT_CALLS) {
      for (const name of entry.functions) sent.add(`${entry.abi ?? ""}.${name}`);
    }
    for (const setting of sepoliaR10.governance.settings) {
      const contract = setting.contract.charAt(0).toLowerCase() + setting.contract.slice(1);
      sent.add(`${contract}Abi.${setting.getter.replace("()", "")}`);
    }
    // A create run's batch goes to Multicall3, which is no Stream contract: the relay checks
    // each call inside it against BATCHED_WRITES.
    expect(sent.delete("multicall3Abi.aggregate3")).toBe(true);
    for (const pair of [...sent]) {
      const [abi = "", name = ""] = pair.split(".");
      for (const target of TARGETS_OF[abi] ?? []) {
        const only = TARGETS_ONLY[`${abi} ${target}`];
        if (only && !only.includes(name)) continue;
        if (functions(abiNamed(target), name).length) sent.add(`${target}.${name}`);
      }
    }
    const reads: string[] = [];
    const writes: string[] = [];
    for (const pair of sent) {
      const [abi = "", name = ""] = pair.split(".");
      if (isView(abi, name)) reads.push(pair);
      else if (!(pair in SDK_ONLY)) writes.push(pair);
    }
    const listed = (table: Readonly<Record<string, readonly string[]>>) =>
      Object.entries(table).flatMap(([abi, names]) => names.map((name) => `${abi}.${name}`)).sort();
    expect(reads.sort()).toEqual(listed(PAGE_READS));
    expect(writes.sort()).toEqual(listed(PAGE_WRITES));
    // Every SDK-only pair is one the SDK sends.
    for (const pair of Object.keys(SDK_ONLY)) expect(sent.has(pair)).toBe(true);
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

  it("simulates the edition auctions' claimBid only to the call's own from", async () => {
    const refused = "The relay simulates claimBid only to the call's own from.";
    for (const abi of [sdkAbis.uniformEditionAuctionAbi, sdkAbis.independentEditionAuctionAbi] as Abi[]) {
      const claimBid = (to: string) => encodeFunctionData({ abi, functionName: "claimBid", args: [1n, 2n, to as Hex] } as never);
      await expect(refuseCalldata([abi], claimBid(ACCOUNT), false, isTarget, ACCOUNT)).resolves.toBeNull();
      await expect(refuseCalldata([abi], claimBid(STRANGER), false, isTarget, ACCOUNT)).resolves.toBe(refused);
      await expect(refuseCalldata([abi], claimBid(ACCOUNT), false, isTarget)).resolves.toBe(refused);
    }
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

  it("checks a contract inside a tuple, whether its fields decode by name or by position", async () => {
    const named = [
      {
        type: "function",
        name: "peek",
        stateMutability: "view",
        inputs: [{ name: "f", type: "tuple", components: [{ name: "n", type: "uint256" }, { name: "gizmo", type: "address" }] }],
        outputs: [],
      },
    ] as const satisfies Abi;
    const positional = [
      {
        type: "function",
        name: "peek",
        stateMutability: "view",
        inputs: [{ name: "f", type: "tuple[]", components: [{ type: "uint256" }, { type: "address" }] }],
        outputs: [],
      },
    ] as const satisfies Abi;
    const byName = (address: string) =>
      encodeFunctionData({ abi: named, functionName: "peek", args: [{ n: 1n, gizmo: address as Hex }] });
    const byPosition = (address: string) =>
      encodeFunctionData({ abi: positional, functionName: "peek", args: [[[1n, address as Hex]]] } as never);
    await expect(refuseCalldata([named], byName(STREAM), false, isTarget)).resolves.toBeNull();
    await expect(refuseCalldata([named], byName(STRANGER), false, isTarget)).resolves.toBe(
      "The call's gizmo argument must be a 6529 Stream contract."
    );
    await expect(refuseCalldata([positional], byPosition(STREAM), false, isTarget)).resolves.toBeNull();
    await expect(refuseCalldata([positional], byPosition(STRANGER), false, isTarget)).resolves.toBe(
      "The call's address argument must be a 6529 Stream contract."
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
