import React from "react";
import {
  fetchDropByIdBatched,
  isDropFromCurrentBlockVersion,
} from "@/services/api/drop-api";
import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  QueryKey,
  ReactQueryWrapperContext,
} from "@/components/react-query-wrapper/ReactQueryWrapper";
import UserPageProfileWaveQuickPostDialog from "@/components/user/waves/UserPageProfileWaveQuickPostDialog";
import { useAuth } from "@/components/auth/Auth";
import { addDropToCuration } from "@/hooks/drops/useDropCurationMembershipMutation";
import { COMMUNITY_CURATIONS_DROPS_QUERY_KEY } from "@/hooks/useCommunityCurationsDrops";
import { useWave } from "@/hooks/useWave";
import { useQueryClient } from "@tanstack/react-query";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";

let dialogProps: React.ComponentProps<typeof MobileWrapperDialog> | undefined;
jest.mock("@/hooks/useIsMobileLayoutViewport", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: false, isIos: false }),
}));
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayoutViewportLock: jest.fn(),
}));

jest.mock("@/services/api/common-api", () => ({
  getStructuredApiErrorBody: (error: { response?: { body?: unknown } }) =>
    error?.response?.body,
}));

jest.mock("@/services/api/drop-api", () => ({
  fetchDropByIdBatched: jest.fn(),
  isDropFromCurrentBlockVersion: jest.fn(() => true),
}));

const owner = { id: "me" };
let mockAddress = "0x1111111111111111111111111111111111111111";
let mockStoredAddress = mockAddress;
let mockRole: string | null = null;
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: mockAddress }),
}));
jest.mock("@/services/auth/auth.utils", () => ({
  getWalletAddress: () => mockStoredAddress,
  getWalletRole: () => mockRole,
}));

let waveDropCreateProps: any;

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/hooks/drops/useDropCurationMembershipMutation", () => ({
  addDropToCuration: jest.fn(),
}));

jest.mock("@/hooks/useWave", () => ({
  useWave: jest.fn(),
}));

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: jest.fn(),
}));

jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: (props: React.ComponentProps<typeof MobileWrapperDialog>) => {
    dialogProps = props;
    return props.isOpen ? (
      <div data-testid="quick-post-dialog">{props.children}</div>
    ) : null;
  },
}));

jest.mock("@/components/waves/leaderboard/create/WaveDropCreate", () => ({
  WaveDropCreate: (props: any) => {
    waveDropCreateProps = props;
    return <div data-testid="quick-post-composer" />;
  },
}));

const useAuthMock = useAuth as jest.Mock;
const useQueryClientMock = useQueryClient as jest.Mock;
const addDropToCurationMock = addDropToCuration as jest.Mock;
const useWaveMock = useWave as jest.Mock;

const wave = { id: "wave-1" } as any;
const curation = { id: "curation-1", name: "Art" } as any;
const savedId = "50f55522-8702-4bda-b64a-0d4c05644129";
const savedReceipt = {
  status: 409,
  response: {
    body: { code: "DROP_SAVED_REFRESH", drop_id: savedId, wave_id: wave.id },
  },
};

const renderDialog = ({
  onClose = jest.fn(),
  invalidateDrops = jest.fn(),
}: {
  readonly onClose?: jest.Mock;
  readonly invalidateDrops?: jest.Mock;
} = {}) => {
  const content = () => (
    <ReactQueryWrapperContext.Provider value={{ invalidateDrops } as any}>
      <UserPageProfileWaveQuickPostDialog
        wave={wave}
        curation={curation}
        isOpen={true}
        onClose={onClose}
      />
    </ReactQueryWrapperContext.Provider>
  );

  const { rerender, unmount } = render(content());
  return {
    onClose,
    invalidateDrops,
    unmount,
    update: () => rerender(content()),
  };
};

describe("UserPageProfileWaveQuickPostDialog", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useIsMobileLayoutViewport).mockReturnValue(false);
    dialogProps = undefined;
    waveDropCreateProps = undefined;
    mockAddress = "0x1111111111111111111111111111111111111111";
    mockStoredAddress = mockAddress;
    mockRole = null;
    useAuthMock.mockReturnValue({
      connectedProfile: owner,
      setToast: jest.fn(),
    });
    useWaveMock.mockReturnValue({ isCurationWave: true });
    useQueryClientMock.mockReturnValue({
      invalidateQueries: jest.fn(() => Promise.resolve()),
    });
    addDropToCurationMock.mockResolvedValue(undefined);
  });

  it("opts only mobile into the split header and composer focus", () => {
    jest.mocked(useIsMobileLayoutViewport).mockReturnValue(true);
    renderDialog();
    expect(dialogProps?.title).toBe("Add post");
    expect(dialogProps?.subtitle).toBe("to Art");
    expect(dialogProps?.headerClassName).not.toContain("tw-border-b");
    expect(dialogProps?.focusTitleOnOpen).toBe(false);
    expect(waveDropCreateProps.autoFocus).toBe(true);
  });

  it("keeps the desktop title, divider, and focus behavior", () => {
    renderDialog();
    expect(dialogProps?.title).toBe("Add post to Art");
    expect(dialogProps?.subtitle).toBeUndefined();
    expect(dialogProps?.headerClassName).toContain("tw-border-b");
    expect(waveDropCreateProps.autoFocus).toBe(false);
  });

  it("adds each server-created drop to the selected profile curation", async () => {
    const setToast = jest.fn();
    const queryClient = { invalidateQueries: jest.fn(() => Promise.resolve()) };
    useAuthMock.mockReturnValue({ connectedProfile: owner, setToast });
    useQueryClientMock.mockReturnValue(queryClient);
    const { onClose, invalidateDrops } = renderDialog();

    expect(screen.getByTestId("quick-post-composer")).toBeInTheDocument();

    await act(async () => {
      await waveDropCreateProps.onServerDropCreated({ id: "drop-1" });
    });
    act(() => {
      waveDropCreateProps.onSuccess();
    });

    expect(addDropToCurationMock).toHaveBeenCalledWith({
      dropId: "drop-1",
      body: {
        curation_id: "curation-1",
      },
    });
    expect(waveDropCreateProps.forceStandardDropComposer).toBe(true);
    expect(waveDropCreateProps.fixedDropMode).toBe("CHAT");
    expect(waveDropCreateProps.identityPickerPlacement).toBe("inline");
    expect(invalidateDrops).toHaveBeenCalledTimes(1);
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.DROPS],
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.DROPS_LEADERBOARD],
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [COMMUNITY_CURATIONS_DROPS_QUERY_KEY],
    });
    expect(setToast).toHaveBeenCalledWith({
      type: "success",
      message: "Post added to Curation.",
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("never treats queue completion alone as Curation success", () => {
    const setToast = jest.fn();
    useAuthMock.mockReturnValue({ connectedProfile: owner, setToast });
    const { onClose } = renderDialog();

    act(() => {
      waveDropCreateProps.onSuccess();
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(setToast).not.toHaveBeenCalled();
  });

  it("keeps recovery visible when another post is added after a missing ID", async () => {
    const setToast = jest.fn();
    useAuthMock.mockReturnValue({ connectedProfile: owner, setToast });
    const { onClose } = renderDialog();
    await act(async () => {
      await waveDropCreateProps.onSavedDropWithoutReadback();
      await waveDropCreateProps.onServerDropCreated({ id: "known" });
      waveDropCreateProps.onSuccess();
    });

    expect(addDropToCurationMock).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith({
      type: "success",
      message: "Post added to Curation.",
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/Manage Curations/);
    expect(screen.queryByRole("button", { name: "Retry add" })).toBeNull();
  });

  it("confirms a successful membership retry after another send failed", async () => {
    const setToast = jest.fn();
    useAuthMock.mockReturnValue({ connectedProfile: owner, setToast });
    addDropToCurationMock.mockRejectedValueOnce(new Error("not yet"));
    const { onClose } = renderDialog();
    await act(async () => {
      await waveDropCreateProps.onServerDropCreated({ id: "first" });
      waveDropCreateProps.onDropAddedToQueue();
      waveDropCreateProps.onDropQueueFailed();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry add" }));
    });
    expect(setToast).toHaveBeenLastCalledWith({
      type: "success",
      message: "Post added to Curation.",
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(addDropToCurationMock).toHaveBeenCalledTimes(2);
  });

  it("does not close over a second send when the previous add is retried", async () => {
    addDropToCurationMock.mockRejectedValueOnce(new Error("not yet"));
    const { onClose } = renderDialog();
    await act(async () => {
      await waveDropCreateProps.onServerDropCreated({ id: "first" });
      waveDropCreateProps.onSuccess();
      waveDropCreateProps.onDropAddedToQueue();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry add" }));
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Post added to Curation."
    );
    await act(async () => {
      await waveDropCreateProps.onServerDropCreated({ id: "second" });
      waveDropCreateProps.onSuccess();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(
      addDropToCurationMock.mock.calls.map(([body]) => body.dropId)
    ).toEqual(["first", "first", "second"]);
  });

  it("keeps failed IDs and retries only outstanding membership changes", async () => {
    addDropToCurationMock
      .mockRejectedValueOnce(new Error("first"))
      .mockRejectedValueOnce(new Error("second"))
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("still pending"))
      .mockResolvedValueOnce(undefined);
    const { onClose } = renderDialog();
    await act(async () => {
      await waveDropCreateProps.onServerDropCreated({ id: "first" });
      await waveDropCreateProps.onServerDropCreated({ id: "second" });
      waveDropCreateProps.onSuccess();
      await waveDropCreateProps.onServerDropCreated({ id: "third" });
      waveDropCreateProps.onSuccess();
    });
    expect(onClose).not.toHaveBeenCalled();

    const retry = screen.getByRole("button", { name: "Retry add" });
    await act(async () => {
      fireEvent.click(retry);
    });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(retry);
    });

    expect(
      addDropToCurationMock.mock.calls.map(([body]) => body.dropId)
    ).toEqual(["first", "second", "third", "first", "second", "second"]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    { client_drop_id: savedId, wave_id: "wave-1" },
    { drop_id: savedId, wave_id: "another" },
    { drop_id: "../untrusted", wave_id: "wave-1" },
  ])(
    "never guesses a saved post from an incomplete or invalid receipt (%#)",
    async (body) => {
      useAuthMock.mockReturnValue({
        connectedProfile: { id: "me" },
        setToast: jest.fn(),
      });
      const { onClose } = renderDialog();
      await act(async () => {
        await waveDropCreateProps.onSavedDropWithoutReadback({
          response: { body },
        });
        waveDropCreateProps.onSuccess();
      });
      expect(onClose).not.toHaveBeenCalled();
      expect(fetchDropByIdBatched).not.toHaveBeenCalled();
      expect(addDropToCurationMock).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toHaveTextContent(/Manage Curations/);
    }
  );

  it("adds the exact verified saved post without waiting for a manual retry", async () => {
    useAuthMock.mockReturnValue({
      connectedProfile: { id: "me" },
      setToast: jest.fn(),
    });
    (fetchDropByIdBatched as jest.Mock).mockResolvedValueOnce({
      id: savedId,
      wave,
      author: { id: "me" },
    });
    const { onClose } = renderDialog();
    await act(async () => {
      await waveDropCreateProps.onSavedDropWithoutReadback(savedReceipt);
      waveDropCreateProps.onSuccess();
    });
    expect(addDropToCurationMock).toHaveBeenCalledWith({
      dropId: savedId,
      body: { curation_id: "curation-1" },
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stops when the dialog unmounts while the receipt is being read", async () => {
    useAuthMock.mockReturnValue({
      connectedProfile: { id: "me" },
      setToast: jest.fn(),
    });
    (fetchDropByIdBatched as jest.Mock).mockResolvedValueOnce({
      id: savedId,
      wave,
      author: { id: "me" },
    });
    const { onClose, unmount } = renderDialog();
    const pending =
      waveDropCreateProps.onSavedDropWithoutReadback(savedReceipt);
    unmount();
    await pending;
    expect(addDropToCurationMock).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(["wallet", "role", "display", "profile"])(
    "stops a delayed receipt when the %s changes",
    async (change) => {
      const setToast = jest.fn();
      useAuthMock.mockReturnValue({ connectedProfile: owner, setToast });
      const { update, onClose } = renderDialog();
      (fetchDropByIdBatched as jest.Mock).mockResolvedValueOnce({
        id: savedId,
        wave,
        author: owner,
      });
      const pending =
        waveDropCreateProps.onSavedDropWithoutReadback(savedReceipt);
      const next = "0x2222222222222222222222222222222222222222";
      if (change === "wallet") mockStoredAddress = next;
      if (change === "role") mockRole = "proxy";
      if (change === "display") mockAddress = next;
      if (change === "profile") {
        useAuthMock.mockReturnValue({
          connectedProfile: { id: "other" },
          setToast,
        });
      }
      if (change === "display" || change === "profile") {
        update();
      }
      await pending;
      expect(fetchDropByIdBatched).toHaveBeenCalledWith(savedId);
      expect(addDropToCurationMock).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(setToast).toHaveBeenCalledTimes(1);
      expect(setToast).toHaveBeenCalledWith({
        type: "error",
        message:
          "Your account changed. Switch back and check the Wave and Curation before posting again.",
      });
    }
  );

  it("does not revive an expired session after changing back", async () => {
    const { onClose } = renderDialog();
    mockStoredAddress = "0x2222222222222222222222222222222222222222";
    await waveDropCreateProps.onSavedDropWithoutReadback(savedReceipt);
    mockStoredAddress = mockAddress;
    await waveDropCreateProps.onServerDropCreated({ id: savedId });
    waveDropCreateProps.onSuccess();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fetchDropByIdBatched).not.toHaveBeenCalled();
    expect(addDropToCurationMock).not.toHaveBeenCalled();
  });

  it("keeps old sends out of a reopened dialog and explains manual recovery", async () => {
    const setToast = jest.fn();
    useAuthMock.mockReturnValue({ connectedProfile: owner, setToast });
    const first = renderDialog();
    const old = waveDropCreateProps;
    (fetchDropByIdBatched as jest.Mock).mockResolvedValueOnce({
      id: savedId,
      wave,
      author: owner,
    });
    const pending = old.onSavedDropWithoutReadback(savedReceipt);
    old.onCancel();
    await old.onServerDropCreated({ id: "before-unmount" });
    first.unmount();
    const second = renderDialog();
    await pending;
    await old.onServerDropCreated({ id: "another" });
    old.onSuccess();
    expect(second.onClose).not.toHaveBeenCalled();
    expect(first.onClose).toHaveBeenCalledTimes(1);
    expect(addDropToCurationMock).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      message: expect.stringContaining("Manage Curations"),
    });
  });

  it("reads a saved post again on retry before adding it to Curation", async () => {
    const id = savedId;
    useAuthMock.mockReturnValue({
      connectedProfile: { id: "me" },
      setToast: jest.fn(),
    });
    const read = fetchDropByIdBatched as jest.Mock;
    read
      .mockRejectedValueOnce(new Error("not visible yet"))
      .mockResolvedValueOnce({ id, wave, author: { id: "another" } })
      .mockResolvedValueOnce({ id, wave, author: { id: "me" } })
      .mockResolvedValueOnce({ id, wave, author: { id: "me" } });
    jest.mocked(isDropFromCurrentBlockVersion).mockReturnValueOnce(false);
    const { onClose } = renderDialog();
    await act(async () => {
      await waveDropCreateProps.onSavedDropWithoutReadback(savedReceipt);
      waveDropCreateProps.onSuccess();
    });
    const retry = screen.getByRole("button", { name: "Retry add" });
    await act(async () => {
      fireEvent.click(retry);
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(addDropToCurationMock).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(retry);
    });
    expect(addDropToCurationMock).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(retry);
    });
    expect(read.mock.calls.map(([key]) => key)).toEqual([id, id, id, id]);
    expect(addDropToCurationMock).toHaveBeenCalledTimes(1);
    expect(addDropToCurationMock).toHaveBeenCalledWith(
      expect.objectContaining({ dropId: id })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close when fixed drop mode exits", () => {
    const { onClose } = renderDialog();

    act(() => {
      waveDropCreateProps.onExitFixedDropMode();
    });

    expect(onClose).not.toHaveBeenCalled();
  });

  it("forces the standard composer for curation waves", () => {
    renderDialog();

    expect(useWaveMock).toHaveBeenCalledWith(wave);
    expect(waveDropCreateProps.forceStandardDropComposer).toBe(true);
  });

  it("does not force the standard composer for non-curation waves", () => {
    useWaveMock.mockReturnValue({ isCurationWave: false });

    renderDialog();

    expect(waveDropCreateProps.forceStandardDropComposer).toBe(false);
  });

  it("shows the partial-success error and does not close when curation add fails", async () => {
    const setToast = jest.fn();
    useAuthMock.mockReturnValue({ connectedProfile: owner, setToast });
    addDropToCurationMock.mockRejectedValueOnce(new Error("No permission"));
    const { onClose } = renderDialog();

    await act(async () => {
      await waveDropCreateProps.onServerDropCreated({ id: "drop-1" });
    });
    act(() => {
      waveDropCreateProps.onSuccess();
    });

    expect(addDropToCurationMock).toHaveBeenCalledTimes(1);
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      message: "Post created, but it could not be added to this Curation.",
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText(/without posting again/i)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Manage Curations");
    expect(screen.getByRole("button", { name: "Retry add" })).toBeEnabled();
  });

  it("retries only the Curation membership after a partial success", async () => {
    const setToast = jest.fn();
    useAuthMock.mockReturnValue({ connectedProfile: owner, setToast });
    addDropToCurationMock
      .mockRejectedValueOnce(new Error("Temporary failure"))
      .mockResolvedValueOnce(undefined);
    const { onClose, invalidateDrops } = renderDialog();

    await act(async () => {
      await waveDropCreateProps.onServerDropCreated({ id: "drop-1" });
    });
    act(() => {
      waveDropCreateProps.onSuccess();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry add" }));
    });

    expect(addDropToCurationMock).toHaveBeenNthCalledWith(2, {
      dropId: "drop-1",
      body: { curation_id: "curation-1" },
    });
    expect(invalidateDrops).toHaveBeenCalledTimes(1);
    expect(setToast).toHaveBeenLastCalledWith({
      type: "success",
      message: "Post added to Curation.",
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
