import { getAddress, parseAbi, type Address, type PublicClient } from "viem";

/*
 * Who can act for the Museum: the signers of the Safe that holds its works,
 * read from Ethereum in the visitor's browser, with each signer's identity
 * on the 6529 chain where it has one. Nothing here is fixed in code: the
 * Safe's address comes from the Museum's records, and its signers and
 * threshold from the chain.
 */

/** The Ethereum RPC the browser reads; the same provider the Museum uses for Sepolia. */
export const MAINNET_RPC_URL = "https://ethereum-rpc.publicnode.com";
/** The 6529 chain's public gateway, read until a visitor can choose their own. */
export const IDENTITY_GATEWAY = "https://gateway.6529.io";

const SAFE_ABI = parseAbi([
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)",
]);

export interface SignerIdentity {
  readonly handle: string;
  /** The profile's display name, when it gives one. */
  readonly displayName: string | null;
  /** An https or ipfs picture the profile names, when it names one. */
  readonly picture: string | null;
}

export interface SafeSigner {
  readonly address: Address;
  /** The address's primary ENS name, read from Ethereum. */
  readonly ens: string | null;
  /** The signer's identity on the 6529 chain; null when it has none or the gateway did not answer. */
  readonly identity: SignerIdentity | null;
}

export interface SafeSigners {
  readonly threshold: number;
  readonly signers: readonly SafeSigner[];
  /** The block the signers and threshold were read at. */
  readonly block: bigint;
  /** False when the gateway did not answer, so no identity could be read. */
  readonly identitiesRead: boolean;
}

type SafeReader = Pick<
  PublicClient,
  "getBlockNumber" | "readContract" | "getEnsName"
>;

/** A profile document's fields: `6529.ProfileDoc.v1`, length-prefixed key-value pairs. */
export function profileDocFields(bytes: Uint8Array): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let offset = 0;
  const u32 = () => {
    if (offset + 4 > bytes.length) throw new RangeError("short document");
    const value = view.getUint32(offset);
    offset += 4;
    return value;
  };
  const text = () => {
    const length = u32();
    if (offset + length > bytes.length) throw new RangeError("short string");
    const value = decoder.decode(bytes.subarray(offset, offset + length));
    offset += length;
    return value;
  };
  try {
    if (text() !== "6529.ProfileDoc.v1") return {};
    // The principal, the document's version and parent, then the fields.
    offset += 32;
    u32();
    u32();
    offset += 32;
    const count = u32();
    if (count > 64) return {};
    const fields: Record<string, string> = {};
    for (let index = 0; index < count; index += 1) {
      const key = text();
      fields[key] = text();
    }
    return fields;
  } catch {
    return {};
  }
}

const PICTURE_KEYS = ["pfp", "picture", "avatar", "image"] as const;

function pictureOf(fields: Record<string, string>): string | null {
  for (const key of PICTURE_KEYS) {
    const value = fields[key]?.trim();
    if (value !== undefined && /^(?:https|ipfs):\/\//u.test(value))
      return value;
  }
  return null;
}

/**
 * A wallet's identity on the 6529 chain, through the gateway: its handle,
 * and the display name and picture its profile document gives. Null when
 * no identity has the wallet; throws when the gateway does not answer.
 */
export async function readSignerIdentity(
  address: Address,
  fetcher: typeof fetch = fetch,
  gateway: string = IDENTITY_GATEWAY
): Promise<SignerIdentity | null> {
  const response = await fetcher(
    `${gateway}/v1/identities/by-wallet/${address.toLowerCase()}`,
    { credentials: "omit", referrerPolicy: "no-referrer" }
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`gateway ${response.status}`);
  const body = (await response.json()) as {
    data?: { handle?: unknown; profile?: { docCid?: unknown } | null };
  };
  const handle = body.data?.handle;
  if (typeof handle !== "string" || handle === "") return null;
  const cid = body.data?.profile?.docCid;
  let fields: Record<string, string> = {};
  if (typeof cid === "string" && /^0x[0-9a-f]+$/iu.test(cid)) {
    const doc = await fetcher(`${gateway}/v1/docs/${cid}`, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
    }).catch(() => null);
    if (doc?.ok)
      fields = profileDocFields(new Uint8Array(await doc.arrayBuffer()));
  }
  return {
    handle,
    displayName: fields["displayName"]?.trim() || null,
    picture: pictureOf(fields),
  };
}

/**
 * The Safe's signers and threshold at the latest block, each signer with
 * its ENS name and its 6529 identity. Identities are best effort: when the
 * gateway fails, the signers come back with addresses and ENS names only.
 */
export async function readSafeSigners(
  client: SafeReader,
  safe: Address,
  fetcher: typeof fetch = fetch
): Promise<SafeSigners> {
  const block = await client.getBlockNumber();
  const [owners, threshold] = await Promise.all([
    client.readContract({
      address: safe,
      abi: SAFE_ABI,
      functionName: "getOwners",
      blockNumber: block,
    }),
    client.readContract({
      address: safe,
      abi: SAFE_ABI,
      functionName: "getThreshold",
      blockNumber: block,
    }),
  ]);
  const addresses = owners.map((owner) => getAddress(owner));
  const [names, identities] = await Promise.all([
    Promise.all(
      addresses.map((address) =>
        client.getEnsName({ address }).catch(() => null)
      )
    ),
    Promise.all(
      addresses.map((address) =>
        readSignerIdentity(address, fetcher).then(
          (identity) => ({ ok: true as const, identity }),
          () => ({ ok: false as const, identity: null })
        )
      )
    ),
  ]);
  return {
    threshold: Number(threshold),
    block,
    identitiesRead: identities.some((item) => item.ok),
    signers: addresses.map((address, index) => ({
      address,
      ens: names[index] ?? null,
      identity: identities[index]?.identity ?? null,
    })),
  };
}
