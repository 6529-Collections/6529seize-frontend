import {
  formatInteger,
  formatList,
  formatNumber,
  formatUtcDate,
} from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { MUSEUM_ONCHAIN_MESSAGES } from "@/i18n/namespaces/museum-onchain";
import type { OnchainLabeler } from "@/lib/museum/onchain/presentation";
import {
  byteSize,
  codeWords,
  isIsoDate,
  mediaTypeParts,
  type ByteSize,
  type MediaKind,
  parseCaip10,
  parseCaip19,
  sentenceStart,
  shortHex,
} from "@/lib/museum/onchain/recordFormat";
import type { OnchainTextGroupKind } from "@/lib/museum/onchain/texts";

const locale = DEFAULT_LOCALE;

function isKey(key: string): key is MessageKey {
  return Object.hasOwn(MUSEUM_ONCHAIN_MESSAGES, key);
}

/**
 * Copy for a registry or profile value. A value the messages do not list is
 * shown as itself, labelled, so a new kind stays visible without being
 * misnamed.
 */
export function registryValueLabel(prefix: string, value: string): string {
  const key = `museum.onchain.${prefix}.${value}`;
  return isKey(key)
    ? t(locale, key)
    : t(locale, "museum.onchain.unlistedCode", { code: value });
}

/**
 * Copy for a code the messages may name, such as a grant or a result field;
 * any other code is shown as its words, in sentence case.
 */
export function codeLabel(prefix: string, code: string): string {
  const key = `museum.onchain.${prefix}.${code}`;
  return isKey(key) ? t(locale, key) : sentenceStart(codeWords(code));
}

/** An ISO date or instant as a day ("Aug 1, 2026"); other dates as stored. */
export function formatRecordDate(value: string): string {
  return isIsoDate(value)
    ? formatUtcDate(locale, value, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : value;
}

function chainLabel(namespace: string, chainId: string): string {
  const key = `museum.onchain.chain.${namespace}.${chainId}`;
  return isKey(key)
    ? t(locale, key)
    : t(locale, "museum.onchain.chain.other", {
        id: `${namespace}:${chainId}`,
      });
}

/**
 * A CAIP-19 token as words: "Ethereum, Art Blocks Curated contract
 * 0xa7d8…d270, token 100000031". Null when the value is not CAIP-19.
 */
export function tokenText(
  caip19: string,
  platform: string | null
): string | null {
  const asset = parseCaip19(caip19);
  if (asset === null) return null;
  const params = {
    chain: chainLabel(asset.namespace, asset.chainId),
    contract: shortHex(asset.contract),
    token: asset.tokenId ?? "",
    platform: platform ?? "",
  };
  if (asset.tokenId === null)
    return t(locale, "museum.onchain.token.noId", params);
  return t(
    locale,
    platform === null
      ? "museum.onchain.token.plain"
      : "museum.onchain.token.withPlatform",
    params
  );
}

/** A CAIP-10 account as words: "Sepolia test network, 0x10e1…bc03". */
export function accountText(caip10: string): string | null {
  const account = parseCaip10(caip10);
  if (account === null) return null;
  return t(locale, "museum.onchain.account", {
    chain: chainLabel(account.namespace, account.chainId),
    address: shortHex(account.address),
  });
}

const SIZE_KEYS = {
  bytes: "museum.onchain.size.bytes",
  KB: "museum.onchain.size.kb",
  MB: "museum.onchain.size.mb",
  GB: "museum.onchain.size.gb",
} as const satisfies Record<ByteSize["unit"], MessageKey>;

const MEDIA_KIND_KEYS = {
  image: "museum.onchain.mediaKind.image",
  video: "museum.onchain.mediaKind.video",
  audio: "museum.onchain.mediaKind.audio",
  text: "museum.onchain.mediaKind.text",
  model: "museum.onchain.mediaKind.model",
  font: "museum.onchain.mediaKind.font",
  data: "museum.onchain.mediaKind.data",
  webPage: "museum.onchain.mediaKind.webPage",
  file: "museum.onchain.mediaKind.file",
} as const satisfies Record<MediaKind, MessageKey>;

function formatByteSize(bytes: number): string {
  const size = byteSize(bytes);
  const count =
    size.unit === "bytes"
      ? formatInteger(locale, size.value)
      : formatNumber(locale, size.value, {
          maximumFractionDigits: size.fractionDigits,
        });
  return t(locale, SIZE_KEYS[size.unit], { count });
}

/** "Derivative: Image (WebP), 499 KB" from a file's role, type and size. */
export function fileSummary(
  role: string | null,
  mediaType: string | null,
  bytes: number | null
): string {
  const parts = mediaTypeParts(mediaType);
  const what =
    parts === null
      ? (mediaType ?? t(locale, MEDIA_KIND_KEYS.file))
      : t(locale, "museum.onchain.file.kindFormat", {
          kind: t(locale, MEDIA_KIND_KEYS[parts.kind]),
          format: parts.format,
        });
  const size = bytes === null ? null : formatByteSize(bytes);
  const described =
    size === null
      ? what
      : t(locale, "museum.onchain.file.withSize", { what, size });
  return role === null
    ? described
    : t(locale, "museum.onchain.file.withRole", {
        role: registryValueLabel("mediaRole", role),
        described,
      });
}

/** Grant codes as a list of uses: "AI training, print and reproduction". */
export function usesList(uses: readonly string[]): string {
  return formatList(
    locale,
    uses.map((use) => codeLabel("grant", use))
  );
}

const TEXT_GROUP_KEYS: Readonly<Record<OnchainTextGroupKind, MessageKey>> = {
  accession: "museum.onchain.textGroup.accession",
  proposedGift: "museum.onchain.textGroup.proposedGift",
  program: "museum.onchain.textGroup.program",
  programWorks: "museum.onchain.textGroup.programWorks",
  programArtists: "museum.onchain.textGroup.programArtists",
  institutionalPractice: "museum.onchain.textGroup.institutionalPractice",
  institutionalProfiles: "museum.onchain.textGroup.institutionalProfiles",
  policies: "museum.onchain.textGroup.policies",
  dataArchitecture: "museum.onchain.textGroup.dataArchitecture",
  documentation: "museum.onchain.textGroup.documentation",
  contributing: "museum.onchain.textGroup.contributing",
  other: "museum.onchain.textGroup.other",
};

function relationPhrase(kind: string, source: string, target: string): string {
  const key = `museum.onchain.relation.${kind}`;
  return isKey(key)
    ? t(locale, key, { source, target })
    : t(locale, "museum.onchain.relation.other", { source, target });
}

/** A family's kind, falling back to the family's own name. */
function recordKindLabel(
  prefix: "recordKind" | "recordKinds",
  family: string,
  kind: string
): string {
  const key = `museum.onchain.${prefix}.${family}.${kind}`;
  return isKey(key) ? t(locale, key) : registryValueLabel("family", family);
}

export const onchainLabeler: OnchainLabeler = {
  entityGroup: (key) => registryValueLabel("entityGroup", key),
  entitySingular: (key) => registryValueLabel("entity", key),
  family: (recordType) => registryValueLabel("family", recordType),
  recordKind: (family, kind) => recordKindLabel("recordKind", family, kind),
  recordKindPlural: (family, kind) =>
    recordKindLabel("recordKinds", family, kind),
  documentKind: (kind) => registryValueLabel("documentKind", kind),
  relation: relationPhrase,
  dated: (kind, isoDate) =>
    t(locale, "museum.onchain.datedStatement", {
      kind,
      date: formatUtcDate(locale, Date.parse(isoDate), {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
    }),
  textGroup: (kind) => t(locale, TEXT_GROUP_KEYS[kind]),
  unverifiedGroup: () => t(locale, "museum.onchain.unverified.heading"),
};
