/** @jest-environment node */

jest.mock("node:dns/promises", () => ({ lookup: jest.fn() }));
const mockFetch = jest.fn();
jest.mock("undici", () => ({
  Agent: jest.fn(() => ({ dispatch: jest.fn() })),
  fetch: (...args: unknown[]) => mockFetch(...args),
}));

import fs from "node:fs";
import path from "node:path";
import { lookup } from "node:dns/promises";
import type { LookupAddress, LookupAllOptions } from "node:dns";
import type { CcipRequestParameters, Hex } from "viem";
import { sepolia } from "viem/chains";
import { getEtherscanNetwork } from "@/lib/link-preview/etherscan/hosts";
import { createServerPublicClient } from "@/lib/ethereum/serverPublicClient";

const lookupAll: (
  hostname: string,
  options: LookupAllOptions
) => Promise<LookupAddress[]> = lookup;
const mockLookup = jest.mocked(lookupAll);

const SENDER = "0x1111111111111111111111111111111111111111";
const CALL_DATA = "0xabcdef" as Hex;

type CcipRequest = (parameters: CcipRequestParameters) => Promise<Hex>;

function getCcipRequest(client: { readonly ccipRead?: unknown }): CcipRequest {
  const config = client.ccipRead as { readonly request?: unknown } | undefined;
  if (typeof config?.request !== "function") {
    throw new TypeError("Server client has no guarded CCIP-Read request.");
  }
  return config.request as CcipRequest;
}

const request = getCcipRequest(
  createServerPublicClient({ chain: sepolia, timeoutMs: 1_000 })
);

function lookupWith(urls: readonly string[]) {
  return request({ data: CALL_DATA, sender: SENDER, urls });
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { "content-type": "application/json" },
  });
}

describe("createServerPublicClient", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockLookup.mockReset();
    mockLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps the bounded RPC transport and installs the guarded CCIP-Read request", () => {
    const client = createServerPublicClient({
      chain: sepolia,
      timeoutMs: 2_500,
    });

    expect(client.chain.id).toBe(sepolia.id);
    expect(client.transport).toEqual(
      expect.objectContaining({ retryCount: 0, timeout: 2_500 })
    );
    expect(getCcipRequest(client)).toBe(request);
  });

  it("POSTs to gateways without a {data} template and reads JSON data", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: "0x1234" }));

    await expect(lookupWith(["https://gateway.example/lookup"])).resolves.toBe(
      "0x1234"
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://gateway.example/lookup");
    expect(init).toEqual(
      expect.objectContaining({ method: "POST", redirect: "manual" })
    );
    expect(JSON.parse(init.body as string)).toEqual({
      data: CALL_DATA,
      sender: SENDER,
    });
    expect(new Headers(init.headers).get("content-type")).toBe(
      "application/json"
    );
  });

  it("GETs templated gateway URLs and accepts plain hex responses", async () => {
    mockFetch.mockResolvedValue(new Response("0xbeef"));

    await expect(
      lookupWith(["https://gateway.example/{sender}/{data}.json"])
    ).resolves.toBe("0xbeef");
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://gateway.example/${SENDER}/${CALL_DATA}.json`);
    expect(init).toEqual(expect.objectContaining({ method: "GET" }));
    expect(init.body).toBeUndefined();
  });

  it("substitutes every repeated {sender} and {data} placeholder", async () => {
    mockFetch.mockResolvedValue(new Response("0xbeef"));

    await expect(
      lookupWith([
        "https://gateway.example/{sender}/{data}?s={sender}&d={data}",
      ])
    ).resolves.toBe("0xbeef");
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      `https://gateway.example/${SENDER}/${CALL_DATA}?s=${SENDER}&d=${CALL_DATA}`
    );
    expect(init).toEqual(expect.objectContaining({ method: "GET" }));
  });

  it("reports invalid JSON gateway bodies as gateway errors", async () => {
    mockFetch.mockResolvedValue(
      new Response("{not json", {
        headers: { "content-type": "application/json" },
      })
    );

    await expect(
      lookupWith(["https://gateway.example/lookup"])
    ).rejects.toMatchObject({
      name: "HttpRequestError",
      details: "Gateway returned invalid JSON.",
    });
  });

  it("refuses non-HTTPS gateway URLs without resolving or requesting them", async () => {
    await expect(
      lookupWith(["http://gateway.example/{data}", "ftp://gateway.example/"])
    ).rejects.toMatchObject({ name: "HttpRequestError" });
    expect(mockLookup).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("refuses gateways that are not on the public internet", async () => {
    mockLookup.mockResolvedValue([{ address: "10.0.0.8", family: 4 }]);

    await expect(
      lookupWith([
        "https://gateway.example/lookup",
        "https://localhost/lookup",
        "https://192.168.1.10/lookup",
      ])
    ).rejects.toMatchObject({ name: "HttpRequestError" });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("does not follow gateway redirects", async () => {
    mockFetch.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "https://other.example/lookup" },
      })
    );

    await expect(
      lookupWith(["https://gateway.example/lookup"])
    ).rejects.toMatchObject({ name: "HttpRequestError" });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects oversized, failed, or malformed gateway responses and tries the next URL", async () => {
    mockFetch
      .mockResolvedValueOnce(new Response(`0x${"00".repeat(256 * 1024)}`))
      .mockResolvedValueOnce(jsonResponse({ data: "0x1234" }, { status: 500 }))
      .mockResolvedValueOnce(jsonResponse({ data: "not hex" }));

    await expect(
      lookupWith([
        "https://one.example/lookup",
        "https://two.example/lookup",
        "https://three.example/lookup",
      ])
    ).rejects.toMatchObject({ name: "HttpRequestError" });
    expect(mockFetch).toHaveBeenCalledTimes(3);

    mockFetch
      .mockResolvedValueOnce(new Response(`0x${"00".repeat(256 * 1024)}`))
      .mockResolvedValueOnce(jsonResponse({ data: "0x5678" }));
    await expect(
      lookupWith(["https://one.example/lookup", "https://two.example/lookup"])
    ).resolves.toBe("0x5678");
  });

  it("stops after a bounded number of gateway URLs", async () => {
    mockFetch.mockImplementation(() =>
      Promise.resolve(new Response("unavailable", { status: 503 }))
    );

    await expect(
      lookupWith(
        Array.from({ length: 6 }, (_, i) => `https://g${i}.example/lookup`)
      )
    ).rejects.toMatchObject({ name: "HttpRequestError", status: 503 });
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it("times out gateways that never answer", async () => {
    jest.useFakeTimers();
    mockFetch.mockImplementation(() => new Promise<Response>(() => undefined));

    const pending = expect(
      lookupWith(["https://gateway.example/lookup"])
    ).rejects.toMatchObject({ name: "HttpRequestError" });
    await jest.advanceTimersByTimeAsync(4_000);
    await pending;
  });
});

describe("server-side viem clients", () => {
  const projectRoot = path.resolve(__dirname, "../../..");
  const SERVER_SOURCE_ROOTS = ["app", "lib", "services", "helpers", "utils"];
  const FACTORY_FILE = "lib/ethereum/serverPublicClient.ts";
  /**
   * The only files that may create a viem client outside the factory: code
   * that runs in the visitor's browser, where the factory's server-only
   * gateway guard can't go. Each must turn CCIP-Read off in every client it
   * creates, so it never fetches a gateway at all. Any other file goes through
   * the factory and its DNS and IP checks, CCIP-Read off or not.
   */
  const BROWSER_SAFE_CLIENT_FILES: ReadonlySet<string> = new Set([
    // Runs on the server and verifies the Museum in the visitor's browser.
    "lib/museum/onchain/registry.ts",
    // Used only by the governance console, in the browser.
    "lib/provenance-core/client.ts",
  ]);
  const OUTSIDE_FACTORY = "creates a client outside the factory";
  const CCIP_READ_ON = "creates a client with CCIP-Read on";
  const RESOLVES_AVATARS = "resolves avatars with viem";

  /** The source with comments and string contents blanked, offsets kept. */
  const codeOnly = (source: string): string =>
    source.replace(
      /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g,
      (match) => match.replace(/[^\n]/g, " ")
    );

  /**
   * The argument code of every `createPublicClient(...)` call in a source.
   * Calls are found in the raw text, so a commented-out call still counts;
   * their arguments are read without comments or strings, so an option only
   * counts when it is code.
   */
  function createPublicClientArguments(source: string): string[] {
    const code = codeOnly(source);
    return Array.from(source.matchAll(/\bcreatePublicClient\s*\(/g), (call) => {
      const open = call.index + call[0].length;
      let depth = 1;
      let end = open;
      for (; end < code.length && depth > 0; end++) {
        if (code[end] === "(") depth++;
        else if (code[end] === ")") depth--;
      }
      return code.slice(open, end - 1);
    });
  }

  /** Why a source breaks the rule, or null when it keeps it. */
  function clientOffence(file: string, source: string): string | null {
    if (file === FACTORY_FILE) return null;
    if (/\.getEnsAvatar\s*\(/.test(source)) return RESOLVES_AVATARS;
    const calls = createPublicClientArguments(source);
    if (calls.length === 0) return null;
    if (!BROWSER_SAFE_CLIENT_FILES.has(file)) return OUTSIDE_FACTORY;
    return calls.every((args) => /\bccipRead\s*:\s*false\b/.test(args))
      ? null
      : CCIP_READ_ON;
  }

  const readSource = (file: string): string =>
    fs.readFileSync(path.join(projectRoot, file), "utf8");

  function listSourceFiles(directory: string): string[] {
    return fs
      .readdirSync(path.join(projectRoot, directory), { withFileTypes: true })
      .flatMap((entry) => {
        const relative = `${directory}/${entry.name}`;
        if (entry.isDirectory()) {
          return listSourceFiles(relative);
        }
        return /\.tsx?$/.test(entry.name) ? [relative] : [];
      });
  }

  it("are created only through the guarded factory and never resolve avatars with viem", () => {
    const offenders = SERVER_SOURCE_ROOTS.flatMap(listSourceFiles).flatMap(
      (file) => {
        const offence = clientOffence(file, readSource(file));
        return offence === null ? [] : [`${file}: ${offence}`];
      }
    );

    expect(offenders).toEqual([]);
  });

  it("lets only the listed browser-safe files skip the factory, each with CCIP-Read off", () => {
    for (const file of BROWSER_SAFE_CLIENT_FILES) {
      // A listed file that no longer creates a client leaves the list.
      expect(
        createPublicClientArguments(readSource(file)).length
      ).toBeGreaterThan(0);
      expect(clientOffence(file, readSource(file))).toBeNull();
    }

    const off =
      "createPublicClient({ chain, ccipRead: false, transport: http(url) })";
    const on = "createPublicClient({ chain, transport: http(url) })";
    const listed = "lib/museum/onchain/registry.ts";
    // CCIP-Read off doesn't let an unlisted file skip the factory.
    expect(clientOffence("lib/museum/onchain/other.ts", off)).toBe(
      OUTSIDE_FACTORY
    );
    expect(clientOffence("app/api/example/route.ts", off)).toBe(
      OUTSIDE_FACTORY
    );
    // A listed file must turn CCIP-Read off in every client it creates.
    expect(clientOffence(listed, on)).toBe(CCIP_READ_ON);
    expect(clientOffence(listed, `${off}\n${on}`)).toBe(CCIP_READ_ON);
    expect(
      clientOffence(listed, "createPublicClient({ ccipRead: true })")
    ).toBe(CCIP_READ_ON);
    // Only the call's own arguments count, not a ccipRead elsewhere.
    expect(
      clientOffence(listed, `const options = { ccipRead: false };\n${on}`)
    ).toBe(CCIP_READ_ON);
    // Only code counts: not a commented-out option, not text in a string,
    // and an apostrophe in a comment doesn't reach into a later call.
    expect(
      clientOffence(
        listed,
        "createPublicClient({\n  chain,\n  // ccipRead: false,\n  transport: http(url),\n})"
      )
    ).toBe(CCIP_READ_ON);
    expect(
      clientOffence(
        listed,
        'createPublicClient({ chain, label: "ccipRead: false" })'
      )
    ).toBe(CCIP_READ_ON);
    expect(
      clientOffence(
        listed,
        `createPublicClient({\n  // the visitor's browser\n  chain,\n})\n${off}`
      )
    ).toBe(CCIP_READ_ON);
    // The avatar ban holds for listed files too.
    expect(clientOffence(listed, `${off}\nclient.getEnsAvatar({ name })`)).toBe(
      RESOLVES_AVATARS
    );
    expect(clientOffence(listed, off)).toBeNull();
    expect(clientOffence("lib/provenance-core/client.ts", off)).toBeNull();
  });

  it("covers the Etherscan preview and ENS clients", () => {
    process.env["ETHEREUM_RPC_URL"] = "https://eth-mainnet.example.test/v2/k";
    const {
      getEtherscanEnsClient,
      getEtherscanPublicClient,
    } = require("@/app/api/open-graph/etherscan/networkRegistry");

    for (const host of [
      "etherscan.io",
      "sepolia.etherscan.io",
      "hoodi.etherscan.io",
    ]) {
      const network = getEtherscanNetwork(host);
      expect(network).not.toBeNull();
      expect(getCcipRequest(getEtherscanPublicClient(network))).toBe(request);
    }
    expect(
      getCcipRequest(
        getEtherscanEnsClient(getEtherscanNetwork("sepolia.etherscan.io"))
      )
    ).toBe(request);
  });
});
