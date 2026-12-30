import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useCreateWaveSubmission } from "@/components/waves/create-wave/hooks/useCreateWaveSubmission";
import { getAdminGroupId } from "@/components/waves/create-wave/services/waveGroupService";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import { commonApiPost } from "@/services/api/common-api";
import { fetchGroupById } from "@/services/api/groups-api";
import { validateWaveGroups } from "@/services/api/wave-group-validation-api";
import type { CreateWaveConfig } from "@/types/waves.types";

jest.mock("@/services/api/groups-api", () => ({ fetchGroupById: jest.fn() }));
const mockCreate = jest.fn();
const mockSubmitGroup = jest.fn();
const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockConfirmSubwaveAccess = jest.fn(async () => true);
let mockOnChain = true;
const mockSignsNetwork = jest.fn(() => false);
jest.mock("@/services/desktop/desktopBrowserWallet", () => ({
  desktopWalletSignsNetwork: () => mockSignsNetwork(),
}));
let mockInDesktop = false;
let mockTransactionsPage = true;

jest.mock("next/navigation", () => ({ useRouter: () => mockRouter }));
jest.mock("@/lib/identity-page/switches", () => ({
  ...jest.requireActual("@/lib/identity-page/switches"),
  isTransactionsPageOn: () => mockTransactionsPage,
}));
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({ isApp: false }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWaveCreationOnChain: () => mockOnChain,
}));
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => mockInDesktop,
}));
jest.mock("@/hooks/groups/useGroupMutations", () => ({
  useGroupMutations: () => ({ submit: mockSubmitGroup }),
}));
jest.mock("@/components/waves/hooks/useSubwaveAccessConfirmation", () => ({
  useSubwaveAccessConfirmation: () => ({
    confirmSubwaveAccess: mockConfirmSubwaveAccess,
    isOpen: false,
    onDecision: jest.fn(),
  }),
}));
jest.mock("@/components/waves/create-wave/hooks/useChainWaveCreate", () => ({
  useChainWaveCreate: () => ({ create: mockCreate, stage: null }),
}));
jest.mock("@/components/waves/create-wave/services/waveGroupService", () => ({
  WaveAdminGroupError: class extends Error {},
  getAdminGroupId: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
  getStructuredApiErrorStatus: jest.fn(),
}));
jest.mock("@/services/api/wave-group-validation-api", () => ({
  validateWaveGroups: jest.fn(),
}));

const WAVE: string = `0x${"5e".repeat(32)}`;
const drop = {
  title: null,
  parts: [{ content: "A place to talk about the cards", media: [] }],
  referenced_nfts: [],
  mentioned_users: [],
  metadata: [],
  signature: null,
};
const config = {
  overview: { name: "Card talk", type: "CHAT", image: null },
  groups: {
    canView: null,
    canDrop: null,
    canVote: null,
    canChat: null,
    admin: null,
  },
  chat: { enabled: true },
  drops: { adminCanDeleteDrops: false },
  dates: {},
  display: null,
} as unknown as CreateWaveConfig;

const setToast = jest.fn();
const requestAuth = jest.fn(async () => ({ success: true }));
const onSuccess = jest.fn();
const onLeave = jest.fn();
const site = {
  waitAndInvalidateDrops: jest.fn(),
  onWaveCreated: jest.fn(),
  onGroupCreate: jest.fn(),
};

function render(
  given: { readonly config?: CreateWaveConfig; readonly leaves?: boolean } = {}
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider
      value={
        {
          requestAuth,
          setToast,
          connectedProfile: { handle: "alice", primary_wallet: "0xabc" },
        } as never
      }
    >
      <ReactQueryWrapperContext.Provider value={site as never}>
        {children}
      </ReactQueryWrapperContext.Provider>
    </AuthContext.Provider>
  );
  return renderHook(
    () =>
      useCreateWaveSubmission({
        config: given.config ?? config,
        descriptionRef: {
          current: { getDropSnapshot: () => drop } as never,
        },
        onSuccess,
        parentWaveId: null,
        onLeave: given.leaves === true ? onLeave : undefined,
      }),
    { wrapper }
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOnChain = true;
  mockInDesktop = false;
  mockSignsNetwork.mockReturnValue(false);
  mockTransactionsPage = true;
});

describe("Create Wave once new waves are made on the 6529 Network", () => {
  it.each(["canView", "canChat", "admin"])(
    "refuses a restored site-only %s before sending any Network request",
    async (role) => {
      (fetchGroupById as jest.Mock).mockResolvedValueOnce({
        id: "members",
        visible: true,
        is_private: false,
        stays_on_site: true,
      });
      const { result } = render({
        config: { ...config, groups: { ...config.groups, [role]: "members" } },
      });
      await act(() => result.current.onComplete());
      expect(mockCreate).not.toHaveBeenCalled();
      expect(commonApiPost).not.toHaveBeenCalled();
      expect(setToast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining("existing Network group"),
        })
      );
      expect(result.current.submitting).toBe(false);
    }
  );
  it.each(["canView", "canChat", "admin"])(
    "does not submit a saved %s matching 134 identities from NFT ownership and one inclusion",
    async (role) => {
      const group = {
        id: WAVE,
        chain_id: WAVE,
        visible: true,
        stays_on_site: false,
        is_private: false,
        group: {
          owns_nfts: [
            { name: "MEMES", tokens: ["7"], match_mode: "ALL_TOKENS" },
          ],
          identity_group_identities_count: 1,
        },
      };
      (fetchGroupById as jest.Mock).mockResolvedValueOnce(group);
      const draft = { ...config, groups: { ...config.groups, [role]: WAVE } };
      const { result } = render({ config: draft });
      await act(() => result.current.onComplete());
      expect(setToast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining("can’t verify current holders"),
        })
      );
      expect(mockCreate).not.toHaveBeenCalled();
      expect(mockSubmitGroup).not.toHaveBeenCalled();
      expect(commonApiPost).not.toHaveBeenCalled();
      expect(draft.groups[role as keyof typeof draft.groups]).toBe(WAVE);
    }
  );
  it("checks matching view and chat groups once and preserves both IDs", async () => {
    (fetchGroupById as jest.Mock).mockResolvedValueOnce({
      id: WAVE,
      chain_id: WAVE,
      group: { owns_nfts: [] },
      visible: true,
      is_private: false,
      stays_on_site: false,
    });
    (validateWaveGroups as jest.Mock).mockResolvedValueOnce({ valid: true });
    mockCreate.mockResolvedValueOnce({
      kind: "made",
      waveId: WAVE,
      opened: true,
    });
    const draft = {
      ...config,
      groups: { ...config.groups, canView: WAVE, canChat: WAVE },
    };
    const { result } = render({ config: draft });
    await act(() => result.current.onComplete());
    expect(fetchGroupById).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ config: draft })
    );
  });

  it("does not navigate when the form closed during creation", async () => {
    const { result, unmount } = render();
    mockCreate.mockImplementationOnce(async () => {
      unmount();
      return { kind: "made", waveId: WAVE, opened: true };
    });
    await act(() => result.current.onComplete());
    expect(mockCreate).toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("makes the wave on the chain, never posts to 6529.io's create route or makes an admin group, then opens it", async () => {
    mockCreate.mockResolvedValue({ kind: "made", waveId: WAVE, opened: true });
    const { result } = render();

    await act(() => result.current.onComplete());

    expect(mockCreate).toHaveBeenCalledWith({
      config,
      drop,
      parentWaveId: null,
    });
    expect(commonApiPost).not.toHaveBeenCalled();
    expect(getAdminGroupId).not.toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalled();
    expect(site.onWaveCreated).toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith(
      getWaveRoute({ waveId: WAVE, isDirectMessage: false, isApp: false })
    );
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "success", title: "Your wave is ready" })
    );
    expect(result.current.submitting).toBe(false);
  });

  it("says the wave is made but not copied yet, and opens it only from the toast", async () => {
    mockCreate.mockResolvedValue({ kind: "made", waveId: WAVE, opened: false });
    const { result } = render();

    await act(() => result.current.onComplete());

    expect(onSuccess).toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    const toast = setToast.mock.calls.at(-1)?.[0];
    expect(toast).toMatchObject({
      type: "success",
      message:
        "Your wave is made. 6529.io doesn't show it yet. Open it again in a few minutes.",
      action: { label: "Open it" },
    });
    act(() => toast.action.onClick());
    expect(mockRouter.push).toHaveBeenCalledWith(
      getWaveRoute({ waveId: WAVE, isDirectMessage: false, isApp: false })
    );
  });

  it("leaves the form on its own page once the wave is made but not copied yet, so Create can't make a second", async () => {
    mockCreate.mockResolvedValue({ kind: "made", waveId: WAVE, opened: false });
    const { result } = render({ leaves: true });

    await act(() => result.current.onComplete());

    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(result.current.submitting).toBe(false);
  });

  it("doesn't leave twice once 6529.io lists the wave: it opens it", async () => {
    mockCreate.mockResolvedValue({ kind: "made", waveId: WAVE, opened: true });
    const { result } = render({ leaves: true });
    await act(() => result.current.onComplete());
    expect(onLeave).not.toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith(
      getWaveRoute({ waveId: WAVE, isDirectMessage: false, isApp: false })
    );
  });

  it("creates a wave in Desktop when the wallet supports this table", async () => {
    mockInDesktop = true;
    mockSignsNetwork.mockReturnValue(true);
    mockCreate.mockResolvedValue({ kind: "made", waveId: WAVE, opened: true });
    const { result } = render();
    expect(result.current.desktopUnsupported).toBe(false);
    await act(() => result.current.onComplete());
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(commonApiPost).not.toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalled();
  });

  it("stops before sign-in when Desktop cannot sign this request", async () => {
    mockInDesktop = true;
    const { result } = render({
      config: {
        ...config,
        groups: { ...config.groups, canView: "viewers" },
      } as CreateWaveConfig,
    });

    await act(() => result.current.onComplete());

    expect(result.current.desktopUnsupported).toBe(true);
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      title: "Couldn't create this wave.",
      description:
        "This version of 6529 Desktop can't sign a new wave. Update 6529 Desktop or open 6529.io in your browser.",
    });
    expect(requestAuth).not.toHaveBeenCalled();
    expect(validateWaveGroups).not.toHaveBeenCalled();
    expect(mockConfirmSubwaveAccess).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
    expect(result.current.submitting).toBe(false);
  });

  it.each([
    ["Failed", undefined],
    ["timeout", "Request timed out. Please try again."],
  ] as const)(
    "shows only useful details for %s",
    async (message, expectedDetails) => {
      requestAuth.mockRejectedValueOnce(new Error(message));
      const { result } = render();
      await act(() => result.current.onComplete());
      expect(setToast).toHaveBeenCalledWith({
        type: "error",
        title: "Couldn't create this wave.",
        description: "Please try again.",
        details: expectedDetails,
      });
      expect(mockCreate).not.toHaveBeenCalled();
    }
  );

  it("keeps 6529.io's own path in 6529 Desktop while new waves aren't made on the chain", async () => {
    mockInDesktop = true;
    mockOnChain = false;
    (getAdminGroupId as jest.Mock).mockResolvedValue(null);
    const { result } = render();
    await act(() => result.current.onComplete());
    expect(result.current.desktopUnsupported).toBe(false);
    expect(requestAuth).toHaveBeenCalled();
  });

  it("keeps the draft and says why when nothing was made", async () => {
    mockCreate.mockResolvedValue({
      kind: "failed",
      message: "A subwave can't have subwaves of its own.",
    });
    const { result } = render();

    await act(() => result.current.onComplete());

    expect(onSuccess).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      title: "Couldn't create this wave.",
      description: "A subwave can't have subwaves of its own.",
    });
    expect(result.current.submitting).toBe(false);
  });

  it("says nothing when the wallet declined", async () => {
    mockCreate.mockResolvedValue({ kind: "failed", message: null });
    const { result } = render();
    await act(() => result.current.onComplete());
    expect(setToast).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("links a pending wave to its transaction's page, and leaves the form open", async () => {
    const tx = `0x${"c3".repeat(32)}`;
    mockCreate.mockResolvedValue({
      kind: "pending",
      message:
        "Your new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you try again.",
      txId: tx,
    });
    const { result } = render({ leaves: true });
    await act(() => result.current.onComplete());

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
    const toast = setToast.mock.calls.at(-1)?.[0];
    expect(toast).toMatchObject({
      type: "warning",
      message:
        "Your new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you try again.",
      autoClose: false,
      action: { label: "See it" },
    });
    act(() => toast.action.onClick());
    expect(mockRouter.push).toHaveBeenCalledWith(`/transactions/${tx}`);
  });

  it("offers no link where the build has no Transactions page", async () => {
    mockTransactionsPage = false;
    mockCreate.mockResolvedValue({
      kind: "pending",
      message:
        "Your new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you try again.",
      txId: `0x${"c3".repeat(32)}`,
    });
    const { result } = render();
    await act(() => result.current.onComplete());
    expect(setToast).toHaveBeenCalledWith({
      type: "warning",
      message:
        "Your new wave was sent to the 6529 Network but isn't in a block yet. Wait a few minutes before you try again.",
    });
  });

  it("says the last wave is made as good news, with Open it, and keeps the form for another", async () => {
    mockCreate.mockResolvedValue({
      kind: "lastMade",
      waveId: WAVE,
      message:
        "Your last new wave is made, so nothing was signed. Open it, or press Create again to make another.",
    });
    const { result } = render({ leaves: true });
    await act(() => result.current.onComplete());

    const toast = setToast.mock.calls.at(-1)?.[0];
    expect(toast).toMatchObject({
      type: "success",
      message:
        "Your last new wave is made, so nothing was signed. Open it, or press Create again to make another.",
      autoClose: false,
      action: { label: "Open it" },
    });
    expect(toast.title).toBeUndefined();
    expect(JSON.stringify(setToast.mock.calls)).not.toContain(
      "Couldn't create this wave."
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
    expect(result.current.submitting).toBe(false);
    act(() => toast.action.onClick());
    expect(mockRouter.push).toHaveBeenCalledWith(
      getWaveRoute({ waveId: WAVE, isDirectMessage: false, isApp: false })
    );
  });

  it("keeps the draft and warns when the wave was sent but no block holds it yet", async () => {
    mockCreate.mockResolvedValue({
      kind: "pending",
      message:
        "Your new wave was sent to the 6529 Network but isn't in a block yet.",
      txId: null,
    });
    const { result } = render();
    await act(() => result.current.onComplete());
    expect(onSuccess).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith({
      type: "warning",
      message:
        "Your new wave was sent to the 6529 Network but isn't in a block yet.",
    });
  });

  it("makes no group inline: a new wave uses groups already on the 6529 Network", async () => {
    const { result } = render();
    await expect(
      result.current.onInlineGroupCreate({} as never)
    ).resolves.toBeNull();
    expect(mockSubmitGroup).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      message:
        "Choose an existing Network group that matches your access rules. You can’t create a new group here yet.",
    });
  });

  it("keeps 6529.io's create route while new waves aren't made on the chain", async () => {
    mockOnChain = false;
    (getAdminGroupId as jest.Mock).mockResolvedValue(null);
    const { result } = render();
    await act(() => result.current.onComplete());
    expect(mockCreate).not.toHaveBeenCalled();
    expect(getAdminGroupId).toHaveBeenCalled();
  });
});

describe("Copy wave link on the Your wave is ready toast", () => {
  const writeText = jest.fn(async () => undefined);
  const desktopWindow = window as unknown as {
    api?: unknown;
    nativeAuth?: unknown;
  };

  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
  });

  afterEach(() => {
    delete desktopWindow.api;
    delete desktopWindow.nativeAuth;
  });

  const copyFromToast = async () => {
    mockCreate.mockResolvedValue({ kind: "made", waveId: WAVE, opened: true });
    const { result } = render();
    await act(() => result.current.onComplete());
    const toast = setToast.mock.calls.at(-1)?.[0];
    expect(toast).toMatchObject({
      title: "Your wave is ready",
      action: { label: "Copy wave link" },
    });
    await act(async () => {
      toast.action.onClick();
      await Promise.resolve();
    });
  };

  it("copies a link on the page's origin in a browser", async () => {
    await copyFromToast();

    expect(writeText).toHaveBeenCalledWith(`http://localhost/waves/${WAVE}`);
    expect(setToast).toHaveBeenLastCalledWith({
      type: "success",
      message: "Link copied",
    });
  });

  it("copies a link on the public site in 6529 Desktop", async () => {
    mockInDesktop = true;
    mockSignsNetwork.mockReturnValue(true);
    desktopWindow.api = { openExternal: jest.fn() };
    desktopWindow.nativeAuth = { sessionLogin: jest.fn() };

    await copyFromToast();

    expect(window.location.origin).toBe("http://localhost");
    expect(writeText).toHaveBeenCalledWith(
      `https://test.6529.io/waves/${WAVE}`
    );
  });
});
