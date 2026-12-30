import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import WaveItemFollow from "@/components/waves/list/WaveItemFollow";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMutation } from "@tanstack/react-query";
import {
  commonApiPost,
  commonApiDeleteWithBody,
} from "@/services/api/common-api";

jest.mock("@tanstack/react-query");
jest.mock("@/services/api/common-api");
const recordMembership = jest.fn();
jest.mock("@/hooks/waves/useWaveSidebarMembership", () => ({
  useRecordWaveSidebarMembership: () => recordMembership,
}));

const onWaveFollowChange = jest.fn();

const baseAuth = {
  connectedProfile: { handle: "h" },
  activeProfileProxy: null,
  requestAuth: jest.fn().mockResolvedValue({ success: true }),
  setToast: jest.fn(),
};

(useMutation as jest.Mock).mockImplementation((opts) => {
  return {
    mutateAsync: async () => {
      try {
        const r = await opts.mutationFn();
        opts.onSuccess?.(r);
      } catch (e) {
        opts.onError?.(e);
      } finally {
        opts.onSettled?.();
      }
    },
  };
});

async function expectPendingName(name: string) {
  const button = screen.getByRole("button", { name });
  fireEvent.click(button);
  expect(button).toHaveAccessibleName(name);
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("aria-busy", "true");
  await waitFor(() => expect(button).toBeEnabled());
}

describe("WaveItemFollow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("subscribes when not yet subscribed", async () => {
    render(
      <AuthContext.Provider value={baseAuth as any}>
        <ReactQueryWrapperContext.Provider
          value={{ onWaveFollowChange } as any}
        >
          <WaveItemFollow wave={{ id: "w", subscribed_actions: [] } as any} />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await expectPendingName("Follow");
    expect(commonApiPost).toHaveBeenCalled();
    expect(onWaveFollowChange).toHaveBeenCalledWith({
      waveId: "w",
      following: true,
    });
    expect(recordMembership).toHaveBeenCalledWith("w", true);
  });

  it("unsubscribes when already subscribed", async () => {
    render(
      <AuthContext.Provider value={baseAuth as any}>
        <ReactQueryWrapperContext.Provider
          value={{ onWaveFollowChange } as any}
        >
          <WaveItemFollow wave={{ id: "w", subscribed_actions: [1] } as any} />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );

    await expectPendingName("Following");
    expect(commonApiDeleteWithBody).toHaveBeenCalled();
    expect(onWaveFollowChange).toHaveBeenCalledWith({
      waveId: "w",
      following: false,
    });
    expect(recordMembership).toHaveBeenCalledWith("w", false);
  });
});
