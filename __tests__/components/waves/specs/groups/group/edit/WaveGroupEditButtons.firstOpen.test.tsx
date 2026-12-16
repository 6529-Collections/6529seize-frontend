import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import WaveGroupEditButtons from "@/components/waves/specs/groups/group/edit/WaveGroupEditButtons";
import { WaveGroupType } from "@/components/waves/specs/groups/group/WaveGroup.types";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";

// Its own file so the editor chunk is still unloaded when the test starts.
let mockEditorLoads = 0;

jest.mock(
  "@/components/waves/specs/groups/group/edit/WaveGroupChangeDialog",
  () => {
    mockEditorLoads += 1;
    return {
      __esModule: true,
      default: ({
        accessLabel,
        onClose,
      }: {
        readonly accessLabel: string;
        readonly onClose: () => void;
      }) => (
        <div role="dialog" aria-label={accessLabel}>
          <button type="button" onClick={onClose}>
            close editor
          </button>
        </div>
      ),
    };
  }
);

jest.mock(
  "@/components/waves/specs/groups/group/edit/buttons/hooks/useWaveGroupEditButtonsController",
  () => ({
    useWaveGroupEditButtonsController: () => ({
      mutating: false,
      updateWave: jest.fn(),
      subwaveAccessConfirmation: { isOpen: false, onDecision: jest.fn() },
    }),
  })
);

jest.mock("@/hooks/groups/useGroupMutations", () => ({
  useGroupMutations: () => ({ submit: jest.fn() }),
}));

jest.mock("@/components/waves/specs/useWaveChainSettings", () => ({
  useWaveChainSettings: () => ({ onChain: false }),
}));

jest.mock(
  "@/components/waves/specs/groups/group/edit/buttons/utils/waveGroupCloneRecovery",
  () => ({
    getCloneReferenceState: jest.fn(),
    hideUnattachedClone: jest.fn(),
  })
);

const wave: any = {
  id: "w1",
  name: "Wave 1",
  visibility: { scope: { group: null } },
  participation: { scope: { group: null } },
  voting: { scope: { group: null } },
  chat: { scope: { group: null } },
  wave: { admin_group: { group: null }, type: "RANK" },
};

const auth = {
  setToast: jest.fn(),
  requestAuth: jest.fn().mockResolvedValue({ success: true }),
  connectedProfile: {
    id: "profile-1",
    handle: "alice",
    normalised_handle: "alice",
    primary_wallet: "0xME",
    display: "Alice",
    tdh: 1,
    level: 1,
    cic: 1,
    pfp: null,
  },
} as any;

const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
  <AuthContext.Provider value={auth}>
    <ReactQueryWrapperContext.Provider
      value={{ onWaveCreated: jest.fn(), onGroupCreate: jest.fn() } as any}
    >
      {children}
    </ReactQueryWrapperContext.Provider>
  </AuthContext.Provider>
);

describe("WaveGroupEditButtons on first open", () => {
  it("loads the access editor on the first click and opens it once loaded", async () => {
    render(<WaveGroupEditButtons wave={wave} type={WaveGroupType.VIEW} />, {
      wrapper,
    });
    const editButton = screen.getByRole("button", {
      name: "Edit Visibility access",
    });
    expect(mockEditorLoads).toBe(0);

    fireEvent.click(editButton);
    expect(editButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByRole("dialog")).toBeNull();

    expect(
      await screen.findByRole("dialog", { name: "Visibility" })
    ).toBeInTheDocument();
    expect(mockEditorLoads).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "close editor" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    // Loaded once, the editor opens in the same commit as the click.
    fireEvent.click(editButton);
    expect(
      screen.getByRole("dialog", { name: "Visibility" })
    ).toBeInTheDocument();
    expect(mockEditorLoads).toBe(1);
  });
});
