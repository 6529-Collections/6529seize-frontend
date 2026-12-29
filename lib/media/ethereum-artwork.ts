import { getAddress, sha256, toUtf8Bytes } from "ethers";
import { calldata, unpack, web3Bytes, type ReadCall } from "./ethereum-call";

export interface ArtworkRequest {
  readonly contract: string;
  readonly token?: string | undefined;
  readonly uri: string;
  readonly field: "image" | "animation" | "animation_url";
  readonly reader?: string | undefined;
  readonly mime?: string | undefined;
  readonly digest?: string | undefined;
  readonly length?: number | undefined;
  readonly document?: boolean | undefined;
}

export type Artwork =
  | { mime: string; bytes: Uint8Array }
  | { mime: string; url: string };
const JPEG = "image/jpeg";
const formats: Record<string, string> = {
  HTML: "text/html",
  JPEG,
  JPG: JPEG,
  PNG: "image/png",
  WEBP: "image/webp",
  GIF: "image/gif",
  SVG: "image/svg+xml",
  AVIF: "image/avif",
  MP4: "video/mp4",
  MOV: "video/quicktime",
  WEBM: "video/webm",
  MP3: "audio/mpeg",
  WAV: "audio/wav",
  GLB: "model/gltf-binary",
};
const allowed = new Set([
  ...Object.values(formats),
  "audio/ogg",
  "video/ogg",
  "audio/mp4",
  "audio/webm",
  "audio/flac",
]);
function mimeFor(format: unknown) {
  if (typeof format !== "string") return;
  const key = format.toUpperCase();
  return Object.hasOwn(formats, key) ? formats[key] : undefined;
}
const decode = (bytes: Uint8Array) =>
  new TextDecoder("utf-8", { fatal: true }).decode(bytes);

function inline(uri: string) {
  const comma = uri.indexOf(",");
  if (comma < 5 || comma > 150 || uri.length > 12 * 1024 * 1024)
    throw Error("Invalid data URI");
  const header = uri.slice(5, comma).toLowerCase();
  // Raw SVG percentages are common in inline documents. Decode valid escapes once.
  const payload = decodeURIComponent(
    uri.slice(comma + 1).replace(/%(?![a-f\d]{2})/gi, "%25")
  );
  const bytes = header.endsWith(";base64")
    ? Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
    : toUtf8Bytes(payload);
  return { mime: header.split(";")[0] ?? "", bytes };
}

function tokenId(value: string) {
  if (!/^(?:[0-9]{1,78}|0x[0-9a-f]{1,64})$/i.test(value))
    throw Error("Invalid token");
  return BigInt(value);
}

async function readField(req: ArtworkRequest, call: ReadCall, nested: boolean) {
  const [header, query] = req.uri.slice(8).split("?", 2);
  const mime = header?.split(";")[0]?.toLowerCase();
  const params = new URLSearchParams(query);
  const key = params.get("key") ?? (nested ? "" : req.field);
  if (
    !mime ||
    !key ||
    key.length > 512 ||
    req.uri.length > 2048 ||
    Array.from(params.keys()).some((k) => k !== "key") ||
    params.getAll("key").length > 1
  )
    throw Error("Invalid field");
  if (req.field === "image" && !mime.startsWith("image/") && !isJson(mime))
    throw Error("Invalid poster");
  const data =
    req.token === undefined
      ? calldata("metadata", ["string"], [key])
      : calldata("metadata", ["uint256", "string"], [tokenId(req.token), key]);
  return {
    mime,
    bytes: unpack(await call(getAddress(req.reader ?? req.contract), data)),
  };
}

function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw Error("Invalid document");
  return value as Record<string, unknown>;
}

function fromDocument(
  req: ArtworkRequest,
  text: string,
  root: boolean
): ArtworkRequest {
  const doc = object(JSON.parse(text));
  let reader = req.reader;
  if (root && doc["metadata_contract"] !== undefined) {
    const address = doc["metadata_contract"];
    if (typeof address !== "string") throw Error("Invalid reader");
    reader = getAddress(address);
  }
  let field: ArtworkRequest["field"] = "image";
  if (req.field !== "image") {
    if (typeof doc["animation_url"] === "string" && doc["animation_url"])
      field = "animation_url";
    else if (typeof doc["animation"] === "string" && doc["animation"])
      field = "animation";
  }
  const uri = doc[field];
  if (typeof uri !== "string") throw Error("Missing media");
  const details = object(
    doc[field === "image" ? "image_details" : "animation_details"] ?? {}
  );
  return {
    contract: req.contract,
    token: req.token,
    reader,
    field,
    uri,
    mime: mimeFor(details["format"]),
    digest:
      typeof details["sha256"] === "string" ? details["sha256"] : undefined,
    length: typeof details["bytes"] === "number" ? details["bytes"] : undefined,
  };
}

async function tokenUri(req: ArtworkRequest, call: ReadCall) {
  const to = getAddress(req.contract);
  if (req.token === undefined)
    return decode(unpack(await call(to, calldata("contractURI", [], []))));
  const number = tokenId(req.token);
  const args = [number];
  const read = async (method: string) =>
    decode(unpack(await call(to, calldata(method, ["uint256"], args))));
  return read("tokenURI").catch(async () =>
    (await read("uri")).replaceAll(
      "{id}",
      number.toString(16).padStart(64, "0")
    )
  );
}

function verify(req: ArtworkRequest, bytes: Uint8Array, mime: string) {
  if (!allowed.has(mime) || !bytes.length || bytes.length > 8 * 1024 * 1024)
    throw Error("Unsupported media");
  if (req.length !== undefined && req.length !== bytes.length)
    throw Error("Length mismatch");
  if (
    req.digest !== undefined &&
    sha256(bytes).slice(2) !== req.digest.toLowerCase().replace(/^0x/, "")
  )
    throw Error("Hash mismatch");
  if (req.field === "image" && !mime.startsWith("image/"))
    throw Error("Invalid poster");
  return { bytes, mime };
}

function detect(bytes: Uint8Array) {
  const start = new TextDecoder().decode(bytes.subarray(0, 256)).trimStart();
  if (start.startsWith("{")) return "application/json";
  if (/^<svg\b|^<\?xml/i.test(start)) return "image/svg+xml";
  if (/^<(?:!doctype html|html|head|body|script|canvas)\b/i.test(start))
    return "text/html";
  if (bytes[0] === 255 && bytes[1] === 216) return JPEG;
  if (bytes[0] === 137 && start.slice(1, 4) === "PNG") return "image/png";
  if (start.startsWith("GIF8")) return "image/gif";
  if (start.startsWith("glTF")) return "model/gltf-binary";
  if (start.slice(4, 8) === "ftyp") return "video/mp4";
  return "";
}

async function load(
  req: ArtworkRequest,
  call: ReadCall,
  nested: boolean
): Promise<Artwork> {
  const { uri } = req;
  if (/^data:/i.test(uri)) return inline(uri);
  if (/^onchain:/i.test(uri)) return readField(req, call, nested);
  if (/^(web3|w3):/i.test(uri)) {
    const bytes = await web3Bytes(uri, call);
    if (new TextDecoder().decode(bytes.subarray(0, 5)) === "data:")
      return inline(decode(bytes));
    return {
      bytes,
      mime: req.document
        ? "application/json"
        : (req.mime ?? mimeFor(uri.split(".").pop()) ?? detect(bytes)),
    };
  }
  return linkedMedia(req);
}
function linkedMedia(req: ArtworkRequest): Artwork {
  const { uri } = req;
  if (
    !req.document &&
    /^(https|ipfs|ar):\/\//i.test(uri) &&
    uri.length < 4096
  ) {
    const url = new URL(uri);
    if (url.username || url.password) throw Error("Invalid media URL");
    const mime =
      req.mime ??
      mimeFor(url.pathname.split(".").pop()) ??
      (req.field === "image" ? JPEG : "");
    if (
      allowed.has(mime) &&
      (req.field !== "image" || mime.startsWith("image/"))
    )
      return { mime, url: uri };
  }
  throw Error("Unsupported reference");
}

function isJson(mime: string) {
  return (
    mime === "application/json" || /^application\/[\w.-]+\+json$/.test(mime)
  );
}

export async function resolveArtwork(
  request: ArtworkRequest,
  call: ReadCall
): Promise<Artwork> {
  let req = request.uri
    ? request
    : { ...request, document: true, uri: await tokenUri(request, call) };
  let nested = false;
  let root = true;
  for (let depth = 0; depth <= 5; depth++) {
    const result = await load(req, call, nested);
    if ("url" in result) return result;
    const { bytes, mime } = result;
    if (!isJson(mime)) {
      if (req.document) throw Error("Expected document");
      return verify(req, bytes, mime);
    }
    if (bytes.length > 4 * 1024 * 1024) throw Error("Document too large");
    const text = decode(bytes).trim();
    if (/^(?:data|onchain|web3|w3):/i.test(text)) {
      req = { ...req, uri: text };
    } else {
      nested = !req.document;
      req = fromDocument(req, text, root && !!req.document);
      root = false;
    }
  }
  throw Error("Reference depth exceeded");
}
