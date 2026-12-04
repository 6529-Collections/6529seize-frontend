import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { mentions6529Network } from "@/utils/6529-network-message";
import {
  isIndexedDBError,
  sanitizeErrorForUser,
} from "@/utils/error-sanitizer";

const CONNECTION_MESSAGE =
  "Network error. Please check your connection and try again.";

// The API's HTTP 423 refusals (codes IDENTITY_FROZEN, WAVES_FROZEN and
// WAVES_ON_CHAIN), as the backend words them.
const IDENTITY_FROZEN_ON_CHAIN =
  "Profiles, handles, REP and NIC now live on the 6529 Network. " +
  "Change them on the 6529 Network, through this site.";
const IDENTITY_FROZEN_NOMINATION =
  "This wallet has no profile yet, and new profiles can't be made here " +
  "while profiles move to the 6529 Network. " +
  "Nominate a wallet that already has a profile, or try again later.";
const WAVES_FROZEN =
  "Waves and decisions are moving to the 6529 Network. " +
  "Until the move is done, waves, their groups, decisions, entries, votes, " +
  "wave REP and polls can't be changed here. Chat works as usual.";
// Built at runtime so no JWT-shaped literal appears in the source.
const JWT_SHAPED_FIXTURE = [
  "eyJhbGciOiJIUzI1NiJ9",
  "eyJzdWIiOiJmYWtlIn0",
  "ZmFrZS1zaWduYXR1cmU",
].join(".");
const WAVES_ON_CHAIN =
  "This wave moved to the 6529 Network, so this change is made there now, not through this route.";
// The site's own line for WAVES_ON_CHAIN (`wavesMove.onChainRefused`).
const SITE_WAVES_ON_CHAIN =
  "This wave moved to the 6529 Network, so this change can't be made on this site.";

describe("isIndexedDBError", () => {
  it.each([
    "Unable to open database file on disk",
    "UnknownError: Unable to open database file on disk",
  ])("recognizes the WebKit IndexedDB open failure: %s", (message) => {
    expect(isIndexedDBError(message)).toBe(true);
  });

  it.each([
    "Attempt to get a record from database without an in-progress transaction",
    "UnknownError: Attempt to get a record from database without an in-progress transaction",
  ])("recognizes the WebKit IndexedDB record failure: %s", (message) => {
    expect(isIndexedDBError(message)).toBe(true);
  });

  it.each([
    "Unable to open database file",
    "Unable to open database file on disk because it is locked",
    "UnknownError:Unable to open database file on disk",
    "UnknownError: Unable to open database file in memory",
    "Attempt to get a record from database without an in-progress transaction while reopening",
    "UnknownError:Attempt to get a record from database without an in-progress transaction",
    "Attempt to get records from database without an in-progress transaction",
    "Attempt to store a record in an object store without an in-progress transaction",
  ])("does not classify a near-miss database error: %s", (message) => {
    expect(isIndexedDBError(message)).toBe(false);
  });
});

describe("sanitizeErrorForUser and the 6529 Network", () => {
  it.each([
    ["IDENTITY_FROZEN", IDENTITY_FROZEN_ON_CHAIN],
    ["IDENTITY_FROZEN nomination", IDENTITY_FROZEN_NOMINATION],
    ["WAVES_FROZEN", WAVES_FROZEN],
  ])("passes the %s refusal through unchanged", (_code, message) => {
    expect(sanitizeErrorForUser(new Error(message))).toBe(message);
    expect(sanitizeErrorForUser(message)).toBe(message);
    expect(sanitizeErrorForUser({ message })).toBe(message);
  });

  it("gives the site's own line for the WAVES_ON_CHAIN refusal", () => {
    expect(sanitizeErrorForUser(new Error(WAVES_ON_CHAIN))).toBe(
      SITE_WAVES_ON_CHAIN
    );
    expect(sanitizeErrorForUser(WAVES_ON_CHAIN)).toBe(SITE_WAVES_ON_CHAIN);
    expect(sanitizeErrorForUser({ message: WAVES_ON_CHAIN })).toBe(
      SITE_WAVES_ON_CHAIN
    );
    expect(
      sanitizeErrorForUser(new Error(WAVES_ON_CHAIN.toUpperCase()))
    ).toBe(SITE_WAVES_ON_CHAIN);
  });

  it("shows the site's own line in toast details for the WAVES_ON_CHAIN refusal", () => {
    expect(getToastErrorDetails(new Error(WAVES_ON_CHAIN))).toBe(
      SITE_WAVES_ON_CHAIN
    );
    expect(getToastErrorDetails(new Error(WAVES_FROZEN))).toBe(WAVES_FROZEN);
  });

  it("matches the 6529 Network in any case", () => {
    const message = "This change is made on the 6529 NETWORK now.";
    expect(mentions6529Network(message)).toBe(true);
    expect(mentions6529Network("the 6529 network")).toBe(true);
    expect(sanitizeErrorForUser(new Error(message))).toBe(message);
  });

  it.each([
    "Network request failed",
    "NetworkError when attempting to fetch resource.",
    "NETWORK ERROR",
    "network timeout",
  ])("still maps a connection failure to the connection message: %s", (message) => {
    expect(mentions6529Network(message)).toBe(false);
    expect(sanitizeErrorForUser(new Error(message))).toBe(CONNECTION_MESSAGE);
  });

  it("does not treat another number before Network as the 6529 Network", () => {
    expect(sanitizeErrorForUser(new Error("Network 6529 request failed"))).toBe(
      CONNECTION_MESSAGE
    );
  });

  it.each(["6529Network request failed", "6529-Network request failed"])(
    "needs the words 6529 Network with a space: %s",
    (message) => {
      expect(mentions6529Network(message)).toBe(false);
      expect(sanitizeErrorForUser(new Error(message))).toBe(CONNECTION_MESSAGE);
    }
  );

  it("still hides sensitive data in a message about the 6529 Network", () => {
    expect(
      sanitizeErrorForUser(
        new Error("6529 Network refused the request: Bearer abc.def.ghi")
      )
    ).toBe("Authentication error occurred. Please try again.");
    expect(
      sanitizeErrorForUser(
        new Error(`6529 Network: ${JWT_SHAPED_FIXTURE}`)
      )
    ).toBe("Authentication error occurred. Please try again.");
    expect(
      sanitizeErrorForUser(new Error("6529 Network refused it: api_key=abc123"))
    ).toBe("Authentication error occurred. Please try again.");
  });

  it("still hides a 6529 Network message whose error object carries sensitive data", () => {
    expect(
      sanitizeErrorForUser({
        message: WAVES_ON_CHAIN,
        details: { authorization: "abc123" },
      })
    ).toBe("Authentication error occurred. Please try again.");
  });

  it("passes a 6529 Network message through up to 400 characters", () => {
    const prefix = "6529 Network ";
    const atCap = `${prefix}${"x".repeat(400 - prefix.length)}`;
    const overCap = `${atCap}x`;
    expect(atCap).toHaveLength(400);
    expect(sanitizeErrorForUser(new Error(atCap))).toBe(atCap);
    expect(sanitizeErrorForUser(new Error(overCap))).toBe(
      "An error occurred. Please try again."
    );
  });
});
