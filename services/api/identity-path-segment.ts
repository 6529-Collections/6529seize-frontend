/**
 * A handle or wallet as one lowercase path segment. Route params can arrive
 * percent-encoded or raw, so the value is decoded once (kept as is when it is
 * not valid encoding) and then encoded: both forms give the same segment, and
 * no value can add a path separator. Null for a dot segment, which URLs
 * resolve against the path even when encoded.
 */
export const toIdentityPathSegment = (handleOrWallet: string): string | null => {
  let decoded = handleOrWallet;
  try {
    decoded = decodeURIComponent(handleOrWallet);
  } catch {
    // Not percent-encoded; use the value as it is.
  }
  const normalized = decoded.toLowerCase();
  return normalized === "." || normalized === ".."
    ? null
    : encodeURIComponent(normalized);
};
