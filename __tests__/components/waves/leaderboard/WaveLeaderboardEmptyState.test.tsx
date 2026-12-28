import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthContext } from "@/components/auth/Auth";
import { SubmissionStatus } from "@/hooks/useWave";
import { WaveLeaderboardEmptyState } from "@/components/waves/leaderboard/drops/WaveLeaderboardEmptyState";
import React from "react";

jest.mock("@/hooks/useWave", () => {
  const actual = jest.requireActual("@/hooks/useWave");
  return { ...actual, useWave: jest.fn() };
});
jest.mock("@/components/utils/button/PrimaryButton", () => ({
  __esModule: true,
  default: ({ onClicked, children, disabled }: any) => (
    <button onClick={onClicked} disabled={disabled}>
      {children}
    </button>
  ),
}));
const mockUseWaveSubmissionButtonLabelOverride = jest.fn(() => null);
jest.mock("@/hooks/waves/useWaveMetadata", () => ({
  useWaveSubmissionButtonLabelOverride: (...args: any[]) =>
    mockUseWaveSubmissionButtonLabelOverride(...args),
}));

describe("WaveLeaderboardEmptyState", () => {
  const wave = {} as any;
  const { useWave } = require("@/hooks/useWave");
  const renderWithAuth = (
    ui: React.ReactElement,
    authOverrides: Record<string, unknown> = {}
  ) =>
    render(
      <AuthContext.Provider
        value={
          {
            connectedProfile: { handle: "tester" },
            activeProfileProxy: null,
            ...authOverrides,
          } as any
        }
      >
        {ui}
      </AuthContext.Provider>
    );

  beforeEach(() => {
    mockUseWaveSubmissionButtonLabelOverride.mockReset();
    mockUseWaveSubmissionButtonLabelOverride.mockReturnValue(null);
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      participation: {
        isEligible: true,
        canSubmitNow: true,
        hasReachedLimit: false,
        status: SubmissionStatus.ACTIVE,
      },
    });
  });

  it("shows memes message when memes wave", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: true,
      isCurationWave: false,
      participation: {
        isEligible: true,
        canSubmitNow: true,
        hasReachedLimit: false,
        status: SubmissionStatus.ACTIVE,
      },
    });
    renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={jest.fn()} />
    );
    expect(screen.getByText("No artwork submissions yet")).toBeInTheDocument();
  });

  it("shows dedicated curation empty state with button", async () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
      participation: {
        isEligible: true,
        canSubmitNow: true,
        hasReachedLimit: false,
        status: SubmissionStatus.ACTIVE,
      },
    });
    const onCreateDrop = jest.fn();
    const user = userEvent.setup();
    renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={onCreateDrop} />
    );
    expect(screen.getByText("No curated drops yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Drop" }));
    expect(onCreateDrop).toHaveBeenCalled();
  });

  it("keeps the translated curation restriction and network link together", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
      participation: {
        isEligible: false,
        canSubmitNow: false,
        hasReachedLimit: false,
        status: SubmissionStatus.ACTIVE,
      },
    });
    const view = renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={jest.fn()} />
    );
    try {
      act(() => saveLanguagePreference("de-DE"));
      expect(
        screen.getByText(
          t("de-DE", "waveStreamControls.curationMinimumLevel", { level: "10" })
        )
      ).toBeVisible();
      expect(
        screen.getByRole("link", {
          name: t("de-DE", "waveStreamControls.networkLevelsLink"),
        })
      ).toHaveAttribute("href", "https://6529.io/network/levels");
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    } finally {
      view.unmount();
      saveLanguagePreference(null);
    }
  });

  it("shows Level 10 requirement message for curation waves when not eligible", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
      participation: {
        isEligible: false,
        canSubmitNow: false,
        hasReachedLimit: false,
        status: SubmissionStatus.ACTIVE,
      },
    });
    renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={jest.fn()} />
    );
    expect(
      screen.queryByRole("button", { name: "Drop" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Be the first to create a curated drop in this wave")
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.textContent ===
          "Curation wave submissions require at least Level 10."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Learn more about Network Levels" })
    ).toHaveAttribute("href", "https://6529.io/network/levels");
  });

  it("shows button in default state", async () => {
    const onCreateDrop = jest.fn();
    const user = userEvent.setup();
    renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={onCreateDrop} />
    );
    await user.click(screen.getByRole("button", { name: "Drop" }));
    expect(onCreateDrop).toHaveBeenCalled();
    expect(screen.getByText("No drops to show")).toBeInTheDocument();
  });

  it("updates the default heading, prompt and action together", () => {
    const view = renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={jest.fn()} />
    );
    try {
      act(() => saveLanguagePreference("de-DE"));
      expect(
        screen.getByRole("heading", {
          name: t("de-DE", "waves.leaderboard.empty"),
        })
      ).toBeVisible();
      expect(
        screen.getByText(t("de-DE", "waves.resultsPanel.empty.firstDropPrompt"))
      ).toBeVisible();
      expect(
        screen.getByRole("button", {
          name: t("de-DE", "waves.submissionButtonLabel.defaultDrop"),
        })
      ).toBeEnabled();
    } finally {
      view.unmount();
      saveLanguagePreference(null);
    }
  });

  it("uses custom button label metadata in the default state", async () => {
    mockUseWaveSubmissionButtonLabelOverride.mockReturnValue("Apply");
    const onCreateDrop = jest.fn();
    const user = userEvent.setup();
    renderWithAuth(
      <WaveLeaderboardEmptyState
        wave={{ id: "wave-1" } as any}
        onCreateDrop={onCreateDrop}
      />
    );

    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onCreateDrop).toHaveBeenCalled();
  });

  it("uses proposal copy for quorum waves", async () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isQuorumWave: true,
      participation: {
        isEligible: true,
        canSubmitNow: true,
        hasReachedLimit: false,
        status: SubmissionStatus.ACTIVE,
      },
    });
    const onCreateDrop = jest.fn();
    const user = userEvent.setup();
    renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={onCreateDrop} />
    );

    expect(screen.getByText("No proposals to show")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create Proposal" }));
    expect(onCreateDrop).toHaveBeenCalled();
  });

  it("prioritizes memes state when both wave flags are true", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: true,
      isCurationWave: true,
      participation: {
        isEligible: true,
        canSubmitNow: true,
        hasReachedLimit: false,
        status: SubmissionStatus.ACTIVE,
      },
    });
    renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={jest.fn()} />
    );
    expect(screen.getByText("No artwork submissions yet")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Drop" })
    ).not.toBeInTheDocument();
  });

  it("shows disabled indicator message when user cannot submit", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      participation: {
        isEligible: true,
        canSubmitNow: false,
        hasReachedLimit: true,
        status: SubmissionStatus.ACTIVE,
      },
    });
    renderWithAuth(
      <WaveLeaderboardEmptyState wave={wave} onCreateDrop={jest.fn()} />
    );
    expect(screen.getByRole("button", { name: "Drop" })).toBeDisabled();
    expect(
      screen.getByText("You have reached the maximum number of drops allowed")
    ).toBeInTheDocument();
  });
});
