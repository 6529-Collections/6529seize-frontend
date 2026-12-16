import {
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
