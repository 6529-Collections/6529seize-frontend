import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/wave-composition";

type CurationUrlValidationResult = {
  error: true;
  helperText: string;
} | null;

type SupportedCurationUrlExample = {
  readonly labelKey: MessageKey;
  readonly example: string;
};

const toSupportedCurationUrlExample = ([labelKey, example]: readonly [
  MessageKey,
  string,
]): SupportedCurationUrlExample => ({
  labelKey,
  example,
});

export const SUPPORTED_CURATION_URL_EXAMPLES: readonly SupportedCurationUrlExample[] =
  (
    [
      [
        "waveComposition.curation.example.superRareArtwork",
        "https://superrare.com/artwork/eth/0x.../123",
      ],
      [
        "waveComposition.curation.example.transientNft",
        "https://transient.xyz/nfts/ethereum/0x.../123",
      ],
      [
        "waveComposition.curation.example.transientMint",
        "https://transient.xyz/mint/your-drop-slug",
      ],
      [
        "waveComposition.curation.example.manifoldListing",
        "https://manifold.xyz/@creator/id/123",
      ],
      [
        "waveComposition.curation.example.foundationMint",
        "https://foundation.app/mint/eth/0x.../123",
      ],
      [
        "waveComposition.curation.example.gammaOrdinal",
        "https://gamma.io/ordinals/abc123i0",
      ],
      [
        "waveComposition.curation.example.gammaPrint",
        "https://gamma.io/ordinals/prints/your-print-id/details",
      ],
      [
        "waveComposition.curation.example.gammaCollection",
        "https://gamma.io/collections/collection-slug/123",
      ],
      [
        "waveComposition.curation.example.gammaStacks",
        "https://gamma.io/stacks/nfts/SP...collection_123",
      ],
      [
        "waveComposition.curation.example.openSeaItem",
        "https://opensea.io/item/ethereum/0x.../123",
      ],
      [
        "waveComposition.curation.example.openSeaAsset",
        "https://opensea.io/assets/ethereum/0x.../123",
      ],
    ] as const
  ).map(toSupportedCurationUrlExample);

const HAS_WHITESPACE_REGEX = /\s/;
const HAS_SCHEME_REGEX = /^[a-zA-Z][a-zA-Z\d+\-.]*:/;

const CONTRACT_PART_REGEX = "0x[a-fA-F0-9]{40}";
const NUMERIC_ID_PART_REGEX = "[0-9]+";
const SLUG_ID_PART_REGEX = "[A-Za-z0-9][A-Za-z0-9._-]*";
const GAMMAIO_ID_PART_REGEX = "[A-Za-z0-9][A-Za-z0-9._:-]*";
const USER_PART_REGEX = "[A-Za-z0-9._-]+";

const ALLOWED_DOMAIN_PATH_PATTERNS: Readonly<
  Record<string, readonly RegExp[]>
> = {
  "superrare.com": [
    new RegExp(
      `^/artwork/eth/${CONTRACT_PART_REGEX}/${NUMERIC_ID_PART_REGEX}/?$`
    ),
  ],
  "transient.xyz": [
    new RegExp(
      `^/nfts/ethereum/${CONTRACT_PART_REGEX}/${NUMERIC_ID_PART_REGEX}/?$`
    ),
    new RegExp(`^/mint/${SLUG_ID_PART_REGEX}/?$`),
  ],
  "manifold.xyz": [
    new RegExp(`^/@${USER_PART_REGEX}/id/${NUMERIC_ID_PART_REGEX}/?$`),
  ],
  "foundation.app": [
    new RegExp(`^/mint/eth/${CONTRACT_PART_REGEX}/${NUMERIC_ID_PART_REGEX}/?$`),
  ],
  "gamma.io": [
    new RegExp(
      `^/ordinals/(?:${GAMMAIO_ID_PART_REGEX}|prints/${GAMMAIO_ID_PART_REGEX}/details)/?$`
    ),
    new RegExp(`^/inscriptions/${GAMMAIO_ID_PART_REGEX}/?$`),
    new RegExp(`^/ordinals/inscriptions/${GAMMAIO_ID_PART_REGEX}/?$`),
    new RegExp(
      `^/ordinals/collections/${SLUG_ID_PART_REGEX}/inscriptions/${GAMMAIO_ID_PART_REGEX}/?$`
    ),
    new RegExp(
      `^/collections/${SLUG_ID_PART_REGEX}/(?!tokens/?$)${GAMMAIO_ID_PART_REGEX}/?$`
    ),
    new RegExp(
      `^/collections/${SLUG_ID_PART_REGEX}/tokens/${GAMMAIO_ID_PART_REGEX}/?$`
    ),
    new RegExp(`^/stacks/nfts/${GAMMAIO_ID_PART_REGEX}/?$`),
  ],
  "opensea.io": [
    new RegExp(
      `^/item/ethereum/${CONTRACT_PART_REGEX}/${NUMERIC_ID_PART_REGEX}/?$`
    ),
    new RegExp(
      `^/assets/ethereum/${CONTRACT_PART_REGEX}/${NUMERIC_ID_PART_REGEX}/?$`
    ),
  ],
};

const normalizeHostname = (value: string): string =>
  value.trim().toLowerCase().replace(/\.+$/, "");

const parseCurationUrl = (value: string): URL | null => {
  const normalizedValue = HAS_SCHEME_REGEX.test(value)
    ? value
    : `https://${value}`;
  try {
    const url = new URL(normalizedValue);
    if (url.protocol !== "https:") {
      return null;
    }
    if (!url.hostname) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
};

const getAllowedDomain = (url: URL): string | null => {
  const hostname = normalizeHostname(url.hostname);
  if (ALLOWED_DOMAIN_PATH_PATTERNS[hostname]) {
    return hostname;
  }

  if (hostname.startsWith("www.")) {
    const domainWithoutWww = hostname.slice(4);
    if (ALLOWED_DOMAIN_PATH_PATTERNS[domainWithoutWww]) {
      return domainWithoutWww;
    }
  }

  return null;
};

const matchesAllowedPathPattern = (
  domain: string,
  pathname: string
): boolean => {
  const patterns = ALLOWED_DOMAIN_PATH_PATTERNS[domain];
  if (!patterns) {
    return false;
  }
  return patterns.some((pattern) => pattern.test(pathname));
};

const isAllowedCurationUrl = (url: URL): boolean => {
  if (url.username || url.password || url.port) {
    return false;
  }
  if (url.search.length || url.hash.length) {
    return false;
  }

  const allowedDomain = getAllowedDomain(url);
  if (!allowedDomain) {
    return false;
  }

  return matchesAllowedPathPattern(allowedDomain, url.pathname);
};

const toCanonicalHttpsUrl = (url: URL): string => {
  return `https://${normalizeHostname(url.hostname)}${url.pathname}`;
};

export const normalizeCurationDropInput = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed.length || HAS_WHITESPACE_REGEX.test(trimmed)) {
    return null;
  }

  const parsedUrl = parseCurationUrl(trimmed);
  if (!parsedUrl || !isAllowedCurationUrl(parsedUrl)) {
    return null;
  }

  return toCanonicalHttpsUrl(parsedUrl);
};

export const validateCurationDropInput = (
  value: string,
  locale: MessageLocale = DEFAULT_LOCALE
): CurationUrlValidationResult => {
  const trimmed = value.trim();
  if (!trimmed.length || HAS_WHITESPACE_REGEX.test(trimmed)) {
    return {
      error: true,
      helperText: t(locale, "waveComposition.curation.urlOnly"),
    };
  }

  const parsedUrl = parseCurationUrl(trimmed);
  if (!parsedUrl) {
    return {
      error: true,
      helperText: t(locale, "waveComposition.curation.invalidUrl"),
    };
  }

  if (!isAllowedCurationUrl(parsedUrl)) {
    return {
      error: true,
      helperText: t(locale, "waveComposition.curation.unsupportedUrl"),
    };
  }

  return null;
};
