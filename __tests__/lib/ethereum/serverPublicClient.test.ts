/** @jest-environment node */

jest.mock("node:dns/promises", () => ({ lookup: jest.fn() }));
const mockFetch = jest.fn();
jest.mock("undici", () => ({
  Agent: jest.fn(() => ({ dispatch: jest.fn() })),
  fetch: (...args: unknown[]) => mockFetch(...args),
}));

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { buildSync } from "esbuild";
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

  it("preserves RPC retries and request accounting without changing the guarded gateway", async () => {
    const onFetchRequest = jest.fn();
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse({ jsonrpc: "2.0", id: 1, result: "0xaa36a7" })
      );
    try {
      const client = createServerPublicClient({
        chain: sepolia,
        rpcUrl: "https://rpc.example.test",
        timeoutMs: 15_000,
        retryCount: 4,
        retryDelay: 250,
        onFetchRequest,
      });
      expect(client.transport).toEqual(
        expect.objectContaining({
          retryCount: 4,
          retryDelay: 250,
          timeout: 15_000,
        })
      );
      expect(getCcipRequest(client)).toBe(request);
      await expect(client.getChainId()).resolves.toBe(sepolia.id);
      expect(onFetchRequest).toHaveBeenCalledTimes(1);
    } finally {
      fetch.mockRestore();
    }
  });

  describe("a first RPC URL shared by the clients of one job", () => {
    const FIRST = "https://first.example.test";
    const SECOND = "https://second.example.test";
    const options = (state: { failed: boolean }) => ({
      chain: sepolia,
      rpcUrl: FIRST,
      fallbackRpcUrls: [SECOND],
      timeoutMs: 1_000,
      firstRpcUrlState: state,
    });

    /** Answers eth_chainId, with `firstAnswer` in place of the first URL's answer. */
    function rpcFetch(asked: string[], firstAnswer: () => Promise<Response>) {
      return jest
        .spyOn(globalThis, "fetch")
        .mockImplementation(async (input) => {
          // fetch gets the URL with a trailing slash; its origin is the endpoint.
          const origin = new URL(String(input)).origin;
          asked.push(origin);
          if (origin === FIRST) return firstAnswer();
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0xaa36a7" });
        });
    }

    it("skips that URL for every later request once it fails", async () => {
      const asked: string[] = [];
      const fetch = rpcFetch(asked, () =>
        Promise.reject(new TypeError("fetch failed"))
      );
      try {
        const state = { failed: false };
        await expect(
          createServerPublicClient(options(state)).getChainId()
        ).resolves.toBe(sepolia.id);
        expect(asked).toEqual([FIRST, SECOND]);
        expect(state.failed).toBe(true);
        // Another client of the same job goes straight to the next URL.
        await expect(
          createServerPublicClient(options(state)).getChainId()
        ).resolves.toBe(sepolia.id);
        expect(asked).toEqual([FIRST, SECOND, SECOND]);
      } finally {
        fetch.mockRestore();
      }
    });

    it("skips that URL once a request to it stalls after its headers", async () => {
      const asked: string[] = [];
      // Headers arrive, and the body never does: viem's own timeout has ended.
      const fetch = rpcFetch(
        asked,
        async () =>
          new Response(new ReadableStream({ start: () => undefined }), {
            headers: { "content-type": "application/json" },
          })
      );
      try {
        const state = { failed: false };
        await expect(
          createServerPublicClient({
            ...options(state),
            timeoutMs: 50,
          }).getChainId()
        ).resolves.toBe(sepolia.id);
        expect(state.failed).toBe(true);
        expect(asked).toEqual([FIRST, SECOND]);
      } finally {
        fetch.mockRestore();
      }
    });

    it("keeps asking that URL while it answers", async () => {
      const asked: string[] = [];
      const fetch = rpcFetch(asked, async () =>
        jsonResponse({ jsonrpc: "2.0", id: 1, result: "0xaa36a7" })
      );
      try {
        const state = { failed: false };
        const client = createServerPublicClient(options(state));
        await expect(client.getChainId()).resolves.toBe(sepolia.id);
        await expect(
          createServerPublicClient(options(state)).getChainId()
        ).resolves.toBe(sepolia.id);
        expect(state.failed).toBe(false);
        expect(asked).toEqual([FIRST, FIRST]);
      } finally {
        fetch.mockRestore();
      }
    });

    it("keeps asking that URL after a revert, which is an answer", async () => {
      const asked: string[] = [];
      const fetch = rpcFetch(asked, async () =>
        jsonResponse({
          jsonrpc: "2.0",
          id: 1,
          error: { code: 3, message: "execution reverted", data: "0x" },
        })
      );
      try {
        const state = { failed: false };
        await expect(
          createServerPublicClient(options(state)).getChainId()
        ).rejects.toThrow(/execution reverted/u);
        expect(state.failed).toBe(false);
        expect(asked).toEqual([FIRST]);
      } finally {
        fetch.mockRestore();
      }
    });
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
  const SERVER_SOURCE_ROOTS = [
    "app",
    "components",
    "config",
    "contexts",
    "helpers",
    "hooks",
    "lib",
    "services",
    "utils",
    "wagmiConfig",
  ];
  const BROWSER_CLIENT = "lib/provenance-governance/browserClient.ts";
  const MUSEUM_BROWSER_CLIENT = "lib/museum/onchain/browserClient.ts";
  // The 6529 Stream Sepolia test pages read Sepolia from the visitor's browser.
  const STREAM_BROWSER_CLIENT = "lib/stream/client.ts";
  const VENDORED_CLIENT = "lib/provenance-core/client.ts";
  const VENDORED_BARREL = "lib/provenance-core/index.ts";
  const FACTORY_FILE = "lib/ethereum/serverPublicClient.ts";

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
    const offenders = SERVER_SOURCE_ROOTS.flatMap(listSourceFiles).filter(
      (file) =>
        file !== FACTORY_FILE &&
        file !== VENDORED_CLIENT &&
        file !== MUSEUM_BROWSER_CLIENT &&
        file !== STREAM_BROWSER_CLIENT &&
        /\bcreatePublicClient\s*\(|\.getEnsAvatar\s*\(/.test(
          fs.readFileSync(path.join(projectRoot, file), "utf8")
        )
    );

    expect(offenders).toEqual([]);
  });

  it("confines the unchanged provenance client to an enforced browser boundary", () => {
    const browserSource = fs.readFileSync(
      path.join(projectRoot, BROWSER_CLIENT),
      "utf8"
    );
    expect(browserSource).toMatch(/^import ["']client-only["'];/u);
    expect(
      fs.readFileSync(path.join(projectRoot, MUSEUM_BROWSER_CLIENT), "utf8")
    ).toMatch(/^import ["']client-only["'];/u);
    expect(
      fs.readFileSync(path.join(projectRoot, STREAM_BROWSER_CLIENT), "utf8")
    ).toMatch(/^import ["']client-only["'];/u);
    const files = SERVER_SOURCE_ROOTS.flatMap(listSourceFiles);
    const importsOf = new Map(
      files.map((file) => [file, valueImports(file)] as const)
    );
    const offenders: string[] = [];
    for (const [file, targets] of importsOf) {
      for (const target of targets) {
        if (
          target === "lib/provenance-core" ||
          target === VENDORED_BARREL ||
          (target === VENDORED_CLIENT &&
            file !== BROWSER_CLIENT &&
            file !== VENDORED_BARREL &&
            !isVendored(file))
        ) {
          offenders.push(file);
        }
      }
    }
    expect(offenders).toEqual([]);

    // The package's own modules may import its client (its read helpers take the block number
    // from it). Code outside the package may import such a module only behind a browser boundary,
    // so the client never reaches a server bundle through the package either.
    const reaching = new Map<string, boolean>();
    const reachesClient = (file: string): boolean => {
      if (file === VENDORED_CLIENT) return true;
      const known = reaching.get(file);
      if (known !== undefined) return known;
      reaching.set(file, false);
      const result = (importsOf.get(file) ?? []).some(reachesClient);
      reaching.set(file, result);
      return result;
    };
    const unbounded = [...importsOf]
      .filter(
        ([file, targets]) =>
          !isVendored(file) &&
          targets.some((target) => isVendored(target) && reachesClient(target))
      )
      .map(([file]) => file)
      .filter(
        (file) =>
          !/^(?:["']use client["'];?|import ["']client-only["'];)/u.test(
            fs.readFileSync(path.join(projectRoot, file), "utf8")
          )
      );
    expect(unbounded).toEqual([]);
  });

  function isVendored(file: string): boolean {
    return file.startsWith("lib/provenance-core/");
  }

  /**
   * What a file imports, static and dynamic, as resolved local paths. A specifier the file
   * imports only with `import type` or `export type` is left out: the compiler erases it.
   */
  function valueImports(file: string): string[] {
    const text = fs.readFileSync(path.join(projectRoot, file), "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
    const typeOnly = new Set<string>();
    const values = new Set<string>();
    for (const statement of source.statements) {
      if (
        (ts.isImportDeclaration(statement) ||
          ts.isExportDeclaration(statement)) &&
        statement.moduleSpecifier !== undefined &&
        ts.isStringLiteral(statement.moduleSpecifier)
      ) {
        const isType = ts.isImportDeclaration(statement)
          ? statement.importClause?.isTypeOnly === true
          : statement.isTypeOnly;
        (isType ? typeOnly : values).add(statement.moduleSpecifier.text);
      }
    }
    return ts
      .preProcessFile(text, true, true)
      .importedFiles.map(({ fileName }) => fileName)
      .filter((specifier) => values.has(specifier) || !typeOnly.has(specifier))
      .map((specifier) => {
        const target = resolveLocalImport(file, specifier);
        const folderIndex = target.replace(/\.ts$/u, "/index.ts");
        return target !== "lib/provenance-core" &&
          !fs.existsSync(path.join(projectRoot, target)) &&
          fs.existsSync(path.join(projectRoot, folderIndex))
          ? folderIndex
          : target;
      });
  }

  it.each([
    "@/lib/provenance-core/",
    "../provenance-core/",
    "lib/provenance-core//",
  ])(
    "recognizes the forbidden package root with a trailing separator: %s",
    (specifier) => {
      expect(resolveLocalImport(BROWSER_CLIENT, specifier)).toBe(
        "lib/provenance-core"
      );
    }
  );

  it("bundles Museum verification for the browser without the server transport", () => {
    const bundle = buildSync({
      absWorkingDir: projectRoot,
      entryPoints: ["app/museum/network/_home/verifyInBrowser.ts"],
      bundle: true,
      platform: "browser",
      write: false,
      metafile: true,
      logLevel: "silent",
    });
    const inputs = Object.keys(bundle.metafile.inputs);
    expect(inputs).not.toContain(FACTORY_FILE);
    expect(inputs).toContain(MUSEUM_BROWSER_CLIENT);
    expect(inputs).toContain("lib/museum/onchain/registry.ts");
  });

  function resolveLocalImport(file: string, specifier: string): string {
    let target = specifier;
    if (specifier.startsWith("@/")) {
      target = specifier.slice(2);
    } else if (specifier.startsWith(".")) {
      target = path.posix.join(path.posix.dirname(file), specifier);
    }
    target = path.posix.normalize(target).replace(/\/+$/u, "");
    if (target === "lib/provenance-core") return target;
    return `${target.replace(/\.[cm]?[jt]sx?$/u, "")}.ts`;
  }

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
