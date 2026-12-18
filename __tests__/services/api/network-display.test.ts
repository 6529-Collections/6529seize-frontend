import { reportDisplayResponse } from "@/services/api/display-response";
import {
  observeGivenRatings,
  profileDisplay,
  reportNetworkDisplay,
  subscribeToDisplay,
} from "@/services/api/network-display";
it("reports finalized fallback only for the open profile and clears it after recovery or unmount", () => {
  const listener = jest.fn();
  const off = subscribeToDisplay("Alice", listener);
  const url = "https://example.test/api/identities/alice";
  reportNetworkDisplay(url + "/activity", "finalized");
  reportNetworkDisplay(url, "unknown");
  reportNetworkDisplay(url + "2", "finalized");
  expect(listener).not.toHaveBeenCalled();
  reportNetworkDisplay(url, "finalized");
  expect(profileDisplay("alice")).toBe("finalized");
  reportNetworkDisplay(url, "completed");
  expect(profileDisplay("alice")).toBe("completed");
  expect(listener).toHaveBeenCalledTimes(2);
  const rep = "https://example.test/api/profiles/alice/rep/overview";
  reportNetworkDisplay(rep, "finalized");
  reportNetworkDisplay(url, "completed");
  expect(profileDisplay("alice")).toBe("finalized");
  reportNetworkDisplay(rep, "completed");
  expect(profileDisplay("alice")).toBe("completed");
  off();
  expect(profileDisplay("alice")).toBeUndefined();
});

it("matches a mixed-case path and its encoded profile without crossing identities", () => {
  const off = subscribeToDisplay("A%20B", jest.fn());
  const root = "https://example.test/api/";
  reportDisplayResponse(root + "identities/a%20B", "finalized");
  expect(profileDisplay("A B")).toBe("finalized");
  reportNetworkDisplay(root + "profiles/a%2520b/rep/overview", "completed");
  expect(profileDisplay("A B")).toBe("finalized");
  reportNetworkDisplay(root + "identities/A%20b", "completed");
  expect(profileDisplay("a b")).toBe("completed");
  off();
});

it("keeps a finalized contributor page until that page refreshes", () => {
  const detail = "profiles/Alice/rep/ratings/by-rater";
  const off = subscribeToDisplay(detail, jest.fn());
  const url =
    "https://example.test/api/profiles/ALICE/rep/ratings/by-rater?page=";
  reportNetworkDisplay(url + "1", "finalized");
  reportNetworkDisplay(url + "2", "completed");
  expect(profileDisplay(detail)).toBe("finalized");
  reportNetworkDisplay(url + "1", "completed");
  expect(profileDisplay(detail)).toBe("completed");
  off();
});

it.each(["rep", "cic"] as const)(
  "keeps %s given fallback visible only to active readers",
  (matter) => {
    const off = subscribeToDisplay("Alice", jest.fn());
    const url =
      "https://example.test/api/profiles/alice/" + matter + "/overview";
    const given = url + "?direction=outgoing";
    const close = observeGivenRatings("Alice", matter);
    const other = observeGivenRatings("alice", matter);
    reportNetworkDisplay(given, "finalized");
    reportNetworkDisplay(url, "completed");
    close();
    expect(profileDisplay("alice")).toBe("finalized");
    other();
    expect(profileDisplay("alice")).toBe("completed");
    const reopen = observeGivenRatings("alice", matter);
    expect(profileDisplay("alice")).toBe("finalized");
    reportNetworkDisplay(given, "completed");
    expect(profileDisplay("alice")).toBe("completed");
    reportNetworkDisplay(url, "finalized");
    reportNetworkDisplay(given, "completed");
    expect(profileDisplay("alice")).toBe("finalized");
    reopen();
    off();
    expect(profileDisplay("alice")).toBeUndefined();
  }
);

it("keeps a finalized REP category page until that page refreshes", () => {
  const off = subscribeToDisplay("Alice", jest.fn());
  const url = "https://example.test/api/profiles/alice/rep/categories?page=";
  reportNetworkDisplay(url + "1&page_size=25", "finalized");
  reportNetworkDisplay(url + "2&page_size=25", "completed");
  expect(profileDisplay("alice")).toBe("finalized");
  reportNetworkDisplay(url + "1&page_size=25", "completed");
  expect(profileDisplay("alice")).toBe("completed");
  off();
});
