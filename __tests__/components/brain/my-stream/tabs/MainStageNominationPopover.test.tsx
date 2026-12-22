import { render, screen } from "@testing-library/react";
import { MainStageNominationPopoverContent } from "@/components/brain/my-stream/tabs/MainStageNominationPopover";
import { useMemesNomineeProgress } from "@/components/brain/my-stream/tabs/useMemesNomineeProgress";

jest.mock("@/components/brain/my-stream/tabs/useMemesNomineeProgress", () => ({
  useMemesNomineeProgress: jest.fn(),
}));

const noProfile = {
  hasProfile: false,
  isLoading: false,
  isError: false,
  progress: null,
} as const;

it.each([
  {
    state: noProfile,
    status: "Connect a profile to see your progress toward eligibility.",
  },
  {
    state: { ...noProfile, isError: true },
    status: "Could not load MemesNominee REP right now.",
  },
  {
    state: {
      ...noProfile,
      hasProfile: true,
      progress: { currentRep: 49_999, remainingRep: 1, percent: 99.998 },
    },
    status: "1 REP to go",
  },
])("uses readable text for nomination status $status", ({ state, status }) => {
  jest.mocked(useMemesNomineeProgress).mockReturnValue(state);
  render(<MainStageNominationPopoverContent />);
  const message = screen.getByText(status);
  expect(message).toHaveClass("tw-text-iron-400");
  expect(message).not.toHaveClass("tw-text-iron-500");
  expect(screen.getByRole("link", { name: "Get nominated" })).toBeVisible();
});
