/**
 * @jest-environment node
 */
jest.mock("server-only", () => ({}), { virtual: true });

const STREAM = "0x1111111111111111111111111111111111111111";
const REGISTRY = "0x2222222222222222222222222222222222222222";
const LISTED_TOKEN = "0x3333333333333333333333333333333333333333";
const STRANGER = "0x4444444444444444444444444444444444444444";
// The test-only open gate: the instance's `addresses` carry it, the SDK's do not.
const OPEN_GATE = "0x6666666666666666666666666666666666666666";
const ACCOUNTS = "0x8888888888888888888888888888888888888888";
const VAULT = "0x9999999999999999999999999999999999999999";
const MANAGER = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const AUCTION = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const DEPLOYER = "0xcccccccccccccccccccccccccccccccccccccccc";
/** Made by DEPLOYER a moment ago, not listed yet. */
const FRESH_TOKEN = "0xdddddddddddddddddddddddddddddddddddddddd";
/** Listed once, now delisted. */
const DELISTED_TOKEN = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";
const EDITIONS_DEPLOYER = "0xc0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0";
/** The registry's directory and work facts. */
const DIRECTORY = "0x1313131313131313131313131313131313131313";
const FACTS = "0x1414141414141414141414141414141414141414";
/** Made by DEPLOYER with another directory, or with other facts: register would refuse both. */
const FOREIGN_DIRECTORY_TOKEN = "0x1515151515151515151515151515151515151515";
const FOREIGN_FACTS_TOKEN = "0x1616161616161616161616161616161616161616";
/** Made by EDITIONS_DEPLOYER: one paired with the listed 1/1, one with a stranger. */
const FRESH_EDITIONS = "0x1717171717171717171717171717171717171717";
const UNPAIRED_EDITIONS = "0x1818181818181818181818181818181818181818";
/** Listed 1/1s an editions contract may name: an ERC-1155, one that has editions, one of a delisted artist. */
const ERC1155_LISTING = "0x1919191919191919191919191919191919191919";
const PAIRED_LISTING = "0x2020202020202020202020202020202020202020";
const DELISTED_ARTIST_LISTING = "0x2121212121212121212121212121212121212121";
/** Made by EDITIONS_DEPLOYER, each failing one of register's partner checks. */
const EDITIONS_ON_ERC1155 = "0x2323232323232323232323232323232323232323";
const EDITIONS_ON_PAIRED = "0x2424242424242424242424242424242424242424";
const EDITIONS_ON_DELISTED = "0x2525252525252525252525252525252525252525";
const EDITIONS_OF_OTHER_ARTIST = "0x2626262626262626262626262626262626262626";
const EDITIONS_OF_DELISTED_ARTIST = "0x2727272727272727272727272727272727272727";
/** Made by DEPLOYER: one by a delisted artist, one read while DEPLOYER's template is suspended. */
const DELISTED_ARTIST_TOKEN = "0x2828282828282828282828282828282828282828";
const SUSPENDED_TEMPLATE_TOKEN = "0x2929292929292929292929292929292929292929";
const ARTIST = 7n;
const OTHER_ARTIST = 9n;
const DELISTED_ARTIST = 8n;
// The instance's governing multisig: named in the SDK's description, but not one of its contracts.
const OWNER = "0x5555555555555555555555555555555555555555";
const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";
const START_BLOCK = 1_000_000n;
const HEAD_BLOCK = 1_200_000n;

const mockReadContract = jest.fn();
const mockRequest = jest.fn();
const mockGetBlockNumber = jest.fn();

jest.mock("@/lib/stream-server/client", () => ({
  getStreamServerClient: () => ({
    readContract: mockReadContract,
    request: mockRequest,
    getBlockNumber: mockGetBlockNumber,
  }),
}));

// A fake keyed RPC URL, as STREAM_RPC_URL could hold: the key is a path segment and a query value.
const KEYED_RPC_URL = "https://eth-sepolia.example-rpc.io/v2/SECRETKEY123?apikey=SECRETQUERY99";
jest.mock("@/config/streamRpcEnv", () => ({ getStreamRpcUrl: () => KEYED_RPC_URL }));

jest.mock("@/lib/stream/instances", () => ({
  allStreamInstances: () => [
    {
      startBlock: START_BLOCK,
      sdk: { addresses: { stream: STREAM, independentRegistry: REGISTRY }, network: OWNER },
      addresses: {
        stream: STREAM,
        independentRegistry: REGISTRY,
        openGate: OPEN_GATE,
        accounts: ACCOUNTS,
        feeVault: VAULT,
        accessManager: MANAGER,
        englishAuction: AUCTION,
        independent721Deployer: DEPLOYER,
        independentEditionsDeployer: EDITIONS_DEPLOYER,
      },
    },
  ],
}));

import {
  accessManagerAbi,
  accountsAbi,
  englishAuctionAbi,
  governedVaultAbi,
  independentStreamDeployerAbi,
  independentStreamRegistryAbi,
  packageRegistryAbi,
  sepoliaOpenGateAbi,
  stream6529Abi,
  streamEditions6529Abi,
} from "@6529-collections/stream-sdk/abis";
import {
  decodeFunctionResult,
  encodeFunctionData,
  encodeFunctionResult,
  multicall3Abi,
  zeroAddress,
  type Abi,
  type Hex,
} from "viem";

import {
  forwardStreamRpc,
  MAX_LOG_RANGE,
  MAX_REQUEST_BYTES,
  MAX_RESPONSE_BYTES,
  parseStreamRpcRequest,
  readStreamRpcBody,
  refuseStreamRpcRequest,
  STREAM_CALL_GAS_CAP,
  STREAM_RPC_METHODS,
  type StreamRpcRequest,
} from "@/lib/stream-server/rpcProxy";

const hex = (value: bigint) => `0x${value.toString(16)}`;

// A read every Stream token answers: ownerOf(1).
const READ = encodeFunctionData({ abi: stream6529Abi, functionName: "ownerOf", args: [1n] });

function calldata(abi: Abi, functionName: string, args: readonly unknown[] = []): Hex {
  return encodeFunctionData({ abi, functionName, args } as never);
}

function request(method: string, params: unknown[]): StreamRpcRequest {
  return { id: 1, method, params };
}

function multicallTo(targets: readonly string[]): string {
  return encodeFunctionData({
    abi: multicall3Abi,
    functionName: "aggregate3",
    args: [targets.map((target) => ({ target: target as `0x${string}`, allowFailure: false, callData: READ }))],
  });
}

/**
 * The registry's and the deployer's answers as the chain returns them: the
 * return value ABI-encoded, then decoded by the ABI the caller passed, as
 * viem's readContract does. LISTED_TOKEN is listed (ACTIVE), DELISTED_TOKEN was
 * (DELISTED), and the _LISTING 1/1s are listed ACTIVE as below. The fresh
 * tokens were made by DEPLOYER (1/1s) or EDITIONS_DEPLOYER (editions); every
 * other address has an all-zero listing (status NONE) and was made by no
 * deployer. DELISTED_ARTIST's account is delisted, and a deployer in
 * suspendedTemplates reads SUSPENDED.
 */
const suspendedTemplates = new Set<string>();
interface FreshToken {
  readonly directory: string;
  readonly artistId: bigint;
  readonly facts?: string;
  readonly stream?: string;
}
const FRESH_1_OF_1: Readonly<Record<string, FreshToken>> = {
  [FRESH_TOKEN]: { directory: DIRECTORY, artistId: ARTIST, facts: FACTS },
  [FOREIGN_DIRECTORY_TOKEN]: { directory: STRANGER, artistId: ARTIST, facts: FACTS },
  [FOREIGN_FACTS_TOKEN]: { directory: DIRECTORY, artistId: ARTIST, facts: STRANGER },
  [DELISTED_ARTIST_TOKEN]: { directory: DIRECTORY, artistId: DELISTED_ARTIST, facts: FACTS },
  [SUSPENDED_TEMPLATE_TOKEN]: { directory: DIRECTORY, artistId: ARTIST, facts: FACTS },
};
const FRESH_EDITIONS_TOKENS: Readonly<Record<string, FreshToken>> = {
  [FRESH_EDITIONS]: { directory: DIRECTORY, artistId: ARTIST, stream: LISTED_TOKEN },
  [UNPAIRED_EDITIONS]: { directory: DIRECTORY, artistId: ARTIST, stream: STRANGER },
  [EDITIONS_ON_ERC1155]: { directory: DIRECTORY, artistId: ARTIST, stream: ERC1155_LISTING },
  [EDITIONS_ON_PAIRED]: { directory: DIRECTORY, artistId: ARTIST, stream: PAIRED_LISTING },
  [EDITIONS_ON_DELISTED]: { directory: DIRECTORY, artistId: ARTIST, stream: DELISTED_TOKEN },
  [EDITIONS_OF_OTHER_ARTIST]: { directory: DIRECTORY, artistId: OTHER_ARTIST, stream: LISTED_TOKEN },
  [EDITIONS_OF_DELISTED_ARTIST]: { directory: DIRECTORY, artistId: DELISTED_ARTIST, stream: DELISTED_ARTIST_LISTING },
};
const LISTINGS: Readonly<Record<string, { status: number; form: number; artistId: bigint; partner: string }>> = {
  [LISTED_TOKEN]: { status: 1, form: 0, artistId: ARTIST, partner: zeroAddress },
  [DELISTED_TOKEN]: { status: 2, form: 0, artistId: ARTIST, partner: zeroAddress },
  [ERC1155_LISTING]: { status: 1, form: 1, artistId: ARTIST, partner: zeroAddress },
  [PAIRED_LISTING]: { status: 1, form: 0, artistId: ARTIST, partner: STRANGER },
  [DELISTED_ARTIST_LISTING]: { status: 1, form: 0, artistId: DELISTED_ARTIST, partner: zeroAddress },
};

function chainAnswer({
  address,
  abi,
  functionName,
  args,
}: {
  address: string;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
}): Promise<unknown> {
  const at = address.toLowerCase();
  const argument = args?.[0];
  const token = typeof argument === "string" ? argument.toLowerCase() : "";
  const fresh = FRESH_1_OF_1[at] ?? FRESH_EDITIONS_TOKENS[at];
  let result: unknown;
  if (at === REGISTRY && functionName === "directory") {
    result = DIRECTORY;
  } else if (at === REGISTRY && functionName === "facts") {
    result = FACTS;
  } else if (at === REGISTRY && functionName === "templateOf") {
    result = { version: 1, form: token === EDITIONS_DEPLOYER ? 2 : 0, status: suspendedTemplates.has(token) ? 2 : 1 };
  } else if (at === REGISTRY && functionName === "isAccountDelisted") {
    result = argument === DELISTED_ARTIST;
  } else if (fresh && ["directory", "artistId", "facts", "stream"].includes(functionName)) {
    const value = fresh[functionName as keyof FreshToken];
    if (value === undefined) return Promise.reject(new Error(`no ${functionName} on ${address}`));
    result = value;
  } else if (at === REGISTRY && functionName === "listingOf") {
    const listing = LISTINGS[token];
    result = listing
      ? { ...listing, feeShare: 5_000, deployer: DEPLOYER }
      : { artistId: 0n, status: 0, form: 0, feeShare: 0, deployer: zeroAddress, partner: zeroAddress };
  } else if (at === DEPLOYER && functionName === "deployed") {
    result = token in FRESH_1_OF_1;
  } else if (at === EDITIONS_DEPLOYER && functionName === "deployed") {
    result = token in FRESH_EDITIONS_TOKENS;
  } else {
    return Promise.reject(new Error(`unexpected read ${functionName} at ${address}`));
  }
  const data = encodeFunctionResult({ abi, functionName, result } as never);
  return Promise.resolve(decodeFunctionResult({ abi, functionName, data } as never));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReadContract.mockImplementation(chainAnswer);
  mockGetBlockNumber.mockResolvedValue(HEAD_BLOCK);
});

describe("parseStreamRpcRequest", () => {
  it("accepts one read request", () => {
    expect(parseStreamRpcRequest(JSON.stringify({ id: 7, method: "eth_blockNumber", params: [] }))).toEqual({
      ok: true,
      request: { id: 7, method: "eth_blockNumber", params: [] },
    });
  });

  it("refuses a batch array", () => {
    const parsed = parseStreamRpcRequest(JSON.stringify([{ id: 1, method: "eth_blockNumber" }]));
    expect(parsed).toMatchObject({ ok: false, message: "One JSON-RPC request per call." });
  });

  it("refuses methods that send or sign", () => {
    for (const method of ["eth_sendRawTransaction", "eth_sendTransaction", "eth_sign", "debug_traceCall"]) {
      expect(parseStreamRpcRequest(JSON.stringify({ id: 2, method, params: [] }))).toMatchObject({
        ok: false,
        id: 2,
        message: "Method not allowed.",
      });
    }
  });

  it("accepts exactly the methods the Stream pages send", () => {
    expect([...STREAM_RPC_METHODS].sort()).toEqual(
      [
        "eth_blockNumber",
        "eth_call",
        "eth_chainId",
        "eth_gasPrice",
        "eth_getBlockByNumber",
        "eth_getLogs",
        "eth_getTransactionByHash",
        "eth_getTransactionCount",
        "eth_getTransactionReceipt",
      ].sort()
    );
    for (const method of STREAM_RPC_METHODS) {
      expect(parseStreamRpcRequest(JSON.stringify({ id: 4, method, params: [] }))).toMatchObject({ ok: true });
    }
  });

  it("refuses general reads the Stream pages never make", () => {
    const general = [
      "eth_getBalance",
      "eth_getCode",
      "eth_estimateGas",
      "eth_getBlockByHash",
      "eth_feeHistory",
      "eth_maxPriorityFeePerGas",
    ];
    for (const method of general) {
      expect(parseStreamRpcRequest(JSON.stringify({ id: 3, method, params: [] }))).toMatchObject({
        ok: false,
        id: 3,
        message: "Method not allowed.",
      });
    }
  });

  it("refuses an oversized body and non-JSON", () => {
    expect(parseStreamRpcRequest("x".repeat(MAX_REQUEST_BYTES + 1))).toMatchObject({ ok: false, message: "Request too large." });
    expect(parseStreamRpcRequest("{nope")).toMatchObject({ ok: false, message: "Not JSON." });
  });
});

describe("readStreamRpcBody", () => {
  it("reads a small body", async () => {
    await expect(readStreamRpcBody(new Request("http://x/", { method: "POST", body: "{\"id\":1}" }))).resolves.toBe("{\"id\":1}");
  });

  it("refuses a declared Content-Length over the cap before reading", async () => {
    const request = new Request("http://x/", {
      method: "POST",
      body: "{}",
      headers: { "content-length": String(MAX_REQUEST_BYTES + 1) },
    });
    await expect(readStreamRpcBody(request)).resolves.toBeNull();
  });

  it("stops reading a stream that runs past the cap", async () => {
    const chunk = new Uint8Array(64 * 1024);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += chunk.byteLength;
        controller.enqueue(chunk);
        if (sent > MAX_REQUEST_BYTES * 4) controller.close();
      },
    });
    const request = new Request("http://x/", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    await expect(readStreamRpcBody(request)).resolves.toBeNull();
    expect(sent).toBeLessThan(MAX_REQUEST_BYTES * 2);
  });
});

describe("refuseStreamRpcRequest: contract calls", () => {
  it("relays a call to an instance contract", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: READ }, "latest"]))).resolves.toBeNull();
  });

  it("relays a call to a token the Independent registry lists", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: LISTED_TOKEN, data: READ }]))).resolves.toBeNull();
  });

  it("refuses a call to any other contract", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STRANGER, data: READ }]))).resolves.toBe(
      "The call does not target a 6529 Stream contract."
    );
  });

  it("relays a delisted token and one a Stream deployer has just made, and asks the chain which tokens are", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: DELISTED_TOKEN, data: READ }]))).resolves.toBeNull();
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: FRESH_TOKEN, data: READ }]))).resolves.toBeNull();
    expect(mockReadContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: REGISTRY, functionName: "listingOf", args: [FRESH_TOKEN] })
    );
    expect(mockReadContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: DEPLOYER, functionName: "deployed", args: [FRESH_TOKEN] })
    );
    // The deployer is a Stream contract, so a deployed() read on it is relayed.
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: DEPLOYER, data: calldata(independentStreamDeployerAbi, "deployed", [FRESH_TOKEN]) }]))).resolves.toBeNull();
  });

  it("relays a freshly deployed token only when it passes register's checks", async () => {
    const reads = (to: string) => refuseStreamRpcRequest(request("eth_call", [{ to, data: READ }]));
    const refused = "The call does not target a 6529 Stream contract.";
    // FRESH_TOKEN (above) has the registry's directory and facts.
    await expect(reads(FRESH_EDITIONS)).resolves.toBeNull();
    await expect(reads(FOREIGN_DIRECTORY_TOKEN)).resolves.toBe(refused);
    await expect(reads(FOREIGN_FACTS_TOKEN)).resolves.toBe(refused);
    await expect(reads(DELISTED_ARTIST_TOKEN)).resolves.toBe(refused);
    // The editions partner: listed, ACTIVE, an ERC-721, the same artist's, without editions.
    await expect(reads(UNPAIRED_EDITIONS)).resolves.toBe(refused);
    await expect(reads(EDITIONS_ON_DELISTED)).resolves.toBe(refused);
    await expect(reads(EDITIONS_ON_ERC1155)).resolves.toBe(refused);
    await expect(reads(EDITIONS_OF_OTHER_ARTIST)).resolves.toBe(refused);
    await expect(reads(EDITIONS_ON_PAIRED)).resolves.toBe(refused);
    await expect(reads(EDITIONS_OF_DELISTED_ARTIST)).resolves.toBe(refused);
    suspendedTemplates.add(DEPLOYER);
    try {
      await expect(reads(SUSPENDED_TEMPLATE_TOKEN)).resolves.toBe(refused);
    } finally {
      suspendedTemplates.delete(DEPLOYER);
    }
    expect(mockReadContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: REGISTRY, functionName: "templateOf", args: [DEPLOYER] })
    );
    expect(mockReadContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: FOREIGN_DIRECTORY_TOKEN, functionName: "directory" })
    );
    expect(mockReadContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: REGISTRY, functionName: "listingOf", args: [STRANGER] })
    );
  });

  it("relays the SDK's content-state reads on the Independent registry", async () => {
    // readContentState reads isBarred and releasedTo with the package registry's ABI (SDK reads/creation.js:203-218).
    const hash = `0x${"ab".repeat(32)}` as Hex;
    for (const data of [
      calldata(packageRegistryAbi, "isBarred", [hash]),
      calldata(packageRegistryAbi, "releasedTo", [LISTED_TOKEN, hash]),
    ]) {
      await expect(refuseStreamRpcRequest(request("eth_call", [{ to: REGISTRY, data }]))).resolves.toBeNull();
    }
  });

  it("refuses a contract when its registry or deployer read fails", async () => {
    const unlisted = "0x1212121212121212121212121212121212121212";
    mockReadContract.mockRejectedValue(new Error("rpc down"));
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: unlisted, data: READ }]))).resolves.toBe(
      "The call does not target a 6529 Stream contract."
    );
  });

  it("refuses a state override or any parameter after the block tag", async () => {
    const override = { [STREAM]: { code: "0x6000" } };
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: READ }, "latest", override]))).resolves.toBe(
      "A call takes only { to, data } and a block tag; state overrides are refused."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: READ }, override]))).resolves.toBe(
      `A call's block must be "latest" or a block number.`
    );
  });

  it("relays a call to the open gate, which only the instance's own addresses name", async () => {
    const gateRead = calldata(sepoliaOpenGateAbi, "SEPOLIA_CHAIN_ID");
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: OPEN_GATE, data: gateRead }]))).resolves.toBeNull();
  });

  it("relays a call at the latest block, or a block from the first block to just past the head", async () => {
    for (const block of [undefined, "latest", hex(START_BLOCK), hex(HEAD_BLOCK), hex(HEAD_BLOCK + 16n)]) {
      const params = block === undefined ? [{ to: STREAM, data: READ }] : [{ to: STREAM, data: READ }, block];
      await expect(refuseStreamRpcRequest(request("eth_call", params))).resolves.toBeNull();
    }
  });

  it("refuses a call before the first block, far past the head, by hash or with another tag", async () => {
    const call = { to: STREAM, data: READ };
    await expect(refuseStreamRpcRequest(request("eth_call", [call, hex(START_BLOCK - 1n)]))).resolves.toBe(
      "A call cannot read before the instances' first block."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [call, hex(HEAD_BLOCK + 17n)]))).resolves.toBe(
      "A call's block is too far past the head."
    );
    for (const block of ["earliest", "pending", "safe", "finalized", "0x", "12", `0x${"a".repeat(64)}`, { blockHash: `0x${"a".repeat(64)}` }, { blockNumber: hex(HEAD_BLOCK) }, null, 1]) {
      await expect(refuseStreamRpcRequest(request("eth_call", [call, block]))).resolves.toBe(
        `A call's block must be "latest" or a block number.`
      );
    }
  });

  it("refuses a call to the governing multisig, which is not one of the instance's contracts", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: OWNER, data: READ }]))).resolves.toBe(
      "The call does not target a 6529 Stream contract."
    );
  });

  it("refuses an input that differs from data, so unchecked calldata never runs", async () => {
    const checked = multicallTo([STREAM]);
    const unchecked = multicallTo([STRANGER]);
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: checked, input: unchecked }]))
    ).resolves.toBe("A call's input must be the same as its data.");
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: READ, input: 7 }]))
    ).resolves.toBe("A call's input must be the same as its data.");
  });

  it("checks input when it is sent alone, or as the same bytes as data", async () => {
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, input: multicallTo([STRANGER]) }]))
    ).resolves.toBe("A call inside the multicall does not target a 6529 Stream contract.");
    const same = multicallTo([STREAM]);
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: same, input: same.toUpperCase().replace("0X", "0x") }]))
    ).resolves.toBeNull();
  });

  it("refuses call fields that are not well-formed", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x1" }]))).resolves.toBe(
      "A call's data must be hex bytes."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: READ, from: "me" }]))).resolves.toBe(
      "A call's from must be an address."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: READ, value: 5 }]))).resolves.toBe(
      "A call's value and gas must be hex quantities."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: READ, gas: "lots" }]))).resolves.toBe(
      "A call's value and gas must be hex quantities."
    );
  });

  it("accepts call data only as whole hex bytes, as the earlier pattern did, and refuses long odd input at once", async () => {
    const HEX_BYTES_REFUSAL = "A call's data must be hex bytes.";
    // The pattern the check replaced, kept here to show both accept and refuse the same strings.
    const earlierPattern = /^0x(?:[0-9a-fA-F]{2})*$/;
    const cases = ["0x", READ, READ.toUpperCase().replace("0X", "0x"), "0x1", "0x123", "0xzz", "0X00", "00", "0x00 ", "0x0g", `${READ}0`];
    for (const data of cases) {
      const refusal = await refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data }]));
      expect([data, refusal === HEX_BYTES_REFUSAL]).toEqual([data, !earlierPattern.test(data)]);
    }
    // Hex of a few hundred kilobytes: the input a repeated-group pattern would backtrack over. The odd
    // one stops at the length check; the even one ends in a stray character, so the scan runs to the end.
    const long = `0x${"a".repeat(400_001)}`;
    const started = performance.now();
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: long }]))).resolves.toBe(HEX_BYTES_REFUSAL);
    expect(`${long}!`.length % 2).toBe(0);
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: `${long}!` }]))).resolves.toBe(
      HEX_BYTES_REFUSAL
    );
    expect(performance.now() - started).toBeLessThan(1000);
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, input: "0x123" }]))).resolves.toBe(
      HEX_BYTES_REFUSAL
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: 5 }]))).resolves.toBe(HEX_BYTES_REFUSAL);
  });

  it("refuses a call without a target", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", []))).resolves.toBe("A call needs { to, data }.");
    await expect(refuseStreamRpcRequest(request("eth_call", [{ data: READ }]))).resolves.toBe(
      "The call does not target a 6529 Stream contract."
    );
  });

  it("relays a multicall whose every call targets a Stream contract", async () => {
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: multicallTo([STREAM, LISTED_TOKEN]) }]))
    ).resolves.toBeNull();
  });

  it("refuses a multicall that reaches any other contract", async () => {
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: multicallTo([STREAM, STRANGER]) }]))
    ).resolves.toBe("A call inside the multicall does not target a 6529 Stream contract.");
  });

  it("refuses a multicall that calls Multicall3 again, in either nesting form", async () => {
    // aggregate3 inside aggregate3: the inner call would reach any contract.
    const inner = encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [[{ target: STRANGER as `0x${string}`, allowFailure: false, callData: "0x" }]],
    });
    const nestedAggregate = encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [[{ target: MULTICALL3 as `0x${string}`, allowFailure: false, callData: inner }]],
    });
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: nestedAggregate }]))).resolves.toBe(
      "A multicall may not call Multicall3 again."
    );
    // getEthBalance inside aggregate3: any address's balance.
    const balance = encodeFunctionData({ abi: multicall3Abi, functionName: "getEthBalance", args: [STRANGER as `0x${string}`] });
    const nestedBalance = encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [[{ target: MULTICALL3.toLowerCase() as `0x${string}`, allowFailure: false, callData: balance }]],
    });
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: nestedBalance }]))).resolves.toBe(
      "A multicall may not call Multicall3 again."
    );
  });

  it("refuses Multicall3 functions other than aggregate3", async () => {
    const balance = encodeFunctionData({ abi: multicall3Abi, functionName: "getEthBalance", args: [STRANGER as `0x${string}`] });
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: balance }]))).resolves.toBe(
      "Multicall3 is relayed only for aggregate3."
    );
    const timestamp = encodeFunctionData({ abi: multicall3Abi, functionName: "getCurrentBlockTimestamp" });
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: timestamp }]))).resolves.toBe(
      "Multicall3 is relayed only for aggregate3."
    );
  });

  it("refuses a Multicall3 call it cannot decode", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: "0xdeadbeef" }]))).resolves.toBe(
      "Multicall3 is relayed only for aggregate3."
    );
  });
});

describe("refuseStreamRpcRequest: a nonce read", () => {
  const ACCOUNT = "0x7777777777777777777777777777777777777777";

  it("relays an account's confirmed transaction count", async () => {
    await expect(refuseStreamRpcRequest(request("eth_getTransactionCount", [ACCOUNT, "latest"]))).resolves.toBeNull();
    await expect(refuseStreamRpcRequest(request("eth_getTransactionCount", [ACCOUNT]))).resolves.toBeNull();
  });

  it("refuses any other block, a missing account and extra parameters", async () => {
    await expect(refuseStreamRpcRequest(request("eth_getTransactionCount", [ACCOUNT, "pending"]))).resolves.toBe(
      'A nonce read must ask for "latest".'
    );
    await expect(refuseStreamRpcRequest(request("eth_getTransactionCount", [ACCOUNT, "0x10"]))).resolves.toBe(
      'A nonce read must ask for "latest".'
    );
    const malformed = "A nonce read takes an address and a block tag.";
    await expect(refuseStreamRpcRequest(request("eth_getTransactionCount", []))).resolves.toBe(malformed);
    await expect(refuseStreamRpcRequest(request("eth_getTransactionCount", ["0x1234", "latest"]))).resolves.toBe(malformed);
    await expect(refuseStreamRpcRequest(request("eth_getTransactionCount", [ACCOUNT, "latest", {}]))).resolves.toBe(malformed);
  });
});

describe("refuseStreamRpcRequest: what a call runs", () => {
  const call = (to: string, data: Hex, from?: string) =>
    refuseStreamRpcRequest(request("eth_call", [from ? { to, data, from } : { to, data }, "latest"]));
  const ACCOUNT = "0x7777777777777777777777777777777777777777";

  it("relays the reads and the simulated writes the pages send", async () => {
    const reads: readonly [string, Hex][] = [
      [STREAM, calldata(stream6529Abi, "ownerOf", [1n])],
      [STREAM, calldata(stream6529Abi, "tokenURI", [1n])],
      [LISTED_TOKEN, READ],
      // templateOf names a deployer, which must be a Stream contract.
      [REGISTRY, calldata(independentStreamRegistryAbi, "templateOf", [DEPLOYER])],
      [OPEN_GATE, calldata(sepoliaOpenGateAbi, "SEPOLIA_CHAIN_ID")],
    ];
    for (const [to, data] of reads) await expect(call(to, data)).resolves.toBeNull();
    await expect(call(MULTICALL3, multicallTo([STREAM, LISTED_TOKEN]) as Hex)).resolves.toBeNull();
    // A simulated write the pages send: the curated flow's createCollection on the open gate.
    const create = calldata(sepoliaOpenGateAbi, "createCollection", ["Test", `0x${"00".repeat(32)}`]);
    await expect(call(OPEN_GATE, create, ACCOUNT)).resolves.toBeNull();
    // A write the pages never send.
    await expect(call(STREAM, calldata(stream6529Abi, "approve", [ACCOUNT, 1n]), ACCOUNT)).resolves.toBe(
      "The relay does not simulate approve."
    );
  });

  it("simulates a create run's calls inside a multicall, and no other write", async () => {
    const batch = (calls: readonly (readonly [string, Hex])[]) =>
      encodeFunctionData({
        abi: multicall3Abi,
        functionName: "aggregate3",
        args: [calls.map(([target, callData]) => ({ target: target as `0x${string}`, allowFailure: false, callData }))],
      });
    // A sale start, after a read: what a create run sends as one transaction.
    const start = calldata(englishAuctionAbi, "start", [LISTED_TOKEN, "0x1234"]);
    await expect(call(MULTICALL3, batch([[STREAM, READ], [AUCTION, start]]), ACCOUNT)).resolves.toBeNull();
    // The same address checks as at the top level.
    const strangerStart = calldata(englishAuctionAbi, "start", [STRANGER, "0x1234"]);
    await expect(call(MULTICALL3, batch([[AUCTION, strangerStart]]), ACCOUNT)).resolves.toBe(
      "Inside the multicall: The call's token argument must be a 6529 Stream contract."
    );
    // A page write that is not part of a create run stays out of a multicall.
    const bid = calldata(englishAuctionAbi, "bid", [1n, ACCOUNT]);
    await expect(call(MULTICALL3, batch([[AUCTION, start], [AUCTION, bid]]), ACCOUNT)).resolves.toBe(
      "Inside the multicall: The relay does not simulate bid inside a multicall."
    );
    const create = calldata(sepoliaOpenGateAbi, "createCollection", ["Test", `0x${"00".repeat(32)}`]);
    await expect(call(MULTICALL3, batch([[OPEN_GATE, create]]), ACCOUNT)).resolves.toBe(
      "Inside the multicall: The relay does not simulate createCollection inside a multicall."
    );
    // A write the pages never send is refused there as everywhere.
    const approve = calldata(stream6529Abi, "approve", [ACCOUNT, 1n]);
    await expect(call(MULTICALL3, batch([[STREAM, approve]]), ACCOUNT)).resolves.toBe(
      "Inside the multicall: The relay does not simulate approve."
    );
  });

  it("refuses calldata that is not a function of the target's ABI", async () => {
    await expect(call(STREAM, "0x")).resolves.toBe("The call is not a function of its 6529 Stream contract.");
    await expect(call(STREAM, "0xdeadbeef")).resolves.toBe("The call is not a function of its 6529 Stream contract.");
    // A real function, but of another contract's ABI.
    await expect(call(STREAM, calldata(englishAuctionAbi, "bid", [1n, ACCOUNT]))).resolves.toBe(
      "The call is not a function of its 6529 Stream contract."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM }]))).resolves.toBe("A call must name a function.");
  });

  it("simulates claimDelivery only to the call's own from", async () => {
    const claimDelivery = (to: string) => calldata(englishAuctionAbi, "claimDelivery", [1n, to as Hex]);
    const refused = "The relay simulates claimDelivery only to the call's own from.";
    await expect(call(AUCTION, claimDelivery(ACCOUNT), ACCOUNT)).resolves.toBeNull();
    await expect(call(AUCTION, claimDelivery(STRANGER), ACCOUNT)).resolves.toBe(refused);
    await expect(call(AUCTION, claimDelivery(ACCOUNT))).resolves.toBe(refused);
  });

  it("refuses token transfers, whose receiver callback would run the caller's contract", async () => {
    const transfer1155 = calldata(streamEditions6529Abi, "safeTransferFrom", [ACCOUNT, STRANGER, 0n, 0n, "0x1234"]);
    // The editions ABI's transfer, sent to a contract read by that ABI: the listed token takes the editions ABI too.
    await expect(call(LISTED_TOKEN, transfer1155, ACCOUNT)).resolves.toBe("The relay does not run safeTransferFrom.");
    const transfer721 = encodeFunctionData({
      abi: stream6529Abi,
      functionName: "safeTransferFrom",
      args: [ACCOUNT, STRANGER, 1n, "0x1234"],
    });
    await expect(call(STREAM, transfer721, ACCOUNT)).resolves.toBe("The relay does not run safeTransferFrom.");
    // Inside a multicall too.
    const wrapped = encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [[{ target: STREAM as `0x${string}`, allowFailure: true, callData: transfer721 }]],
    });
    await expect(call(MULTICALL3, wrapped)).resolves.toBe("Inside the multicall: The relay does not run safeTransferFrom.");
  });

  it("refuses execute and forward, whatever their arguments", async () => {
    await expect(call(MANAGER, calldata(accessManagerAbi, "execute", [STREAM, READ]))).resolves.toBe(
      "The relay does not run execute."
    );
    for (const asset of [STRANGER, zeroAddress]) {
      await expect(call(VAULT, calldata(governedVaultAbi, "forward", [asset, 1n]), ACCOUNT)).resolves.toBe(
        "The relay does not run forward."
      );
    }
  });

  it("refuses a read whose contract argument is not a Stream contract, and keeps account arguments free", async () => {
    const isArtist = (token: string, account: string) => calldata(accountsAbi, "isArtist", [token, 1n, account]);
    // Accounts.isArtist calls `token`; `account` is a storage key.
    await expect(call(ACCOUNTS, isArtist(STREAM, STRANGER))).resolves.toBeNull();
    await expect(call(ACCOUNTS, isArtist(LISTED_TOKEN, ACCOUNT))).resolves.toBeNull();
    // Zero stands for ETH only as an asset or currency; a zero token is refused.
    await expect(call(ACCOUNTS, isArtist(zeroAddress, ACCOUNT))).resolves.toBe(
      "The call's token argument must be a 6529 Stream contract."
    );
    await expect(call(ACCOUNTS, isArtist(STRANGER, ACCOUNT))).resolves.toBe(
      "The call's token argument must be a 6529 Stream contract."
    );
    // Multicall3 is a call target, never a contract argument.
    await expect(call(ACCOUNTS, isArtist(MULTICALL3, ACCOUNT))).resolves.toBe(
      "The call's token argument must be a 6529 Stream contract."
    );
    // The same rule inside a multicall.
    const wrapped = encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [[{ target: ACCOUNTS as `0x${string}`, allowFailure: true, callData: isArtist(STRANGER, ACCOUNT) }]],
    });
    await expect(call(MULTICALL3, wrapped)).resolves.toBe(
      "Inside the multicall: The call's token argument must be a 6529 Stream contract."
    );
  });

  it("refuses every call to an instance contract the relay has no ABI for", async () => {
    const { refuseCalldata } = await import("@/lib/stream-server/callRules");
    await expect(refuseCalldata([], READ, false, async () => true)).resolves.toBe(
      "That 6529 Stream contract takes no calls through the relay."
    );
  });
});

describe("refuseStreamRpcRequest: block reads", () => {
  it("relays the latest block, and a block near the head with its transactions", async () => {
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", ["latest", false]))).resolves.toBeNull();
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK), true]))).resolves.toBeNull();
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK - 64n), true]))).resolves.toBeNull();
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK + 16n), false]))).resolves.toBeNull();
  });

  it("refuses an old or far-future block, other tags and extra parameters", async () => {
    const window = "A block read must be within 64 blocks of the head.";
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK - 65n), true]))).resolves.toBe(window);
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK + 17n), false]))).resolves.toBe(window);
    for (const tag of ["earliest", "pending", "safe", 5, undefined]) {
      await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [tag, false]))).resolves.toBe(
        'A block read must ask for "latest" or a block number.'
      );
    }
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", ["latest", "yes"]))).resolves.toBe(
      "A block read's second parameter must be true or false."
    );
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", ["latest", false, 1]))).resolves.toBe(
      "A block read takes a block and a transactions flag only."
    );
  });
});

describe("refuseStreamRpcRequest: log scans", () => {
  const scan = (filter: Record<string, unknown>) => refuseStreamRpcRequest(request("eth_getLogs", [filter]));

  it("relays a bounded scan of a Stream contract", async () => {
    await expect(scan({ address: STREAM, fromBlock: hex(START_BLOCK), toBlock: hex(START_BLOCK + 45_000n) })).resolves.toBeNull();
    await expect(scan({ address: [STREAM], fromBlock: hex(HEAD_BLOCK - 10n), toBlock: "latest" })).resolves.toBeNull();
  });

  it("refuses a scan that names no contract, or another contract", async () => {
    await expect(scan({ fromBlock: hex(START_BLOCK) })).resolves.toBe("A log scan must name its contract address.");
    await expect(scan({ address: [], fromBlock: hex(START_BLOCK) })).resolves.toBe("A log scan must name its contract address.");
    await expect(scan({ address: [STREAM, STRANGER], fromBlock: hex(START_BLOCK) })).resolves.toBe(
      "The log scan does not target a 6529 Stream contract."
    );
  });

  it("refuses a scan wider than the limit", async () => {
    await expect(
      scan({ address: STREAM, fromBlock: hex(START_BLOCK), toBlock: hex(START_BLOCK + MAX_LOG_RANGE + 1n) })
    ).resolves.toBe(`A log scan may cover at most ${MAX_LOG_RANGE.toString()} blocks.`);
    // From the start block to the head (200,000 blocks) is too wide too.
    await expect(scan({ address: STREAM, fromBlock: hex(START_BLOCK), toBlock: "latest" })).resolves.toBe(
      `A log scan may cover at most ${MAX_LOG_RANGE.toString()} blocks.`
    );
  });

  it("refuses scans before the first block, by hash, backwards, or without a numeric start", async () => {
    await expect(scan({ address: STREAM, fromBlock: hex(START_BLOCK - 1n), toBlock: hex(START_BLOCK) })).resolves.toBe(
      "A log scan cannot start before the instances' first block."
    );
    await expect(scan({ address: STREAM, blockHash: `0x${"ab".repeat(32)}` })).resolves.toBe("A log scan must use a block range.");
    await expect(scan({ address: STREAM, fromBlock: hex(START_BLOCK + 10n), toBlock: hex(START_BLOCK) })).resolves.toBe(
      "A log scan's toBlock is before its fromBlock."
    );
    await expect(scan({ address: STREAM, fromBlock: "earliest" })).resolves.toBe("A log scan needs a numeric fromBlock.");
    await expect(scan({ address: STREAM })).resolves.toBe("A log scan needs a numeric fromBlock.");
  });
});

describe("forwardStreamRpc", () => {
  it("relays the answer", async () => {
    mockRequest.mockResolvedValueOnce("0x10");
    await expect(forwardStreamRpc(request("eth_blockNumber", []))).resolves.toEqual({ jsonrpc: "2.0", id: 1, result: "0x10" });
  });

  it("sends an eth_call upstream as a call object rebuilt from its checked fields only", async () => {
    mockRequest.mockResolvedValueOnce("0x");
    const from = "0x6666666666666666666666666666666666666666";
    await forwardStreamRpc(
      request("eth_call", [
        { to: STREAM, data: "0xabcd", input: "0xabcd", from, value: "0x1", gas: "0x5208", nonce: "0x9", accessList: [] },
        "latest",
      ])
    );
    expect(mockRequest).toHaveBeenCalledWith({
      method: "eth_call",
      params: [{ to: STREAM, data: "0xabcd", from, value: "0x1", gas: "0x5208" }, "latest"],
    });
  });

  it("sends a call given only input upstream as data", async () => {
    mockRequest.mockResolvedValueOnce("0x");
    await forwardStreamRpc(request("eth_call", [{ to: STREAM, input: "0xabcd" }]));
    expect(mockRequest).toHaveBeenCalledWith({
      method: "eth_call",
      params: [{ to: STREAM, data: "0xabcd", gas: `0x${STREAM_CALL_GAS_CAP.toString(16)}` }],
    });
  });

  it("sends every eth_call with the gas cap, or the caller's gas when lower", async () => {
    const cap = `0x${STREAM_CALL_GAS_CAP.toString(16)}`;
    for (const [gas, sent] of [
      [undefined, cap],
      [`0x${(STREAM_CALL_GAS_CAP + 1n).toString(16)}`, cap],
      [`0x${"f".repeat(64)}`, cap],
      ["0x5208", "0x5208"],
    ] as const) {
      mockRequest.mockResolvedValueOnce("0x");
      await forwardStreamRpc(request("eth_call", [gas === undefined ? { to: STREAM, data: READ } : { to: STREAM, data: READ, gas }, "latest"]));
      expect(mockRequest).toHaveBeenLastCalledWith({ method: "eth_call", params: [{ to: STREAM, data: READ, gas: sent }, "latest"] });
    }
    // A multicall is one call: the cap covers all of it.
    mockRequest.mockResolvedValueOnce("0x");
    const batch = multicallTo([STREAM, LISTED_TOKEN]);
    await forwardStreamRpc(request("eth_call", [{ to: MULTICALL3, data: batch }, "latest"]));
    expect(mockRequest).toHaveBeenLastCalledWith({ method: "eth_call", params: [{ to: MULTICALL3, data: batch, gas: cap }, "latest"] });
  });

  it("passes the RPC's own reason and revert data back", async () => {
    mockRequest.mockRejectedValueOnce(Object.assign(new Error("x"), { code: 3, details: "execution reverted", data: "0x08c379a0" }));
    await expect(forwardStreamRpc(request("eth_call", [{ to: STREAM }]))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      error: { code: 3, message: "execution reverted", data: "0x08c379a0" },
    });
  });

  const leakCheck = (answer: Record<string, unknown>) => {
    const text = JSON.stringify(answer);
    for (const secret of ["SECRETKEY123", "SECRETQUERY99", "example-rpc.io"]) expect(text).not.toContain(secret);
  };

  it("never relays an upstream URL, such as a keyed RPC URL, in an error", async () => {
    mockRequest.mockRejectedValueOnce(
      Object.assign(new Error(`HTTP request failed. URL: ${KEYED_RPC_URL}`), {
        code: -32603,
        details: `rate limited at ${KEYED_RPC_URL}`,
        data: `see ${KEYED_RPC_URL}`,
      })
    );
    const answer = await forwardStreamRpc(request("eth_blockNumber", []));
    leakCheck(answer);
    // Text data is dropped: only hex revert data is relayed.
    expect(answer).toEqual({ jsonrpc: "2.0", id: 1, error: { code: -32603, message: "rate limited at [rpc]" } });
  });

  it("removes the configured URL's key and host when they appear on their own", async () => {
    mockRequest.mockRejectedValueOnce(
      Object.assign(new Error("x"), { code: -32000, details: "invalid api key SECRETKEY123 for eth-sepolia.example-rpc.io (SECRETQUERY99)" })
    );
    const answer = await forwardStreamRpc(request("eth_blockNumber", []));
    leakCheck(answer);
    expect(answer).toEqual({ jsonrpc: "2.0", id: 1, error: { code: -32000, message: "invalid api key [rpc] for [rpc] ([rpc])" } });
  });

  it("removes ws:// and wss:// URLs too", async () => {
    mockRequest.mockRejectedValueOnce(
      Object.assign(new Error("x"), { code: -32603, details: "socket closed: wss://other.example/ws/abc and ws://plain.example/x" })
    );
    await expect(forwardStreamRpc(request("eth_blockNumber", []))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32603, message: "socket closed: [rpc] and [rpc]" },
    });
  });

  it("drops error data that is not hex, such as objects carrying the URL", async () => {
    mockRequest.mockRejectedValueOnce(
      Object.assign(new Error("x"), { code: -32603, details: "failed", data: { url: KEYED_RPC_URL, list: [KEYED_RPC_URL] } })
    );
    const answer = await forwardStreamRpc(request("eth_blockNumber", []));
    leakCheck(answer);
    expect(answer).toEqual({ jsonrpc: "2.0", id: 1, error: { code: -32603, message: "failed" } });
  });

  it("keeps hex revert data as it is", async () => {
    mockRequest.mockRejectedValueOnce(Object.assign(new Error("x"), { code: 3, details: "execution reverted", data: "0xdeadbeef" }));
    await expect(forwardStreamRpc(request("eth_call", [{ to: STREAM }]))).resolves.toMatchObject({ error: { data: "0xdeadbeef" } });
  });

  it("drops revert data over the answer cap and keeps the reason", async () => {
    const huge = `0x${"ab".repeat(MAX_RESPONSE_BYTES / 2)}`;
    mockRequest.mockRejectedValueOnce(Object.assign(new Error("x"), { code: 3, details: "execution reverted", data: huge }));
    await expect(forwardStreamRpc(request("eth_call", [{ to: STREAM }]))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      error: { code: 3, message: "execution reverted" },
    });
  });

  it("does not relay an answer over the size cap", async () => {
    mockRequest.mockResolvedValueOnce("x".repeat(MAX_RESPONSE_BYTES + 1));
    await expect(forwardStreamRpc(request("eth_getLogs", [{}]))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32603, message: "The answer is too large to relay." },
    });
  });

  it("asks for a mined receipt once", async () => {
    const hash = `0x${"cd".repeat(32)}`;
    mockRequest.mockResolvedValueOnce({ status: "0x1" });
    await forwardStreamRpc(request("eth_getTransactionReceipt", [hash]));
    await expect(forwardStreamRpc(request("eth_getTransactionReceipt", [hash.toUpperCase().replace("0X", "0x")]))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      result: { status: "0x1" },
    });
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
});
