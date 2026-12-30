/** @jest-environment node */
import { AbiCoder, hexlify, toUtf8Bytes, sha256 } from "ethers";
import {
  mainnetCalls,
  unpack,
  web3Bytes,
  calldata,
} from "@/lib/media/ethereum-call";
import {
  resolveArtwork,
  type ArtworkRequest,
} from "@/lib/media/ethereum-artwork";
import { artworkRequest } from "@/components/nft-image/utils/ethereum-source";
import { marketplaceRequest } from "@/components/waves/marketplace/marketplaceFallback";

const contract = "0x" + "1".repeat(40);
const renderer = "0x" + "2".repeat(40);
const token = (2n ** 240n + 101n).toString();
const base: ArtworkRequest = {
  contract,
  token,
  field: "animation_url",
  uri: "",
  document: true,
};
const abi = AbiCoder.defaultAbiCoder();
const pack = (text: string) => abi.encode(["string"], [text]);
const data = (obj: unknown) =>
  "data:application/json," + encodeURIComponent(JSON.stringify(obj));
const html = "<button>hello</button>";

it("follows ERC-1155 to a web3 document and an external ERC-8048 reader without truncating IDs", async () => {
  const call = jest
    .fn()
    .mockRejectedValueOnce(Error("721"))
    .mockResolvedValueOnce(
      pack("web3://" + renderer + ":1/tokenJSON/" + token + "/" + contract)
    )
    .mockRejectedValueOnce(Error("no resolveMode"))
    .mockResolvedValueOnce(
      pack(
        JSON.stringify({
          metadata_contract: renderer,
          animation_url: "onchain:text/html?key=art%20work",
          animation_details: {
            bytes: html.length,
            sha256: sha256(toUtf8Bytes(html)),
          },
        })
      )
    )
    .mockResolvedValueOnce(pack(html));
  expect(await resolveArtwork(base, call)).toEqual({
    mime: "text/html",
    bytes: toUtf8Bytes(html),
  });
  expect(call.mock.calls.map((args) => args[1].slice(0, 10))).toEqual([
    "0xc87b56dd",
    "0x0e89341c",
    calldata("resolveMode", [], []),
    calldata("tokenJSON", ["uint256", "address"], [token, contract]).slice(
      0,
      10
    ),
    calldata("metadata", ["uint256", "string"], [token, "art work"]).slice(
      0,
      10
    ),
  ]);
  expect(call).toHaveBeenLastCalledWith(
    renderer,
    calldata("metadata", ["uint256", "string"], [token, "art work"])
  );
});
it("supports contract metadata and preserves root reader across linked documents", async () => {
  const call = jest
    .fn()
    .mockResolvedValueOnce(
      pack(
        JSON.stringify({
          metadata_contract: contract,
          image: "onchain:image/png?key=poster",
        })
      )
    )
    .mockResolvedValueOnce(pack("abc"));
  const req = {
    ...base,
    token: undefined,
    uri: data({
      metadata_contract: renderer,
      image: "onchain:application/json?key=next",
    }),
  };
  await expect(resolveArtwork(req, call)).resolves.toMatchObject({
    mime: "image/png",
  });
  expect(call).toHaveBeenLastCalledWith(
    renderer,
    calldata("metadata", ["string"], ["poster"])
  );
});
it("supports ordinary ENS resolution, typed arguments, manual mode and a 5219 body", async () => {
  const call = jest
    .fn()
    .mockResolvedValueOnce(abi.encode(["address"], [contract]))
    .mockResolvedValueOnce(abi.encode(["address"], [renderer]))
    .mockResolvedValueOnce("0x")
    .mockResolvedValueOnce(pack(html));
  await web3Bytes("web3://art.eth/show/string!123/bool!true", call);
  expect(call).toHaveBeenLastCalledWith(
    renderer,
    calldata("show", ["string", "bool"], ["123", true])
  );
  call
    .mockResolvedValueOnce("0x6d616e75616c")
    .mockResolvedValueOnce(pack(html));
  await web3Bytes("web3://" + contract + "/foo?a=b", call);
  expect(call).toHaveBeenLastCalledWith(
    contract,
    hexlify(toUtf8Bytes("/foo?a=b"))
  );
  call
    .mockResolvedValueOnce("0x35323139")
    .mockResolvedValueOnce(
      abi.encode(
        ["uint16", "bytes", "(string,string)[]"],
        [200, toUtf8Bytes(html), []]
      )
    );
  await expect(
    web3Bytes("web3://" + contract + "/foo?a=b", call)
  ).resolves.toEqual(toUtf8Bytes(html));
});
it.each([
  "image/png",
  "image/svg+xml",
  "video/mp4",
  "audio/mpeg",
  "model/gltf-binary",
  "text/html",
])("decodes inline %s", async (mime) => {
  const call = jest.fn();
  const uri = data({ animation_url: "data:" + mime + ";base64,YWJj" });
  await expect(resolveArtwork({ ...base, uri }, call)).resolves.toEqual({
    mime,
    bytes: toUtf8Bytes("abc"),
  });
  expect(call).not.toHaveBeenCalled();
});
it.each([
  "ipfs://cid/art.png",
  "ar://id/art.png",
  "https://example.org/art.png",
])("retains %s for gateway selection", async (url) => {
  await expect(
    resolveArtwork({ ...base, uri: data({ image: url }) }, jest.fn())
  ).resolves.toEqual({ url, mime: "image/png" });
});
it.each([
  "web3://" + renderer + ":10/foo",
  "web3://example.org/token",
  "web3://user@" + renderer + "/foo",
  "javascript:alert(1)",
  "data:text/html,hello",
  "onchain:image/png?key=a&key=b",
])("rejects invalid document %s before any RPC", async (uri) => {
  const call = jest.fn();
  await expect(resolveArtwork({ ...base, uri }, call)).rejects.toThrow();
  expect(call).not.toHaveBeenCalled();
});
it("fails closed on hash, media type, truncated response and recursion errors", async () => {
  const req = { ...base, document: false, uri: "onchain:text/html" };
  await expect(
    resolveArtwork({ ...req, digest: "00" }, async () => pack(html))
  ).rejects.toThrow("Hash");
  await expect(
    resolveArtwork({ ...req, field: "image" }, async () => pack(html))
  ).rejects.toThrow("poster");
  expect(() => unpack(pack("x").slice(0, -2))).toThrow();
  await expect(
    resolveArtwork(
      { ...base, uri: "onchain:application/json?key=doc" },
      async () => pack("onchain:application/json?key=doc")
    )
  ).rejects.toThrow("depth");
});
it("bounds read-only mainnet calls and omits credentials and referrers", async () => {
  const mock = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () => Response.json({ result: "0x" }));
  try {
    const call = mainnetCalls(new AbortController().signal);
    for (let i = 0; i < 20; i++) await call(contract, "0x");
    await expect(call(contract, "0x")).rejects.toThrow("limit");
    expect(mock).toHaveBeenCalledTimes(20);
    expect(mock).toHaveBeenCalledWith(
      "https://ethereum-rpc.publicnode.com",
      expect.objectContaining({
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        body: expect.stringContaining('"eth_call"'),
      })
    );
  } finally {
    mock.mockRestore();
  }
});
it("keeps indexed images, handles foreign token metadata and limits passive previews to the actual chain", () => {
  const nft = {
    id: token,
    contract,
    image: "https://example.org/1.png",
    metadata: {
      image: "onchain:image/png",
      animation_url: "onchain:text/html",
      metadata_contract: renderer,
    },
  };
  expect(artworkRequest(nft, false)).toBeUndefined();
  expect(artworkRequest(nft, true)).toMatchObject({
    reader: renderer,
    token,
    uri: "onchain:text/html",
  });
  const url = "https://opensea.io/item/ethereum/" + contract + "/" + token;
  expect(marketplaceRequest(url, "onchain:image/png", "image/*")).toMatchObject(
    { token, contract, field: "image" }
  );
  expect(
    marketplaceRequest(
      url.replace("ethereum", "base"),
      "onchain:image/png",
      "image/*"
    )
  ).toBeUndefined();
});

it("retries a standard token read with the alternate provider limit and stays read only", async () => {
  const mock = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ error: { code: 3 } }))
    .mockResolvedValueOnce(Response.json({ result: pack("ok") }));
  try {
    const call = mainnetCalls(new AbortController().signal);
    expect(await call(contract, calldata("tokenURI", ["uint256"], [1]))).toBe(
      pack("ok")
    );
    expect(mock).toHaveBeenLastCalledWith(
      "https://eth-mainnet.public.blastapi.io",
      expect.objectContaining({ body: expect.not.stringContaining('"gas"') })
    );
  } finally {
    mock.mockRestore();
  }
});

it("does not call the renderer in place of indexed grid files", () => {
  const item = { id: 1, contract, image: "onchain:image/png" };
  expect(
    artworkRequest({ ...item, thumbnail: "https://example.org/art.png" }, false)
  ).toBeUndefined();
  expect(
    artworkRequest(
      { ...item, s3_image_scaled: "https://example.org/art.png" },
      false
    )
  ).toBeUndefined();
  expect(
    artworkRequest(
      { ...item, scaled: "https://example.org/art.png" },
      false,
      true
    )?.uri
  ).toBe(item.image);
});
it("does not retry optional resolver probes on another provider", async () => {
  const mock = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ error: { code: 3 } }));
  try {
    await expect(
      mainnetCalls(new AbortController().signal)(
        contract,
        calldata("resolveMode", [], [])
      )
    ).rejects.toThrow();
    expect(mock).toHaveBeenCalledTimes(1);
  } finally {
    mock.mockRestore();
  }
});
it("expands an ERC-1155 template before requesting the document", async () => {
  const call = jest
    .fn()
    .mockRejectedValueOnce(Error("721"))
    .mockResolvedValueOnce(pack("onchain:application/json?key={id}"))
    .mockResolvedValueOnce(
      pack(JSON.stringify({ image: "data:image/png;base64,YWJj" }))
    );
  await resolveArtwork(base, call);
  expect(call).toHaveBeenLastCalledWith(
    contract,
    calldata(
      "metadata",
      ["uint256", "string"],
      [token, BigInt(token).toString(16).padStart(64, "0")]
    )
  );
});

it("preserves unescaped percentages in inline JSON and SVG", async () => {
  const svg = "<svg width='100%' height='100%'></svg>";
  const uri =
    "data:application/json;utf8," +
    JSON.stringify({ image: "data:image/svg+xml," + svg });
  const result = await resolveArtwork({ ...base, uri }, jest.fn());
  expect(result).toEqual({ mime: "image/svg+xml", bytes: toUtf8Bytes(svg) });
});
