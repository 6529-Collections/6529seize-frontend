import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useProfileWaveMutation } from "@/hooks/useProfileWaveMutation";
import {
  getProfileWave,
  setProfileWave,
} from "@/services/api/profile-wave-api";

const profile = { id: "alice", handle: "alice" } as ApiIdentity;
let mockProfile = profile;
const toast = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile: mockProfile,
    requestAuth: async () => ({ success: true }),
    setToast: toast,
  }),
}));
jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () => ({
  QueryKey: { WAVE_CURATIONS: "wave-curations" },
  ReactQueryWrapperContext: jest
    .requireActual("react")
    .createContext({ onProfileEdit: jest.fn() }),
}));
jest.mock("@/services/api/profile-wave-api", () => ({
  getProfileWave: jest.fn(),
  setProfileWave: jest.fn(),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

const waveId = `0x${"a".repeat(64)}`;
const expected = {
  profile_wave_id: "legacy-wave-abc123",
  profile_curation_id: "legacy-curation-def456",
};

function mount() {
  const client = new QueryClient();
  return renderHook(() => useProfileWaveMutation(profile), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
beforeEach(() => {
  jest.clearAllMocks();
  mockProfile = profile;
  jest.mocked(getProfileWave).mockResolvedValue(expected);
  jest.mocked(setProfileWave).mockResolvedValue(profile);
});
it("fails closed if the prior profile choice cannot be read", async () => {
  const { result } = mount();
  jest.mocked(getProfileWave).mockRejectedValueOnce(new Error("missing"));
  await act(async () => {
    await expect(
      result.current.updateProfileWave(waveId, "picks")
    ).resolves.toBeNull();
  });
  expect(setProfileWave).not.toHaveBeenCalled();
  expect(result.current.isPending).toBe(false);
});

it("declines overlapping prompts and releases the original when the picker closes", async () => {
  const { result, unmount } = mount();
  let first!: Promise<ApiIdentity | null>;
  act(() => {
    first = result.current.updateProfileWave(waveId, "one");
  });
  await waitFor(() => expect(result.current.replacementDialog).toBeTruthy());
  await expect(
    result.current.updateProfileWave(waveId, "two")
  ).resolves.toBeNull();
  unmount();
  await expect(first).resolves.toBeNull();
  expect(getProfileWave).toHaveBeenCalledTimes(1);
  expect(setProfileWave).not.toHaveBeenCalled();
});

it("confirms the candidate source before creating a Curation and uses that exact snapshot", async () => {
  const { result } = mount();
  let check!: ReturnType<typeof result.current.prepareProfileWave>;
  act(() => {
    check = result.current.prepareProfileWave(waveId);
  });
  await waitFor(() => expect(result.current.replacementDialog).toBeTruthy());
  await act(async () => {
    result.current.replacementDialog?.onConfirm();
    await check;
  });
  const snapshot = await check;
  expect(snapshot).toEqual(expected);
  if (!snapshot) throw new Error("Confirmation missing");
  await act(async () => {
    await result.current.updateProfileWave(waveId, "new-curation", {
      expected: snapshot,
    });
  });
  expect(getProfileWave).toHaveBeenCalledTimes(1);
  expect(setProfileWave).toHaveBeenCalledWith(
    expect.objectContaining({
      waveId,
      expected,
      profileCurationId: "new-curation",
    })
  );
});
it.each(["confirm", "cancel", "switch"])(
  "checks the prior choice and active profile on %s",
  async (mode) => {
    const { result, rerender } = mount();
    let pending!: Promise<ApiIdentity | null>;
    act(() => {
      pending = result.current.updateProfileWave(waveId, "picks");
    });
    await waitFor(() => expect(result.current.replacementDialog).toBeTruthy());
    expect(result.current.isPending).toBe(true);
    expect(result.current.replacementDialog?.message).toMatch(
      /ending in abc123.*ending in def456/
    );
    expect(setProfileWave).not.toHaveBeenCalled();
    if (mode === "switch") {
      mockProfile = { ...profile, id: "bob" };
      rerender();
    }
    await act(async () => {
      if (mode === "cancel") result.current.replacementDialog?.onClose();
      else result.current.replacementDialog?.onConfirm();
      await pending;
    });
    if (mode === "confirm") {
      expect(setProfileWave).toHaveBeenCalledWith(
        expect.objectContaining({
          identity: "alice",
          waveId,
          profileCurationId: "picks",
          expected,
        })
      );
    } else expect(setProfileWave).not.toHaveBeenCalled();
  }
);
it("does not confirm or change the legacy assignment payload before the move", async () => {
  const { result } = mount();
  await act(async () => {
    await result.current.updateProfileWave("old");
  });
  expect(getProfileWave).not.toHaveBeenCalled();
  expect(setProfileWave).toHaveBeenCalledWith(
    expect.objectContaining({
      identity: "alice",
      waveId: "old",
      expected: undefined,
    })
  );
});
