import { act, fireEvent, render, screen } from "@testing-library/react";
import { createProfileCuration } from "@/components/user/waves/profileCurationNetwork";
import { useAuth } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import UserPageProfileCurationSetupDialog from "@/components/user/waves/UserPageProfileCurationSetupDialog";
import { getAdminGroupId } from "@/components/waves/create-wave/services/waveGroupService";
import { useProfileWaveMutation } from "@/hooks/useProfileWaveMutation";
import { commonApiPost } from "@/services/api/common-api";
import { useQueryClient } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import type MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";

jest.mock("@/components/user/waves/profileCurationNetwork", () => ({
  createProfileCuration: jest.fn(),
  loadCurationProgress: () => null,
  CurationSetupIssue: class CurationSetupIssue extends Error {},
}));
jest.mock("@/components/user/waves/useProfileCurationSession", () => ({
  useProfileCurationSession: () => () => ({ assertCurrent: jest.fn() }),
}));
jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/components/waves/create-wave/services/waveGroupService", () => ({
  getAdminGroupId: jest.fn(),
  WaveAdminGroupError: class WaveAdminGroupError extends Error {},
}));
jest.mock("@/hooks/useProfileWaveMutation", () => ({
  useProfileWaveMutation: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({ commonApiPost: jest.fn() }));
jest.mock("@tanstack/react-query", () => ({ useQueryClient: jest.fn() }));
jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: ({
    isOpen,
    title,
    children,
    dismissible = true,
    onClose,
  }: ComponentProps<typeof MobileWrapperDialog>) =>
    isOpen ? (
      <section aria-label={title}>
        <button disabled={!dismissible} onClick={onClose}>
          Close
        </button>
        {children}
      </section>
    ) : null,
}));

const useAuthMock = useAuth as jest.Mock;
const getAdminGroupIdMock = getAdminGroupId as jest.Mock;
const useProfileWaveMutationMock = useProfileWaveMutation as jest.Mock;
const commonApiPostMock = commonApiPost as jest.Mock;
const useQueryClientMock = useQueryClient as jest.Mock;

const profile = {
  id: "profile-1",
  handle: "alice",
  primary_wallet: "0x123",
} as any;
const wave = { id: "wave-1", name: "alice Curation" } as any;
const curation = { id: "curation-1", name: "Posts" } as any;

function renderSetup({
  onReady = jest.fn(),
  ...options
}: { onReady?: jest.Mock } & Partial<
  ComponentProps<typeof UserPageProfileCurationSetupDialog>
> = {}) {
  render(
    <ReactQueryWrapperContext.Provider
      value={{ onWaveCreated: jest.fn() } as any}
    >
      <UserPageProfileCurationSetupDialog
        {...options}
        profile={profile}
        isOpen={true}
        onClose={jest.fn()}
        onReady={onReady}
      />
    </ReactQueryWrapperContext.Provider>
  );

  return { onReady };
}

describe("UserPageProfileCurationSetupDialog", () => {
  const updateProfileWaveOrThrow = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useAuthMock.mockReturnValue({
      requestAuth: jest.fn().mockResolvedValue({ success: true }),
      setToast: jest.fn(),
    });
    getAdminGroupIdMock.mockResolvedValue("group-1");
    useProfileWaveMutationMock.mockReturnValue({ updateProfileWaveOrThrow });
    updateProfileWaveOrThrow.mockResolvedValue(profile);
    useQueryClientMock.mockReturnValue({
      setQueryData: jest.fn(),
      setQueriesData: jest.fn(),
    });
    commonApiPostMock
      .mockResolvedValueOnce(wave)
      .mockResolvedValueOnce(curation);
  });

  it("requires explicit replacement before signing and submits the confirmed pair only once", async () => {
    const selection = {
      profile_wave_id: "legacy",
      profile_curation_id: "prior",
    };
    (createProfileCuration as jest.Mock).mockImplementationOnce(
      async ({ finish }) => {
        await finish(wave, curation);
        return { wave, curation, curations: [curation] };
      }
    );
    const { onReady } = renderSetup({
      onChain: true,
      selection,
      waveName: "Old source",
      curationName: "Old picks",
    });
    const submit = screen.getByRole("button", { name: "Create Curation" });
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    expect(createProfileCuration).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Old source.*Old picks/i })
    );
    await act(async () => {
      fireEvent.click(submit);
      fireEvent.click(submit);
    });
    expect(createProfileCuration).toHaveBeenCalledTimes(1);
    expect(updateProfileWaveOrThrow).toHaveBeenCalledWith(
      wave.id,
      curation.id,
      expect.objectContaining({ expected: selection })
    );
    expect(commonApiPostMock).not.toHaveBeenCalled();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("refreshes the profile selection when setup recovers an already saved assignment", async () => {
    const setQueryData = jest.fn();
    useQueryClientMock.mockReturnValue({
      setQueryData,
      setQueriesData: jest.fn(),
    });
    (createProfileCuration as jest.Mock).mockResolvedValueOnce({
      wave,
      curation,
      curations: [curation],
    });
    const { onReady } = renderSetup({ onChain: true });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create Curation" }));
    });
    expect(setQueryData).toHaveBeenCalledWith(["profile-wave", "alice"], {
      profile_wave_id: wave.id,
      profile_curation_id: curation.id,
    });
    expect(updateProfileWaveOrThrow).not.toHaveBeenCalled();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it("creates the hidden dependencies and returns a ready Curation", async () => {
    const { onReady } = renderSetup();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create Curation" }));
    });

    expect(getAdminGroupIdMock).toHaveBeenCalledTimes(1);
    expect(commonApiPostMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ endpoint: "waves" })
    );
    expect(commonApiPostMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        endpoint: "waves/wave-1/curations",
        body: { name: "Posts", group_id: "group-1" },
      })
    );
    expect(updateProfileWaveOrThrow).toHaveBeenCalledWith(
      "wave-1",
      "curation-1",
      { suppressSuccessToast: true }
    );
    expect(onReady).toHaveBeenCalledWith({ wave, curation });
  });

  it("resumes from the failed step without recreating earlier resources", async () => {
    commonApiPostMock
      .mockReset()
      .mockResolvedValueOnce(wave)
      .mockRejectedValueOnce(new Error("Curation unavailable"))
      .mockResolvedValueOnce(curation);
    const { onReady } = renderSetup();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create Curation" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /without creating another post space/i
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Continue setup" }));
    });

    expect(getAdminGroupIdMock).toHaveBeenCalledTimes(1);
    expect(
      commonApiPostMock.mock.calls.filter(
        ([request]) => request.endpoint === "waves"
      )
    ).toHaveLength(1);
    expect(commonApiPostMock).toHaveBeenCalledTimes(3);
    expect(onReady).toHaveBeenCalledWith({ wave, curation });
  });

  it("disables dismissal during setup and restores it after a failure", async () => {
    let rejectGroup!: (reason: Error) => void;
    getAdminGroupIdMock.mockReturnValueOnce(
      new Promise<string>((_resolve, reject) => {
        rejectGroup = reject;
      })
    );
    renderSetup();
    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toBeEnabled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create Curation" }));
    });
    expect(close).toBeDisabled();
    await act(async () => rejectGroup(new Error("Permissions unavailable")));
    expect(screen.getByRole("alert")).toBeVisible();
    expect(close).toBeEnabled();
  });
});
