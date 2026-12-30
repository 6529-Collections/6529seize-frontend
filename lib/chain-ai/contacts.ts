import { bytesToHex, hexToBytes, type Hex } from "viem";

/**
 * A 6529 AI provider's contacts, the addresses where software reaches it,
 * as PROVIDER_REGISTER and PROVIDER_UPDATE carry them: binary multiaddrs,
 * each in one of five forms and nothing else.
 *
 * | Form                             | Bytes |
 * | -------------------------------- | ----- |
 * | /onion3/<address>:<port>         | 39    |
 * | /ip4/<a>/tcp/<port>              | 8     |
 * | /ip6/<a>/tcp/<port>              | 20    |
 * | /ip4/<a>/udp/<port>/quic-v1      | 11    |
 * | /ip6/<a>/udp/<port>/quic-v1      | 23    |
 *
 * Each protocol's code comes first (an unsigned varint), then its value: an
 * address's 4 or 16 bytes, a port's 2, big-endian, never 0, and an onion
 * address's 35 (its 32-byte key, a 2-byte checksum and version 3, the 56
 * base32 characters of its name). The chain refuses any other form, a
 * trailing byte, a port of 0 and an onion address of another version. It
 * doesn't check an onion address's checksum, and nor does this page.
 */

const IP4 = [0x04];
const IP6 = [0x29];
const TCP = [0x06];
const UDP = [0x91, 0x02];
const QUIC_V1 = [0xcd, 0x03];
const ONION3 = [0xbd, 0x03];

/** An onion address's bytes: its key, checksum and version. */
const ONION_BYTES = 35;
const ONION_VERSION = 3;
/** RFC 4648 base32, lowercase, as onion names are written. */
const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";

/** A port as typed: 1 to 65535, with no leading zero. */
function portBytes(text: string): number[] | null {
  if (!/^[1-9]\d{0,4}$/.test(text)) {
    return null;
  }
  const port = Number(text);
  return port > 65_535 ? null : [port >> 8, port & 0xff];
}

/** A dotted IPv4 address: four numbers to 255, with no leading zero. */
function ip4Bytes(text: string): number[] | null {
  const parts = text.split(".");
  if (
    parts.length !== 4 ||
    !parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)
  ) {
    return null;
  }
  return parts.map(Number);
}

const HEX_GROUP = /^[0-9a-f]{1,4}$/;

/**
 * An IPv6 address in hex groups, with "::" once at most for a run of zero
 * groups. A dotted IPv4 tail isn't taken: such an address goes in as ip4.
 */
function ip6Bytes(text: string): number[] | null {
  const halves = text.split("::");
  if (halves.length > 2) {
    return null;
  }
  const groupsOf = (part: string): string[] =>
    part === "" ? [] : part.split(":");
  const head = groupsOf(halves[0] ?? "");
  const tail = halves.length === 2 ? groupsOf(halves[1] ?? "") : [];
  const given = head.length + tail.length;
  if (
    ![...head, ...tail].every((g) => HEX_GROUP.test(g)) ||
    (halves.length === 1 ? given !== 8 : given > 7)
  ) {
    return null;
  }
  const groups = [...head, ...Array<string>(8 - given).fill("0"), ...tail].map(
    (g) => Number.parseInt(g, 16)
  );
  return groups.flatMap((g) => [g >> 8, g & 0xff]);
}

/** Base32 text as bytes; null for a character outside the alphabet or bits left over. */
function base32Bytes(text: string): number[] | null {
  const out: number[] = [];
  let value = 0;
  let bits = 0;
  for (const char of text) {
    const digit = BASE32.indexOf(char);
    if (digit < 0) {
      return null;
    }
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 0xff);
    }
    value &= (1 << bits) - 1;
  }
  return value === 0 ? out : null;
}

function base32Text(bytes: readonly number[]): string {
  let out = "";
  let value = 0;
  let bits = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(value >> bits) & 31];
    }
    value &= (1 << bits) - 1;
  }
  return bits > 0 ? out + BASE32[(value << (5 - bits)) & 31] : out;
}

/** "<56 base32 characters>:<port>", an onion address of version 3. */
function onionBytes(text: string): number[] | null {
  const [name, portText, ...more] = text.split(":");
  if (name?.length !== 56 || more.length > 0) {
    return null;
  }
  const key = base32Bytes(name);
  const port = portBytes(portText ?? "");
  if (
    key?.length !== ONION_BYTES ||
    key[ONION_BYTES - 1] !== ONION_VERSION ||
    port === null
  ) {
    return null;
  }
  return [...ONION3, ...key, ...port];
}

const hexOf = (bytes: readonly number[]): Hex =>
  bytesToHex(Uint8Array.from(bytes));

/**
 * A contact as typed, in one of the five forms, as the chain takes it;
 * null for text in no form. Spaces around it are dropped, and capitals are
 * read as small letters.
 */
export function contactBytes(text: string): Hex | null {
  const [lead, proto, ...rest] = text.trim().toLowerCase().split("/");
  if (lead !== "") {
    return null;
  }
  if (proto === "onion3") {
    const onion = rest.length === 1 ? onionBytes(rest[0] ?? "") : null;
    return onion === null ? null : hexOf(onion);
  }
  const [addressText = "", transport, portText = "", last, ...more] = rest;
  let address: number[] | null = null;
  if (proto === "ip4") {
    address = ip4Bytes(addressText);
  } else if (proto === "ip6") {
    address = ip6Bytes(addressText);
  }
  const port = portBytes(portText);
  if (address === null || port === null || more.length > 0) {
    return null;
  }
  const head = [...(proto === "ip4" ? IP4 : IP6), ...address];
  if (transport === "tcp" && last === undefined) {
    return hexOf([...head, ...TCP, ...port]);
  }
  if (transport === "udp" && last === "quic-v1") {
    return hexOf([...head, ...UDP, ...port, ...QUIC_V1]);
  }
  return null;
}

const startsWith = (
  bytes: Uint8Array,
  prefix: readonly number[],
  at: number
): boolean => prefix.every((b, i) => bytes[at + i] === b);

/** The port at `at`; null for 0. */
function portAt(bytes: Uint8Array, at: number): number | null {
  const port = ((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0);
  return port === 0 ? null : port;
}

/** An IPv6 address as RFC 5952 writes it: the longest run of two or more zero groups as "::". */
function ip6Text(bytes: Uint8Array): string {
  const groups = Array.from(
    { length: 8 },
    (_, i) => ((bytes[2 * i] ?? 0) << 8) | (bytes[2 * i + 1] ?? 0)
  );
  let best = -1;
  let bestLength = 1;
  for (let i = 0; i < 8; ) {
    let end = i;
    while (end < 8 && groups[end] === 0) {
      end += 1;
    }
    if (end - i > bestLength) {
      best = i;
      bestLength = end - i;
    }
    i = Math.max(end, i + 1);
  }
  const hex = groups.map((g) => g.toString(16));
  return best < 0
    ? hex.join(":")
    : `${hex.slice(0, best).join(":")}::${hex.slice(best + bestLength).join(":")}`;
}

/** An onion address's bytes, after its code, as text; null for any other. */
function onionText(bytes: Uint8Array): string | null {
  const key = Array.from(bytes.slice(2, 2 + ONION_BYTES));
  const port = portAt(bytes, 2 + ONION_BYTES);
  return bytes.length === 2 + ONION_BYTES + 2 &&
    key[ONION_BYTES - 1] === ONION_VERSION &&
    port !== null
    ? `/onion3/${base32Text(key)}:${port}`
    : null;
}

/** An IP address's protocol, its text, and where its transport starts. */
function ipOf(
  bytes: Uint8Array
): {
  readonly proto: string;
  readonly address: string;
  readonly at: number;
} | null {
  if (startsWith(bytes, IP4, 0)) {
    return {
      proto: "ip4",
      address: Array.from(bytes.slice(1, 5)).join("."),
      at: 5,
    };
  }
  return startsWith(bytes, IP6, 0)
    ? { proto: "ip6", address: ip6Text(bytes.slice(1, 17)), at: 17 }
    : null;
}

/**
 * A contact's bytes as text in its form, which `contactBytes` takes back to
 * the same bytes; null for bytes in no form, as the chain would refuse.
 */
export function contactText(contact: string): string | null {
  if (!/^0x[0-9a-fA-F]*$/.test(contact) || contact.length % 2 !== 0) {
    return null;
  }
  const bytes = hexToBytes(contact as Hex);
  if (startsWith(bytes, ONION3, 0)) {
    return onionText(bytes);
  }
  const ip = ipOf(bytes);
  if (ip === null) {
    return null;
  }
  const { proto, address, at } = ip;
  if (bytes.length === at + 3 && startsWith(bytes, TCP, at)) {
    const port = portAt(bytes, at + 1);
    return port === null ? null : `/${proto}/${address}/tcp/${port}`;
  }
  if (
    bytes.length === at + 6 &&
    startsWith(bytes, UDP, at) &&
    startsWith(bytes, QUIC_V1, at + 4)
  ) {
    const port = portAt(bytes, at + 2);
    return port === null ? null : `/${proto}/${address}/udp/${port}/quic-v1`;
  }
  return null;
}

/** The most contacts a provider gives. */
export const CONTACTS_MOST = 3;

/**
 * Why the chain would refuse a provider's contacts, as it checks them in
 * one pass, item by item: none at all (FIELD_BOUND), or the first that is
 * in no form or the same as one before it (FIELD_RULE, with its place);
 * null for contacts it takes. More than CONTACTS_MOST don't fit the body.
 */
export function contactsRefusal(contacts: readonly string[]): {
  readonly name: "FIELD_BOUND" | "FIELD_RULE";
  readonly index: number | null;
} | null {
  if (contacts.length === 0) {
    return { name: "FIELD_BOUND", index: null };
  }
  const seen = new Set<string>();
  for (const [index, contact] of contacts.entries()) {
    const lower = contact.toLowerCase();
    if (contactText(lower) === null || seen.has(lower)) {
      return { name: "FIELD_RULE", index };
    }
    seen.add(lower);
  }
  return null;
}
