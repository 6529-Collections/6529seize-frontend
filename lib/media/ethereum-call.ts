import {
  AbiCoder,
  getAddress,
  getBytes,
  id,
  namehash,
  toUtf8Bytes,
} from "ethers";

export type ReadCall = (address: string, data: string) => Promise<string>;
const abi = AbiCoder.defaultAbiCoder();
const maxResponse = 17 * 1024 * 1024;

function standardTokenCall(data: string) {
  return data.startsWith("0xc87b56dd") && data.length === 74;
}

// Fixed public endpoints. The artwork cannot choose a transport, prompt a
// wallet, request CCIP callbacks or redirect the browser to another host.
export function mainnetCalls(signal: AbortSignal): ReadCall {
  let remaining = 20;
  let budget = 24 * 1024 * 1024;
  async function read(endpoint: string, address: string, data: string) {
    if (--remaining < 0 || data.length > 32768) throw Error("Call limit");
    // Some tokenURI implementations exceed the explicit gas allowance.
    // Only let the secondary provider use its own simulation limit for
    // the standard single-argument read, never an arbitrary web3 call.
    const providerLimit =
      endpoint === "https://eth-mainnet.public.blastapi.io" &&
      standardTokenCall(data);
    const response = await fetch(endpoint, {
      method: "POST",
      signal,
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: 1,
        jsonrpc: "2.0",
        method: "eth_call",
        params: [
          {
            to: getAddress(address),
            data,
            gas: providerLimit ? undefined : "0x1c9c380",
          },
          "latest",
        ],
      }),
    });
    if (!response.ok || !response.body) throw Error("RPC unavailable");
    const stream = response.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      size += value.byteLength;
      budget -= value.byteLength;
      if (size > maxResponse || budget < 0) {
        await stream.cancel();
        throw Error("Response limit");
      }
      text += decoder.decode(value, { stream: true });
    }
    const payload: unknown = JSON.parse(text + decoder.decode());
    if (
      payload === null ||
      typeof payload !== "object" ||
      !("result" in payload) ||
      typeof payload.result !== "string" ||
      !/^0x[\da-f]*$/i.test(payload.result)
    )
      throw Error("Invalid call result");
    return payload.result;
  }
  return async (address, data) => {
    try {
      return await read("https://ethereum-rpc.publicnode.com", address, data);
    } catch (error) {
      if (
        !standardTokenCall(data) ||
        signal.aborted ||
        remaining <= 0 ||
        budget <= 0 ||
        data.length > 32768
      )
        throw error;
      return read("https://eth-mainnet.public.blastapi.io", address, data);
    }
  };
}

export function calldata(method: string, types: string[], args: unknown[]) {
  return (
    id(method + "(" + types.join(",") + ")").slice(0, 10) +
    abi.encode(types, args).slice(2)
  );
}

export function unpack(hex: string) {
  // A single ABI bytes or string return. Validate the length before allocation.
  if (hex.length < 130 || BigInt(hex.slice(0, 66)) !== 32n)
    throw Error("Invalid offset");
  const length = Number(BigInt("0x" + hex.slice(66, 130)));
  if (
    !length ||
    length > 8 * 1024 * 1024 ||
    hex.length !== 130 + 64 * Math.ceil(length / 32)
  )
    throw Error("Invalid length");
  return getBytes("0x" + hex.slice(130, 130 + length * 2));
}

async function target(host: string, call: ReadCall) {
  if (!host.endsWith(".eth")) return getAddress(host);
  const node = namehash(host);
  const registry = "0x00000000000c2e074ec69a0dfb2997ba6c7d2e1e";
  const address = async (to: string, method: string) => {
    const raw = await call(to, calldata(method, ["bytes32"], [node]));
    if (!/^0x0{24}[0-9a-f]{40}$/i.test(raw) || BigInt(raw) === 0n)
      throw Error("No ENS address");
    return getAddress("0x" + raw.slice(-40));
  };
  return address(await address(registry, "resolver"), "addr");
}

function argument(segment: string): [string, string | boolean] {
  const typed =
    /^(uint256|uint|int256|int|address|string|bytes|bytes32|bool)!(.*)$/.exec(
      segment
    );
  const value = typed?.[2] ?? segment;
  let implicit = "string";
  if (/^\d+$/.test(value)) implicit = "uint256";
  else if (/^0x[0-9a-f]{40}$/i.test(value)) implicit = "address";
  else if (/^0x/i.test(value)) implicit = "bytes";
  const type = typed?.[1] ?? implicit;
  if (type === "bool") {
    if (value !== "true" && value !== "false") throw Error("Invalid bool");
    return [type, value === "true"];
  }
  return [type === "uint" || type === "int" ? type + "256" : type, value];
}

export async function web3Bytes(uri: string, call: ReadCall) {
  if (uri.length > 4096 || uri.includes("#")) throw Error("Invalid URI");
  const locationText = uri.replace(/^(?:w3|web3):\/\//i, "");
  const slash = locationText.indexOf("/");
  const host = (
    slash === -1 ? locationText : locationText.slice(0, slash)
  ).replace(/:1$/, "");
  if (
    locationText === uri ||
    !/^(0x[0-9a-f]{40}|[a-z0-9.-]+\.eth)$/i.test(host)
  )
    throw Error("Invalid mainnet URI");
  const to = await target(host, call);
  const path = slash === -1 ? "/" : locationText.slice(slash);
  const mode = await call(to, calldata("resolveMode", [], [])).catch(
    () => "0x"
  );
  if (mode.startsWith("0x6d616e75616c"))
    return unpack(
      await call(
        to,
        "0x" +
          Array.from(toUtf8Bytes(path), (b) =>
            b.toString(16).padStart(2, "0")
          ).join("")
      )
    );
  const [pathname, query] = path.slice(1).split("?", 2);
  const segments = (pathname ? pathname.split("/") : []).map(
    decodeURIComponent
  );
  if (mode.startsWith("0x35323139")) {
    const params = Array.from(new URLSearchParams(query));
    const raw = await call(
      to,
      calldata("request", ["string[]", "(string,string)[]"], [segments, params])
    );
    // Decode the status and body only. Headers cannot modify viewer policy.
    if (
      raw.length < 194 ||
      BigInt(raw.slice(0, 66)) !== 200n ||
      BigInt("0x" + raw.slice(66, 130)) !== 96n
    )
      throw Error("Invalid resource");
    const [body] = abi.decode(
      ["bytes"],
      "0x" + "20".padStart(64, "0") + raw.slice(194)
    );
    if (typeof body !== "string") throw Error("Missing body");
    return getBytes(body);
  }
  if (
    query ||
    (mode !== "0x" && !mode.startsWith("0x6175746f") && !/^0x0+$/.test(mode))
  )
    throw Error("Unsupported mode");
  if (!segments.length) return unpack(await call(to, "0x"));
  const [method, ...parts] = segments;
  if (!method || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(method) || parts.length > 16)
    throw Error("Invalid method");
  const args = parts.map(argument);
  return unpack(
    await call(
      to,
      calldata(
        method,
        args.map((a) => a[0]),
        args.map((a) => a[1])
      )
    )
  );
}
