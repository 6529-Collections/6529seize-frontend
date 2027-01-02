/**
 * The internal host and Sentry Cloud ingest hosts during migration,
 * as they appear in a public DSN such as `https://<key>@o123.ingest.us.sentry.io/456`.
 *
 * Shared by the CSP report builder in `config/securityHeaders.ts` and the
 * read-only E2E mutation guard in `tests/support/readonlyMutationGuard.ts`,
 * so the host a browser posts CSP reports to is always one the guard ignores.
 */
export const SENTRY_INGEST_HOSTNAME_PATTERN =
  /^(?:sentry\.6529\.io|o\d+\.ingest(?:\.(?:us|de))?\.sentry\.io)$/;

export const INTERNAL_SENTRY_ORIGIN = "https://sentry.6529.io";

export function usesInternalSentry(dsn: string | undefined): boolean {
  if (!dsn) return false;
  try {
    return new URL(dsn).origin === INTERNAL_SENTRY_ORIGIN;
  } catch {
    return false;
  }
}

export function internalSentryOptions(
  dsn: string | undefined,
  baseEndpoint: string | undefined
) {
  if (!usesInternalSentry(dsn)) return {};
  const endpoint = baseEndpoint?.replace(/\/$/, "");
  let environment = "development";
  if (endpoint === "https://staging.6529.io") environment = "staging";
  if (endpoint === "https://6529.io") environment = "production";
  return {
    environment,
    sendClientReports: false,
  };
}
