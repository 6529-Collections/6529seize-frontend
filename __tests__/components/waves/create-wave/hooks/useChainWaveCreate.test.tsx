import { act, renderHook, waitFor } from "@testing-library/react";
import { WagmiContext } from "wagmi";
import type { ReactNode } from "react";
import { useChainWaveCreate } from "@/components/waves/create-wave/hooks/useChainWaveCreate";
import { getCreateWaveDropRequest } from "@/components/waves/create-wave/services/createWaveDropRequest";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import {
  ChainEntryPendingError,
  type ChainEntryStage,
} from "@/lib/chain-waves/entryWriters";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { assertGatewayReady } from "@/lib/chain-waves/signing";
import { createChainWave } from "@/lib/chain-waves/waveCreateWriters";
import { commonApiFetch } from "@/services/api/common-api";
import type { CreateWaveConfig } from "@/types/waves.types";

const WALLET = "0x1111111111111111111111111111111111111111";
/** It asks 6529.io for the new wave every 5 seconds, for up to 5 minutes. */
const OPEN_POLL = 5_000;
const OPEN_WAIT = 300_000;
const WAVE = `0x${"5e".repeat(32)}`;
const PARENT = "6f1d2b1e-6a0c-4f43-9e47-0d3f0b4c2a11";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
const mockInDesktop = jest.fn(() => false);
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => mockInDesktop(),
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => "0x1111111111111111111111111111111111111111",
}));
jest.mock("@/lib/chain-waves/signing", () => ({
  assertGatewayReady: jest.fn(),
}));
jest.mock("@/lib/chain-waves/waveCreateWriters", () => ({
  // The real Desktop check: the hook asks it before anything else.
  assertNotInDesktop: jest.requireActual("@/lib/chain-waves/waveCreateWriters")
    .assertNotInDesktop,
  createChainWave: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));
jest.mock(
  "@/components/waves/create-wave/services/createWaveDropRequest",
  () => ({
    getCreateWaveDropRequest: jest.fn(),
  })
);
jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({
  multiPartUpload: jest.fn(),
}));

const hold = assertGatewayReady as jest.Mock;
const write = createChainWave as jest.Mock;
const apiGet = commonApiFetch as jest.Mock;
const describeDrop = getCreateWaveDropRequest as jest.Mock;
const upload = multiPartUpload as jest.Mock;

const drop = {
  title: null,
  parts: [{ content: "A place to talk about the cards", media: [] }],
  referenced_nfts: [],
  mentioned_users: [],
  metadata: [],
  signature: null,
} as never;
const image = new File(["x"], "card-talk.png", { type: "image/png" });
const config = (overrides: Record<string, unknown> = {}) =>
  ({
    overview: { name: "Card talk", type: "CHAT", image: null },
    groups: {
      canView: "viewers",
      canDrop: null,
      canVote: null,
      canChat: "chatters",
      admin: null,
    },
    chat: { enabled: true },
    drops: { adminCanDeleteDrops: true },
    dates: {},
    display: { customRules: "Be kind" },
    ...overrides,
  }) as unknown as CreateWaveConfig;

const wagmiConfig = {} as never;
const wrapper = ({ children }: { children: ReactNode }) => (
  <WagmiContext.Provider value={wagmiConfig}>{children}</WagmiContext.Provider>
);

beforeEach(() => {
  jest.clearAllMocks();
  mockInDesktop.mockReturnValue(false);
  hold.mockResolvedValue(undefined);
  describeDrop.mockResolvedValue({
    title: null,
    parts: [
      {
        content: "A place to talk about the cards",
        media: [{ url: "https://cdn.example/a.png", mime_type: "image/png" }],
      },
    ],
    referenced_nfts: [],
    mentioned_users: [],
    metadata: [],
    signature: null,
  });
  upload.mockResolvedValue({ url: "https://cdn.example/card-talk.png" });
  write.mockResolvedValue({ waveId: WAVE, txId: WAVE, metadataCid: WAVE });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useChainWaveCreate", () => {
  it("holds for the gateway before any upload, then writes what the form set", async () => {
    apiGet.mockResolvedValue({ id: WAVE });
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });

    let made: unknown;
    await act(async () => {
      made = await result.current.create({
        config: config({
          overview: { name: "Card talk", type: "CHAT", image },
        }),
        drop,
        parentWaveId: null,
      });
    });

    expect(made).toEqual({ kind: "made", waveId: WAVE, opened: true });
    expect(hold.mock.invocationCallOrder[0]).toBeLessThan(
      describeDrop.mock.invocationCallOrder[0] ?? 0
    );
    expect(hold.mock.invocationCallOrder[0]).toBeLessThan(
      upload.mock.invocationCallOrder[0] ?? 0
    );
    expect(write).toHaveBeenCalledWith(
      wagmiConfig,
      WALLET,
      expect.objectContaining({
        name: "Card talk",
        picture: "https://cdn.example/card-talk.png",
        chatEnabled: true,
        linksDisabled: false,
        adminDropDeletionEnabled: true,
        metadata: { "wave_display.rules.custom": "Be kind" },
        parentWaveId: null,
        parentIsSubwave: false,
        groups: { read: "viewers", post: "chatters", admin: null },
        inDesktop: false,
      })
    );
    expect(apiGet).toHaveBeenCalledWith({ endpoint: `waves/${WAVE}` });
  });

  it("uploads nothing while the gateway catches up", async () => {
    hold.mockRejectedValue(
      new ChainOperationError(
        "not_ready",
        "The 6529 Network connection is catching up. Nothing was signed."
      )
    );
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
    let made: unknown;
    await act(async () => {
      made = await result.current.create({
        config: config(),
        drop,
        parentWaveId: null,
      });
    });
    // The page's own sentence for a gateway that is catching up.
    expect(made).toEqual({
      kind: "failed",
      message:
        "The 6529 Network connection is catching up, so nothing was signed. Try again once it has caught up.",
    });
    expect(describeDrop).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it("says in 6529 Desktop that it doesn't work there, before anything is read or uploaded", async () => {
    mockInDesktop.mockReturnValue(true);
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
    let made: unknown;
    await act(async () => {
      made = await result.current.create({
        config: config({
          overview: { name: "Card talk", type: "CHAT", image },
        }),
        drop,
        parentWaveId: PARENT,
      });
    });
    expect(made).toEqual({
      kind: "failed",
      message:
        "Making a wave doesn't work in 6529 Desktop yet. Nothing was signed. Open 6529.io in your web browser to make it.",
    });
    expect(hold).not.toHaveBeenCalled();
    expect(apiGet).not.toHaveBeenCalled();
    expect(describeDrop).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it("refuses a description with a mention before anything is uploaded", async () => {
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
    let made: unknown;
    await act(async () => {
      made = await result.current.create({
        config: config(),
        drop: { ...(drop as object), mentioned_users: [{}] } as never,
        parentWaveId: null,
      });
    });
    expect(made).toMatchObject({
      kind: "failed",
      message: expect.stringContaining(
        "A new wave's description can hold text and media only."
      ),
    });
    expect(hold).not.toHaveBeenCalled();
    expect(describeDrop).not.toHaveBeenCalled();
  });

  it("tells the writer when 6529.io lists the parent with a parent of its own", async () => {
    apiGet.mockImplementation(async ({ endpoint }: { endpoint: string }) =>
      endpoint === `waves/${PARENT}`
        ? { id: PARENT, parent_wave: { id: "grandparent" } }
        : { id: WAVE }
    );
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
    await act(async () => {
      await result.current.create({
        config: config(),
        drop,
        parentWaveId: PARENT,
      });
    });
    expect(write).toHaveBeenCalledWith(
      wagmiConfig,
      WALLET,
      expect.objectContaining({ parentWaveId: PARENT, parentIsSubwave: true })
    );
  });

  it("asks 6529.io for the wave every 5 seconds, and says when it hasn't copied it in 5 minutes", async () => {
    jest.useFakeTimers();
    apiGet.mockRejectedValue(new Error("Wave not found"));
    const stages: (string | null)[] = [];
    const { result } = renderHook(
      () => {
        const created = useChainWaveCreate();
        stages.push(created.stage);
        return created;
      },
      { wrapper }
    );
    let made: unknown;
    let done = false;
    act(() => {
      void result.current
        .create({ config: config(), drop, parentWaveId: null })
        .then((value) => {
          made = value;
          done = true;
        });
    });
    for (let waited = 0; !done && waited <= OPEN_WAIT; waited += OPEN_POLL) {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(OPEN_POLL);
      });
    }
    expect(made).toEqual({ kind: "made", waveId: WAVE, opened: false });
    // Once at once, then every 5 seconds until 5 minutes have passed.
    expect(apiGet).toHaveBeenCalledTimes(OPEN_WAIT / OPEN_POLL + 1);
    expect(stages).toContain("opening");
  });

  it("passes on the stages the writer reports", async () => {
    // Each step waits for the test, so the form shows every stage.
    let resume: () => void = () => undefined;
    const paused = () =>
      new Promise<void>((resolve) => {
        resume = resolve;
      });
    write.mockImplementation(
      async (
        _config: unknown,
        _wallet: unknown,
        input: { onStage: (stage: ChainEntryStage) => void }
      ) => {
        input.onStage("wallet");
        await paused();
        input.onStage("waiting");
        await paused();
        return { waveId: WAVE, txId: WAVE, metadataCid: WAVE };
      }
    );
    apiGet.mockImplementation(() => paused().then(() => ({ id: WAVE })));
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
    let made: Promise<unknown> = Promise.resolve();
    act(() => {
      made = result.current.create({
        config: config(),
        drop,
        parentWaveId: null,
      });
    });
    expect(result.current.stage).toBe("preparing");
    await waitFor(() => expect(result.current.stage).toBe("wallet"));
    act(() => resume());
    await waitFor(() => expect(result.current.stage).toBe("sending"));
    act(() => resume());
    await waitFor(() => expect(result.current.stage).toBe("in_block"));
    await act(async () => {
      resume();
      await made;
    });
    await expect(made).resolves.toEqual({
      kind: "made",
      waveId: WAVE,
      opened: true,
    });
    expect(result.current.stage).toBeNull();
  });

  it("reads a wave sent with no block yet as pending", async () => {
    write.mockRejectedValue(
      new ChainEntryPendingError(
        "Your new wave was sent to the 6529 Network but isn't in a block yet. Check your waves in a few minutes before you try again.",
        null
      )
    );
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
    let made: unknown;
    await act(async () => {
      made = await result.current.create({
        config: config(),
        drop,
        parentWaveId: null,
      });
    });
    expect(made).toEqual({
      kind: "pending",
      message:
        "Your new wave was sent to the 6529 Network but isn't in a block yet. Check your waves in a few minutes before you try again.",
    });
  });
});
