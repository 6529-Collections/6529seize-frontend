import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useWaveChainSettings } from "@/components/waves/specs/useWaveChainSettings";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  chainWaveManager,
  writeChainWaveGroup,
  writeChainWaveSettings,
} from "@/lib/chain-waves/waveSettings";
import {
  writeChainGroupCreate,
  writeChainGroupReplace,
} from "@/lib/chain-waves/groupWriters";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import { createMockApiWave } from "@/__tests__/utils/mockFactories";

const viewer = {
  wallet: "0x1111111111111111111111111111111111111111" as string | null,
};
jest.mock("@/components/chain-waves/useChainViewer", () => ({
  useChainViewer: () => viewer.wallet,
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => true,
  useWaveMovedToChain: () => true,
}));
jest.mock("wagmi", () => {
  const { createContext } = jest.requireActual("react");
  return { WagmiContext: createContext({ config: true }) };
});
const mockAccount: { connector?: { id: string } } = {};
jest.mock("wagmi/actions", () => ({ getAccount: () => mockAccount }));
jest.mock("@/wagmiConfig/desktopBrowserWalletConnector", () => ({
  DESKTOP_BROWSER_WALLET_CONNECTOR_ID: "desktopBrowserWallet",
}));
jest.mock("@/lib/chain-waves/waveSettings", () => ({
  chainWaveManager: jest.fn(),
  writeChainWaveSettings: jest.fn(),
  writeChainWaveGroup: jest.fn(),
}));
// The writer's own test checks isGroupUnchanged; here it stands for it.
jest.mock("@/lib/chain-waves/groupWriters", () => ({
  isGroupUnchanged: (error: unknown) =>
    error instanceof Error &&
    error.message === "This group already is what you set, so nothing changed.",
  writeChainGroupCreate: jest.fn(),
  writeChainGroupReplace: jest.fn(),
}));

const UUID = "0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8";
const PRINCIPAL = `0x${"11".repeat(32)}`;

const waveWith = (over: Partial<ApiWave> = {}): ApiWave =>
  createMockApiWave({
    id: UUID,
    visibility: { scope: { group: null } } as unknown as ApiWave["visibility"],
    chat: {
      enabled: true,
      scope: { group: null },
    } as unknown as ApiWave["chat"],
    wave: {
      admin_group: { group: { id: "admins" } },
    } as unknown as ApiWave["wave"],
    ...over,
  });

function setup(ask?: boolean, id = UUID, over: Partial<ApiWave> = {}) {
  const queryClient = new QueryClient();
  const invalidate = jest.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const wave = waveWith({ id, ...over });
  const hook = renderHook(
    () => useWaveChainSettings(wave, ask === undefined ? undefined : { ask }),
    { wrapper }
  );
  return { ...hook, invalidate, wave };
}

beforeEach(() => {
  jest.clearAllMocks();
  delete mockAccount.connector;
  viewer.wallet = "0x1111111111111111111111111111111111111111";
});

describe("useWaveChainSettings", () => {
  it("lets the wave's manager sign once the 6529 Network says so", async () => {
    jest.mocked(chainWaveManager).mockResolvedValue({
      principalId: PRINCIPAL,
      controller: false,
      manager: true,
    } as never);
    const { result } = setup();
    expect(result.current.manager).toBe("loading");
    expect(result.current.canSign).toBe(false);
    await waitFor(() => expect(result.current.manager).toBe("yes"));
    expect(result.current.canSign).toBe(true);
  });

  it.each([
    ["no", null],
    ["no", { principalId: PRINCIPAL, controller: false, manager: false }],
    ["unknown", { principalId: PRINCIPAL, controller: false, manager: null }],
  ] as const)("says %s for %j", async (state, answer) => {
    jest.mocked(chainWaveManager).mockResolvedValue(answer as never);
    const { result } = setup();
    await waitFor(() => expect(result.current.manager).toBe(state));
    expect(result.current.canSign).toBe(false);
  });

  it("says unknown when the 6529 Network can't be read", async () => {
    jest.mocked(chainWaveManager).mockRejectedValue(new Error("down"));
    const { result } = setup();
    await waitFor(() => expect(result.current.manager).toBe("unknown"), {
      timeout: 4000,
    });
  });

  it("reads nothing when asked not to", () => {
    const { result } = setup(false);
    expect(result.current.manager).toBe("none");
    expect(chainWaveManager).not.toHaveBeenCalled();
  });

  it("reads nothing with no wallet connected", () => {
    viewer.wallet = null;
    const { result } = setup();
    expect(result.current.manager).toBe("none");
    expect(chainWaveManager).not.toHaveBeenCalled();
  });

  it("saves with what 6529.io says of the wave, then reads the manager again", async () => {
    jest.mocked(chainWaveManager).mockResolvedValue(null as never);
    jest.mocked(writeChainWaveSettings).mockResolvedValue({
      changed: true,
      txId: "0x01",
      metadataCid: "0x02",
    } as never);
    const { result, invalidate } = setup();
    await act(async () => {
      await result.current.save({ adminDropDeletionEnabled: true });
    });
    expect(writeChainWaveSettings).toHaveBeenCalledWith(
      expect.anything(),
      viewer.wallet,
      expect.objectContaining({
        waveId: UUID,
        edit: { adminDropDeletionEnabled: true },
        on6529io: {
          legacyId: UUID,
          readGroup: null,
          postGroup: null,
          adminGroup: "admins",
        },
      })
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["chain-wave-manager", UUID],
    });
  });

  it("sets a group with what 6529.io says of the wave, and says whether the wallet controls it", async () => {
    jest.mocked(chainWaveManager).mockResolvedValue({
      principalId: PRINCIPAL,
      controller: true,
      manager: true,
    } as never);
    jest.mocked(writeChainWaveGroup).mockResolvedValue({
      changed: true,
      txId: "0x01",
      metadataCid: "0x02",
    } as never);
    const { result } = setup();
    await waitFor(() => expect(result.current.controller).toBe(true));
    await act(async () => {
      await result.current.saveGroup(["read", "post"], "garden");
    });
    expect(writeChainWaveGroup).toHaveBeenCalledWith(
      expect.anything(),
      viewer.wallet,
      expect.objectContaining({
        waveId: UUID,
        roles: ["read", "post"],
        groupId: "garden",
        on6529io: {
          legacyId: UUID,
          readGroup: null,
          postGroup: null,
          adminGroup: "admins",
        },
        inDesktop: false,
      })
    );
  });

  it("tells the group writer when the wallet is 6529 Desktop's", async () => {
    mockAccount.connector = { id: "desktopBrowserWallet" };
    jest.mocked(chainWaveManager).mockResolvedValue(null as never);
    jest.mocked(writeChainWaveGroup).mockResolvedValue({
      changed: false,
    } as never);
    const { result } = setup();
    await act(async () => {
      await result.current.saveGroup(["read"], "garden");
    });
    expect(writeChainWaveGroup).toHaveBeenCalledWith(
      expect.anything(),
      viewer.wallet,
      expect.objectContaining({ inDesktop: true })
    );
  });

  it("sends one settings change per wave at a time", async () => {
    jest.mocked(chainWaveManager).mockResolvedValue(null as never);
    let finish: () => void = () => undefined;
    jest.mocked(writeChainWaveSettings).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () =>
            resolve({
              changed: true,
              txId: "0x01",
              metadataCid: "0x02",
            } as never);
        })
    );
    const { result } = setup();
    let first: Promise<unknown> = Promise.resolve();
    await act(async () => {
      first = result.current.save({ linksDisabled: true });
      await Promise.resolve();
    });
    await waitFor(() => expect(writeChainWaveSettings).toHaveBeenCalled());
    await expect(
      result.current.save({ adminDropDeletionEnabled: true })
    ).rejects.toThrow(/on its way/);
    await act(async () => {
      finish();
      await first;
    });
    expect(writeChainWaveSettings).toHaveBeenCalledTimes(1);
  });
});

describe("a settings change sent but not in a block yet", () => {
  it("keeps the wave for five minutes, then lets the next change go", async () => {
    // Another wave than the tests above, so their writes don't touch it.
    const other = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
    jest.mocked(writeChainWaveSettings).mockRejectedValueOnce(
      Object.assign(new Error("not in a block yet"), {
        name: "ChainEntryPendingError",
      })
    );
    // Nothing is read (ask false), so only the hold uses a timer.
    const { result } = setup(false, other);
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
    try {
      await expect(
        result.current.save({ linksDisabled: true })
      ).rejects.toThrow(/not in a block yet/);
      await expect(
        result.current.save({ linksDisabled: true })
      ).rejects.toThrow(/on its way/);
      expect(writeChainWaveSettings).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(5 * 60_000);
    } finally {
      jest.useRealTimers();
    }
    jest.mocked(writeChainWaveSettings).mockResolvedValueOnce({
      changed: true,
      txId: "0x01",
      metadataCid: "0x02",
    } as never);
    await expect(result.current.save({ linksDisabled: true })).resolves.toEqual(
      expect.objectContaining({ changed: true })
    );
    expect(writeChainWaveSettings).toHaveBeenCalledTimes(2);
  });
});

describe("what the writer checks the 6529 Network against", () => {
  /** The `on6529io` a save of this wave hands the writer. */
  async function on6529ioFor(id: string, over: Partial<ApiWave>) {
    jest.mocked(writeChainWaveSettings).mockResolvedValue({
      changed: true,
      txId: "0x01",
      metadataCid: "0x02",
    } as never);
    const { result } = setup(false, id, over);
    await act(async () => {
      await result.current.save({ adminDropDeletionEnabled: true });
    });
    return (
      jest.mocked(writeChainWaveSettings).mock.calls.at(-1)?.[2] as {
        readonly on6529io: unknown;
      }
    ).on6529io;
  }

  it("names an imported wave's id and each group's 6529.io id", async () => {
    await expect(
      on6529ioFor("2b3c4d5e-6f70-4b81-9c92-a3b4c5d6e7f8", {
        visibility: {
          scope: { group: { id: "viewers" } },
        } as unknown as ApiWave["visibility"],
      })
    ).resolves.toEqual({
      legacyId: "2b3c4d5e-6f70-4b81-9c92-a3b4c5d6e7f8",
      readGroup: "viewers",
      postGroup: null,
      adminGroup: "admins",
    });
  });

  it("doesn't check the chat group while chat is off, nor an id that isn't a UUID", async () => {
    await expect(
      on6529ioFor(`0x${"05".repeat(32)}`, {
        chat: {
          enabled: false,
          scope: { group: null },
        } as unknown as ApiWave["chat"],
      })
    ).resolves.toEqual({
      legacyId: null,
      readGroup: null,
      postGroup: undefined,
      adminGroup: "admins",
    });
  });
});

describe("useWaveChainSettings's group writers", () => {
  const payload = { name: "Garden" } as ApiCreateGroup;
  const receipt = {
    groupId: `0x${"9a".repeat(32)}`,
    txId: `0x${"79".repeat(32)}`,
    docCid: `0x${"01".repeat(36)}`,
  };

  beforeEach(() => {
    jest.mocked(chainWaveManager).mockResolvedValue(null as never);
  });

  it("makes a group with the connected wallet", async () => {
    jest.mocked(writeChainGroupCreate).mockResolvedValue(receipt as never);
    const { result } = setup();
    await act(async () => {
      await expect(result.current.createGroup(payload)).resolves.toBe(receipt);
    });
    expect(writeChainGroupCreate).toHaveBeenCalledWith(
      expect.anything(),
      viewer.wallet,
      { payload }
    );
  });

  it("changes a group in place (GROUP_REPLACE) with the connected wallet", async () => {
    jest.mocked(writeChainGroupReplace).mockResolvedValue(receipt as never);
    const { result } = setup();
    await act(async () => {
      await expect(
        result.current.replaceGroup("garden", payload)
      ).resolves.toBe(receipt);
    });
    expect(writeChainGroupReplace).toHaveBeenCalledWith(
      expect.anything(),
      viewer.wallet,
      { payload, groupId: "garden" }
    );
    expect(writeChainGroupCreate).not.toHaveBeenCalled();
  });

  it("answers null, not a failure, when the group already is that form", async () => {
    jest
      .mocked(writeChainGroupReplace)
      .mockRejectedValue(
        new Error("This group already is what you set, so nothing changed.")
      );
    const { result } = setup();
    await act(async () => {
      await expect(
        result.current.replaceGroup("garden", payload)
      ).resolves.toBeNull();
    });

    jest
      .mocked(writeChainGroupReplace)
      .mockRejectedValue(new Error("Only the controller can."));
    await act(async () => {
      await expect(
        result.current.replaceGroup("garden", payload)
      ).rejects.toThrow("Only the controller can.");
    });
  });

  it("changes a group in place in 6529 Desktop, whose browser page signs it", async () => {
    mockAccount.connector = { id: "desktopBrowserWallet" };
    jest.mocked(writeChainGroupReplace).mockResolvedValue(receipt as never);
    const { result } = setup();
    await act(async () => {
      await expect(
        result.current.replaceGroup("garden", payload)
      ).resolves.toBe(receipt);
    });
    expect(writeChainGroupReplace).toHaveBeenCalledWith(
      expect.anything(),
      viewer.wallet,
      { payload, groupId: "garden" }
    );
  });

  it("makes no group in 6529 Desktop, where the wave's change can't follow", async () => {
    mockAccount.connector = { id: "desktopBrowserWallet" };
    const { result } = setup();
    await act(async () => {
      await expect(result.current.createGroup(payload)).rejects.toMatchObject({
        code: "inDesktop",
      });
    });
    expect(writeChainGroupCreate).not.toHaveBeenCalled();
  });

  it("asks for a wallet before it makes or changes a group", async () => {
    viewer.wallet = null;
    const { result } = setup();
    await act(async () => {
      await expect(
        result.current.replaceGroup("garden", payload)
      ).rejects.toMatchObject({ code: "connectWallet" });
      await expect(result.current.createGroup(payload)).rejects.toMatchObject({
        code: "connectWallet",
      });
    });
    expect(writeChainGroupReplace).not.toHaveBeenCalled();
    expect(writeChainGroupCreate).not.toHaveBeenCalled();
  });
});
