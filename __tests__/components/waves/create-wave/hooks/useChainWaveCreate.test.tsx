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
import {
  createChainWave,
  LastWaveMadeError,
  WavePendingError,
  type ChainWaveCreateInput,
  type NewWaveContent,
} from "@/lib/chain-waves/waveCreateWriters";
import { commonApiFetch } from "@/services/api/common-api";
import { MediaUploadRefusedError } from "@/services/uploads/MediaUploadRefusedError";
import type { CreateWaveConfig } from "@/types/waves.types";

const WALLET = "0x1111111111111111111111111111111111111111";
/** It asks 6529.io for the new wave every 5 seconds, for up to 5 minutes. */
const OPEN_POLL = 5_000;
const OPEN_WAIT = 300_000;
/** After a landed wave, it asks 6529.io once and waits up to 5 seconds. */
const LISTED_ASK = 5_000;
const WAVE = `0x${"5e".repeat(32)}`;
const PARENT = "6f1d2b1e-6a0c-4f43-9e47-0d3f0b4c2a11";
const PENDING =
  "Your new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you try again.";
const TX = `0x${"c3".repeat(32)}` as const;

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
const mockSignsNetwork = jest.fn(() => false);
jest.mock("@/services/desktop/desktopBrowserWallet", () => ({
  desktopWalletSignsNetwork: () => mockSignsNetwork(),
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
  // The real Desktop check, which the hook asks before anything else, and
  // the real errors it reads.
  ...jest.requireActual("@/lib/chain-waves/waveCreateWriters"),
  createChainWave: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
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
const uploaded = {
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
};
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
const withImage = () =>
  config({ overview: { name: "Card talk", type: "CHAT", image } });

const wagmiConfig = {} as never;
const wrapper = ({ children }: { children: ReactNode }) => (
  <WagmiContext.Provider value={wagmiConfig}>{children}</WagmiContext.Provider>
);

/** What the writer got back from the hook's uploads, when it asked. */
let contentGiven: NewWaveContent | null = null;
/** The writer: it asks for the uploads once its checks pass, as the real one. */
const writerUploads = async (
  _config: unknown,
  _wallet: unknown,
  input: ChainWaveCreateInput
) => {
  contentGiven = await input.content();
  return { waveId: WAVE, txId: WAVE, metadataCid: WAVE };
};

const createWith = async (
  given: Partial<{
    config: CreateWaveConfig;
    drop: never;
    parentWaveId: string | null;
  }> = {}
) => {
  const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
  let made: unknown;
  await act(async () => {
    made = await result.current.create({
      config: config(),
      drop,
      parentWaveId: null,
      ...given,
    });
  });
  return made;
};

beforeEach(() => {
  jest.clearAllMocks();
  contentGiven = null;
  mockInDesktop.mockReturnValue(false);
  mockSignsNetwork.mockReturnValue(false);
  hold.mockResolvedValue(undefined);
  describeDrop.mockResolvedValue(uploaded);
  upload.mockResolvedValue({ url: "https://cdn.example/card-talk.png" });
  write.mockImplementation(writerUploads);
  apiGet.mockResolvedValue({ id: WAVE });
});

afterEach(() => {
  jest.useRealTimers();
});

describe("useChainWaveCreate", () => {
  it("holds for the gateway, then writes what the form set, uploading only when the writer asks", async () => {
    const made = await createWith({ config: withImage() });

    expect(made).toEqual({ kind: "made", waveId: WAVE, opened: true });
    expect(hold.mock.invocationCallOrder[0]).toBeLessThan(
      write.mock.invocationCallOrder[0] ?? 0
    );
    // The uploads run inside the writer's call, after its checks.
    expect(write.mock.invocationCallOrder[0]).toBeLessThan(
      describeDrop.mock.invocationCallOrder[0] ?? 0
    );
    expect(write.mock.invocationCallOrder[0]).toBeLessThan(
      upload.mock.invocationCallOrder[0] ?? 0
    );
    expect(contentGiven).toEqual({
      picture: "https://cdn.example/card-talk.png",
      description: uploaded,
    });
    expect(write).toHaveBeenCalledWith(
      wagmiConfig,
      WALLET,
      expect.objectContaining({
        name: "Card talk",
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
    expect(apiGet).toHaveBeenCalledWith({
      endpoint: `waves/${WAVE}`,
      signal: expect.any(AbortSignal),
    });
  });

  it("uploads nothing when the writer refuses before asking for the uploads", async () => {
    write.mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "The group for who can see this wave isn't on the 6529 Network yet, so a new wave can't use it. Choose another group or leave it empty."
      )
    );
    const made = await createWith({ config: withImage() });
    expect(made).toEqual({
      kind: "failed",
      message:
        "The group for who can see this wave isn't on the 6529 Network yet, so a new wave can't use it. Choose another group or leave it empty.",
    });
    expect(describeDrop).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("shows Uploading… only while there is a picture or media to upload", async () => {
    // The uploads wait for the test, so the form shows the stage they run
    // in. With every step resolved at once, React renders only the last.
    const stageWhileUploading = async (given: CreateWaveConfig) => {
      let resume: () => void = () => undefined;
      describeDrop.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resume = () => resolve(uploaded);
          })
      );
      const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
      let made: Promise<unknown> = Promise.resolve();
      act(() => {
        made = result.current.create({
          config: given,
          drop,
          parentWaveId: null,
        });
      });
      await waitFor(() => expect(describeDrop).toHaveBeenCalledTimes(1));
      await act(async () => undefined);
      const stage = result.current.stage;
      await act(async () => {
        resume();
        await made;
      });
      expect(result.current.stage).toBeNull();
      return stage;
    };

    expect(await stageWhileUploading(withImage())).toBe("uploading");
    describeDrop.mockClear();
    expect(await stageWhileUploading(config())).toBe("preparing");
  });

  it("says an upload 6529.io refused in its own words", async () => {
    upload.mockRejectedValue(
      new MediaUploadRefusedError(
        "You've reached your upload limit for now. Try again later."
      )
    );
    const made = await createWith({ config: withImage() });
    expect(made).toEqual({
      kind: "failed",
      message: "You've reached your upload limit for now. Try again later.",
    });
  });

  it("doesn't blame the 6529 Network for 6529.io's own upload failure", async () => {
    upload.mockRejectedValue(
      Object.assign(new Error("Internal Server Error"), { status: 500 })
    );
    const made = (await createWith({ config: withImage() })) as {
      readonly message: string;
    };
    expect(made).toEqual({
      kind: "failed",
      message: "Error uploading file. Please try again.",
    });
    expect(made.message).not.toContain("6529 Network");
  });

  it("says 6529.io couldn't load the parent, before anything is uploaded", async () => {
    apiGet.mockRejectedValue("Wave not found");
    const made = await createWith({
      config: withImage(),
      parentWaveId: PARENT,
    });
    expect(made).toEqual({
      kind: "failed",
      message: "6529.io couldn't load this wave. Try again in a minute.",
    });
    expect(write).not.toHaveBeenCalled();
    expect(describeDrop).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("uploads nothing while the gateway catches up", async () => {
    hold.mockRejectedValue(
      new ChainOperationError(
        "not_ready",
        "The 6529 Network connection is catching up. Nothing was signed."
      )
    );
    const made = await createWith();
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

  it("sends a wave to a compatible Desktop browser wallet", async () => {
    mockInDesktop.mockReturnValue(true);
    mockSignsNetwork.mockReturnValue(true);
    const made = await createWith({ config: withImage() });
    expect(made).toEqual({ kind: "made", waveId: WAVE, opened: true });
    expect(write).toHaveBeenCalledWith(
      wagmiConfig,
      WALLET,
      expect.objectContaining({ inDesktop: true })
    );
  });

  it("stops before uploading when Desktop cannot sign this request", async () => {
    mockInDesktop.mockReturnValue(true);
    const made = await createWith({
      config: withImage(),
      parentWaveId: PARENT,
    });
    expect(made).toEqual({
      kind: "failed",
      message:
        "This version of 6529 Desktop can't sign a new wave. Update 6529 Desktop or open 6529.io in your browser.",
    });
    expect(hold).not.toHaveBeenCalled();
    expect(apiGet).not.toHaveBeenCalled();
    expect(describeDrop).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it("refuses a description with a mention before anything is uploaded", async () => {
    const made = await createWith({
      drop: { ...(drop as object), mentioned_users: [{}] } as never,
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

  it("refuses a type other than chat, as a restored older draft can carry, before anything is read", async () => {
    const made = await createWith({
      config: config({ overview: { name: "Card talk", type: "RANK", image } }),
    });
    expect(made).toEqual({
      kind: "failed",
      message:
        "This draft is for a type of wave the 6529 Network can't make yet. Start a new wave instead.",
    });
    expect(hold).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("tells the writer when 6529.io lists the parent with a parent of its own", async () => {
    apiGet.mockImplementation(async ({ endpoint }: { endpoint: string }) =>
      endpoint === `waves/${PARENT}`
        ? { id: PARENT, parent_wave: { id: "grandparent" } }
        : { id: WAVE }
    );
    await createWith({ parentWaveId: PARENT });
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
    // Start immediately and stop before another request at the deadline.
    expect(apiGet).toHaveBeenCalledTimes(OPEN_WAIT / OPEN_POLL);
    expect(stages).toContain("opening");
  });

  it("aborts a stalled listing at the five minute deadline", async () => {
    jest.useFakeTimers();
    apiGet.mockImplementation(
      ({ signal }: { signal: AbortSignal }) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () => reject(new Error("Aborted")));
        })
    );
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
    await act(async () => {
      const made = result.current.create({
        config: config(),
        drop,
        parentWaveId: null,
      });
      await jest.advanceTimersByTimeAsync(OPEN_WAIT);
      await expect(made).resolves.toEqual({
        kind: "made",
        waveId: WAVE,
        opened: false,
      });
    });
    expect(apiGet).toHaveBeenCalledTimes(1);
  });

  it("stops asking 6529.io for the wave once the form is gone", async () => {
    jest.useFakeTimers();
    apiGet.mockRejectedValue(new Error("Wave not found"));
    const { result, unmount } = renderHook(() => useChainWaveCreate(), {
      wrapper,
    });
    act(() => {
      void result.current.create({
        config: config(),
        drop,
        parentWaveId: null,
      });
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(OPEN_POLL);
    });
    const asked = apiGet.mock.calls.length;
    expect(asked).toBeGreaterThan(0);
    unmount();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(OPEN_POLL * 4);
    });
    // At most the one ask the timer already held.
    expect(apiGet.mock.calls.length).toBeLessThanOrEqual(asked + 1);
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

  it("reads a wave sent with no block yet as pending, with its transaction", async () => {
    write.mockRejectedValue(new WavePendingError(PENDING, TX));
    const made = await createWith();
    expect(made).toEqual({ kind: "pending", message: PENDING, txId: TX });
  });

  it("reads any other wait as pending with no transaction to link", async () => {
    write.mockRejectedValue(new ChainEntryPendingError(PENDING, null));
    const made = await createWith();
    expect(made).toEqual({ kind: "pending", message: PENDING, txId: null });
  });

  it("reads the last wave landing as made, with that wave to open, not as a failure", async () => {
    write.mockRejectedValue(new LastWaveMadeError(WAVE as never));
    const made = await createWith();
    expect(made).toEqual({
      kind: "lastMade",
      waveId: WAVE,
      message:
        "Your last new wave is made, so nothing was signed. Open it, or press Create again to make another.",
    });
  });

  it("asks 6529.io once whether it lists the landed wave", async () => {
    write.mockRejectedValue(new LastWaveMadeError(WAVE as never));
    await createWith();
    expect(apiGet).toHaveBeenCalledTimes(1);
    expect(apiGet).toHaveBeenCalledWith({
      endpoint: `waves/${WAVE}`,
      signal: expect.any(AbortSignal),
    });
  });

  it("gives 6529.io 5 seconds to answer for a landed wave, then says it doesn't show it yet", async () => {
    jest.useFakeTimers();
    write.mockRejectedValue(new LastWaveMadeError(WAVE as never));
    // An ask with no answer until it is called off.
    apiGet.mockImplementation(
      ({ signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () =>
            reject(new Error("The ask was called off"))
          );
        })
    );
    const { result } = renderHook(() => useChainWaveCreate(), { wrapper });
    let made: unknown;
    act(() => {
      void result.current
        .create({ config: config(), drop, parentWaveId: null })
        .then((value) => {
          made = value;
        });
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(LISTED_ASK - 1);
    });
    expect(made).toBeUndefined();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });
    expect(made).toEqual({
      kind: "lastMade",
      waveId: WAVE,
      message:
        "Your last new wave is made, so nothing was signed. 6529.io doesn't show it yet. Wait a few minutes, then open it again.",
    });
    expect(apiGet).toHaveBeenCalledTimes(1);
  });

  it("says a landed wave 6529.io doesn't list yet can be opened in a few minutes", async () => {
    write.mockRejectedValue(new LastWaveMadeError(WAVE as never));
    apiGet.mockRejectedValue(new Error("Not found"));
    const made = await createWith();
    expect(made).toEqual({
      kind: "lastMade",
      waveId: WAVE,
      message:
        "Your last new wave is made, so nothing was signed. 6529.io doesn't show it yet. Wait a few minutes, then open it again.",
    });
    // One ask, no wait: the form answers at once.
    expect(apiGet).toHaveBeenCalledTimes(1);
  });
});
