import type { ApiWave } from "@/generated/models/ApiWave";
import { act, renderHook, waitFor } from "@testing-library/react";
import { ApiUpdateWaveHubRequest } from "@/generated/models/ApiUpdateWaveHubRequest";
import * as browserLocale from "@/hooks/useBrowserLocale";
import { useWaveSettingUpdater } from "@/components/waves/specs/useWaveSettingUpdater";
import { updateWaveHub } from "@/services/api/wave-hub-api";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { createMockAuthContext } from "@/__tests__/utils/testContexts";
import { createMockApiWave } from "@/__tests__/utils/mockFactories";
import { useContext, type ReactNode } from "react";

jest.mock("@/services/api/wave-hub-api", () => ({
  updateWaveHub: jest.fn().mockResolvedValue({}),
}));

const chainSettings = {
  onChain: false,
  canSign: false,
  manager: "none" as const,
  save: jest.fn(),
};
jest.mock("@/components/waves/specs/useWaveChainSettings", () => ({
  useWaveChainSettings: () => chainSettings,
}));

const auth = createMockAuthContext({
  requestAuth: jest.fn().mockResolvedValue({ success: true }),
});
const onWaveCreated = jest.fn();
const author = { id: "test-id", handle: "test-handle" } as ApiWave["author"];
const Wrapper = ({ children }: { children: ReactNode }) => {
  const queryContext = useContext(ReactQueryWrapperContext);
  return (
    <AuthContext.Provider value={auth}>
      <ReactQueryWrapperContext.Provider
        value={{ ...queryContext, onWaveCreated }}
      >
        {children}
      </ReactQueryWrapperContext.Provider>
    </AuthContext.Provider>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  chainSettings.onChain = false;
  chainSettings.canSign = false;
});

it("keeps the editor open and reports failed authentication in the selected language", async () => {
  const wave = createMockApiWave({
    author,
    wave: { admin_drop_deletion_enabled: false } as ApiWave["wave"],
  });
  const language = jest
    .spyOn(browserLocale, "useBrowserLocale")
    .mockReturnValue("de-DE");
  try {
    jest.mocked(auth.requestAuth).mockResolvedValueOnce({ success: false });
    const { result } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: Wrapper,
    });
    const close = jest.fn();
    act(() => result.current.saveAdminDropDeletion(close, true));
    await waitFor(() =>
      expect(auth.setToast).toHaveBeenCalledWith({
        type: "error",
        message:
          "Authentifizierung fehlgeschlagen. Verbinde deine Wallet erneut und versuche es noch einmal.",
      })
    );
    expect(updateWaveHub).not.toHaveBeenCalled();
    expect(chainSettings.save).not.toHaveBeenCalled();
    expect(onWaveCreated).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  } finally {
    language.mockRestore();
  }
});

it("sends only the changed chat setting, without competition fields", async () => {
  const wave = createMockApiWave({
    author,
    chat: {
      scope: { group: null },
      enabled: true,
      links_disabled: false,
    } as ApiWave["chat"],
  });
  const { result } = renderHook(() => useWaveSettingUpdater(wave), {
    wrapper: Wrapper,
  });
  const close = jest.fn();
  act(() =>
    result.current.saveChatUpdate(close, (chat) => ({
      ...chat,
      links_disabled: true,
    }))
  );
  await waitFor(() =>
    expect(updateWaveHub).toHaveBeenCalledWith(wave.id, {
      chat: { links_disabled: true },
    })
  );
  expect(close).toHaveBeenCalled();
  expect(onWaveCreated).toHaveBeenCalled();
});

it("clears slow mode explicitly while preserving omitted settings", async () => {
  const wave = createMockApiWave({
    author,
    chat: {
      scope: { group: null },
      enabled: true,
      slow_mode_cooldown_ms: 5000,
    } as ApiWave["chat"],
  });
  const { result } = renderHook(() => useWaveSettingUpdater(wave), {
    wrapper: Wrapper,
  });
  act(() =>
    result.current.saveChatUpdate(jest.fn(), (chat) => {
      const next = { ...chat };
      delete next.slow_mode_cooldown_ms;
      return next;
    })
  );
  await waitFor(() =>
    expect(updateWaveHub).toHaveBeenCalledWith(wave.id, {
      chat: { slow_mode_cooldown_ms: null },
    })
  );
});

it("closes an unchanged chat edit without authenticating or sending a patch", () => {
  const wave = createMockApiWave({
    author,
    chat: { scope: { group: null }, enabled: true } as ApiWave["chat"],
  });
  const { result } = renderHook(() => useWaveSettingUpdater(wave), {
    wrapper: Wrapper,
  });
  const close = jest.fn();
  act(() => result.current.saveChatUpdate(close, (chat) => chat));
  expect(updateWaveHub).not.toHaveBeenCalled();
  expect(auth.requestAuth).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalled();
});

it("turns admin post deletion on with a single wave patch", async () => {
  const wave = createMockApiWave({
    author,
    wave: { admin_drop_deletion_enabled: false } as ApiWave["wave"],
  });
  const { result } = renderHook(() => useWaveSettingUpdater(wave), {
    wrapper: Wrapper,
  });
  const close = jest.fn();
  act(() => result.current.saveAdminDropDeletion(close, true));
  // Top-level field of the generated wave settings patch request.
  const expectedPatch = {
    admin_drop_deletion_enabled: true,
  } satisfies ApiUpdateWaveHubRequest;
  expect(
    ApiUpdateWaveHubRequest.getAttributeTypeMap().map(({ name }) => name)
  ).toContain("admin_drop_deletion_enabled");
  await waitFor(() =>
    expect(updateWaveHub).toHaveBeenCalledWith(wave.id, expectedPatch)
  );
  expect(close).toHaveBeenCalled();
  expect(onWaveCreated).toHaveBeenCalled();
});

it("keeps the admin post deletion editor open when saving fails", async () => {
  jest.mocked(updateWaveHub).mockRejectedValueOnce(new Error("rejected"));
  const wave = createMockApiWave({
    author,
    wave: { admin_drop_deletion_enabled: false } as ApiWave["wave"],
  });
  const { result } = renderHook(() => useWaveSettingUpdater(wave), {
    wrapper: Wrapper,
  });
  const close = jest.fn();
  act(() => result.current.saveAdminDropDeletion(close, true));
  await waitFor(() =>
    expect(auth.setToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "error" })
    )
  );
  expect(close).not.toHaveBeenCalled();
  expect(onWaveCreated).not.toHaveBeenCalled();
});

it("closes an unchanged admin post deletion edit without sending a patch", () => {
  const wave = createMockApiWave({
    author,
    wave: { admin_drop_deletion_enabled: true } as ApiWave["wave"],
  });
  const { result } = renderHook(() => useWaveSettingUpdater(wave), {
    wrapper: Wrapper,
  });
  const close = jest.fn();
  act(() => result.current.saveAdminDropDeletion(close, true));
  expect(updateWaveHub).not.toHaveBeenCalled();
  expect(auth.requestAuth).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalled();
});

describe("in a wave that moved to the 6529 Network", () => {
  beforeEach(() => {
    chainSettings.onChain = true;
    chainSettings.canSign = true;
    chainSettings.save.mockResolvedValue({
      changed: true,
      txId: "0x01",
      metadataCid: "0x02",
    });
  });

  it("keeps the editors closed while acting as a proxy, even for a wallet that manages the wave", () => {
    const proxyAuth = createMockAuthContext({
      activeProfileProxy: { id: "proxy-1" } as never,
    });
    const ProxyWrapper = ({ children }: { children: ReactNode }) => (
      <AuthContext.Provider value={proxyAuth}>{children}</AuthContext.Provider>
    );
    const wave = createMockApiWave({ author });
    const { result } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: ProxyWrapper,
    });
    expect(result.current.canEdit).toBe(false);
    expect(result.current.canEditChatStatus).toBe(false);
  });

  it("opens the editors only for whoever the chain lets sign", () => {
    const wave = createMockApiWave({
      author: {
        id: "someone-else",
        handle: "someone-else",
      } as ApiWave["author"],
    });
    const { result, rerender } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: Wrapper,
    });
    expect(result.current.canEdit).toBe(true);
    // Chat on or off changes the post group, not sent there yet.
    expect(result.current.canEditChatStatus).toBe(false);
    chainSettings.canSign = false;
    rerender();
    expect(result.current.canEdit).toBe(false);
  });

  it("sends admin post deletion as a document edit, not a 6529.io patch", async () => {
    const wave = createMockApiWave({
      author,
      wave: { admin_drop_deletion_enabled: false } as ApiWave["wave"],
    });
    const { result } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: Wrapper,
    });
    const close = jest.fn();
    act(() => result.current.saveAdminDropDeletion(close, true));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(chainSettings.save).toHaveBeenCalledWith(
      expect.objectContaining({ adminDropDeletionEnabled: true })
    );
    expect(updateWaveHub).not.toHaveBeenCalled();
    expect(auth.requestAuth).not.toHaveBeenCalled();
    expect(onWaveCreated).toHaveBeenCalled();
    expect(auth.setToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "success" })
    );
  });

  it("sends chat links and slow mode as a document edit", async () => {
    const wave = createMockApiWave({
      author,
      chat: {
        scope: { group: null },
        enabled: true,
        links_disabled: false,
        slow_mode_cooldown_ms: 5000,
      } as ApiWave["chat"],
    });
    const { result } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: Wrapper,
    });
    act(() =>
      result.current.saveChatUpdate(jest.fn(), (chat) => ({
        ...chat,
        links_disabled: true,
        slow_mode_cooldown_ms: null,
      }))
    );
    await waitFor(() => expect(chainSettings.save).toHaveBeenCalled());
    expect(chainSettings.save).toHaveBeenCalledWith(
      expect.objectContaining({
        linksDisabled: true,
        slowModeCooldownMs: null,
      })
    );
  });

  it("refuses chat on or off without asking the wallet", async () => {
    const wave = createMockApiWave({
      author,
      chat: { scope: { group: null }, enabled: true } as ApiWave["chat"],
    });
    const { result } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: Wrapper,
    });
    const close = jest.fn();
    act(() =>
      result.current.saveChatUpdate(close, (chat) => ({
        ...chat,
        enabled: false,
      }))
    );
    await waitFor(() =>
      expect(auth.setToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: "error" })
      )
    );
    expect(chainSettings.save).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it("words this site's refusal through the settings messages", async () => {
    chainSettings.save.mockRejectedValueOnce(
      Object.assign(new Error("English for logs"), {
        name: "WaveSettingsRefusal",
        code: "mismatch",
        values: {},
      })
    );
    const wave = createMockApiWave({
      author,
      wave: { admin_drop_deletion_enabled: false } as ApiWave["wave"],
    });
    const { result } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: Wrapper,
    });
    act(() => result.current.saveAdminDropDeletion(jest.fn(), true));
    await waitFor(() =>
      expect(auth.setToast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "error",
          description: expect.stringMatching(/doesn't match 6529.io's/),
        })
      )
    );
    expect(auth.setToast).not.toHaveBeenCalledWith(
      expect.objectContaining({ description: "English for logs" })
    );
  });

  it("says a change that isn't in a block yet may still land", async () => {
    chainSettings.save.mockRejectedValueOnce(
      Object.assign(new Error("raw"), { name: "ChainEntryPendingError" })
    );
    const wave = createMockApiWave({
      author,
      wave: { admin_drop_deletion_enabled: false } as ApiWave["wave"],
    });
    const { result } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: Wrapper,
    });
    act(() => result.current.saveAdminDropDeletion(jest.fn(), true));
    await waitFor(() =>
      expect(auth.setToast).toHaveBeenCalledWith({
        type: "info",
        message: expect.stringMatching(/isn't in a block yet/),
      })
    );
  });

  it("says nothing when the wallet prompt is declined", async () => {
    chainSettings.save.mockRejectedValueOnce(
      Object.assign(new Error("User rejected the request."), { code: 4001 })
    );
    const wave = createMockApiWave({
      author,
      wave: { admin_drop_deletion_enabled: false } as ApiWave["wave"],
    });
    const { result } = renderHook(() => useWaveSettingUpdater(wave), {
      wrapper: Wrapper,
    });
    const close = jest.fn();
    act(() => result.current.saveAdminDropDeletion(close, true));
    await waitFor(() => expect(result.current.mutating).toBe(false));
    expect(auth.setToast).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });
});
