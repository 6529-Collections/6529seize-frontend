import { chainEntryMaySign } from "@/components/waves/create-drop-content/chainEntryMaySign";
import { chainGateway } from "@/lib/chain-identity/gateway";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getReadiness: jest.fn() },
}));

const getReadiness = chainGateway.getReadiness as jest.Mock;
const setToast = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
});

describe("chainEntryMaySign", () => {
  it("stops an entry for the 6529 Network before its signature while the gateway catches up", async () => {
    getReadiness.mockResolvedValue({ ready: false, notReady: "behind" });

    await expect(
      chainEntryMaySign({ toChain: true, locale: "en-US", setToast })
    ).resolves.toBe(false);
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      message:
        "The 6529 Network connection is catching up, so nothing was signed. Try again once it has caught up.",
    });
  });

  it("stops an entry before its signature when the gateway can't be reached", async () => {
    getReadiness.mockRejectedValue(new Error("no answer"));

    await expect(
      chainEntryMaySign({ toChain: true, locale: "en-US", setToast })
    ).resolves.toBe(false);
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      message:
        "The 6529 Network can't be reached right now, so nothing was signed. Try again in a few minutes.",
    });
  });

  it("lets an entry for the 6529 Network go on once the gateway is ready", async () => {
    getReadiness.mockResolvedValue({ ready: true });

    await expect(
      chainEntryMaySign({ toChain: true, locale: "en-US", setToast })
    ).resolves.toBe(true);
    expect(setToast).not.toHaveBeenCalled();
  });

  it("lets an entry for 6529.io go on without a read", async () => {
    await expect(
      chainEntryMaySign({ toChain: false, locale: "en-US", setToast })
    ).resolves.toBe(true);
    expect(getReadiness).not.toHaveBeenCalled();
    expect(setToast).not.toHaveBeenCalled();
  });
});
