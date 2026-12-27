import {
  internalSentryOptions,
  usesInternalSentry,
} from "@/config/sentryIngest";

const internalDsn = "https://synthetic@sentry.6529.io/42";

describe("Sentry routing", () => {
  it.each([
    undefined,
    "broken",
    "https://synthetic@o123.ingest.us.sentry.io/42",
    "https://synthetic@sentry.6529.io.example.org/42",
    "https://synthetic@sentry.6529.io:8443/42",
    "http://synthetic@sentry.6529.io/42",
  ])("leaves other or invalid destinations unchanged (%s)", (dsn) => {
    expect(usesInternalSentry(dsn)).toBe(false);
    expect(internalSentryOptions(dsn, "https://6529.io")).toEqual({});
  });

  it.each([
    ["https://6529.io", "production"],
    ["https://6529.io/", "production"],
    ["https://staging.6529.io/", "staging"],
    ["http://localhost:3001", "development"],
    [undefined, "development"],
  ])("labels internal events from %s as %s", (endpoint, environment) => {
    expect(usesInternalSentry(internalDsn)).toBe(true);
    expect(internalSentryOptions(internalDsn, endpoint)).toEqual({
      environment,
      sendClientReports: false,
    });
  });
});
