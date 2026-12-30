import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  ChainStageDetail,
  ChainVoteStageDetail,
} from "@/components/chain-waves/ChainStageDetail";
import { ChainEntryStageLine } from "@/components/waves/create-drop-content/ChainEntryStageLine";
import { setVoteStages } from "@/lib/chain-waves/heldWrites";

jest.mock("react-dom", () => ({
  ...jest.requireActual("react-dom"),
  createPortal: (children: React.ReactNode) => children,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

/** The detail a focused trigger shows, once the tooltip's delay passes. */
const focusDetail = async (text: string): Promise<HTMLElement> => {
  fireEvent.focus(screen.getByText(text));
  return screen.findByRole("tooltip", {}, { timeout: 2000 });
};

describe("a write's stage on hover and focus", () => {
  afterEach(() => {
    act(() => setVoteStages(new Map()));
  });

  it("says a done entry is in a block, not final yet, on keyboard focus", async () => {
    render(<ChainEntryStageLine stage="in_block" />);
    const line = screen.getByText("Done. Final in a few minutes.");
    expect(line).toHaveAttribute("tabindex", "0");
    expect(
      await focusDetail("Done. Final in a few minutes.")
    ).toHaveTextContent("In a block, not final yet");
  });

  it("gives a poll on its way its own line, in its own first words", () => {
    const { rerender } = render(
      <ChainEntryStageLine stage={null} pollStage="preparing" />
    );
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByText("Getting your poll ready.")).toBeInTheDocument();
    rerender(<ChainEntryStageLine stage="preparing" pollStage="sending" />);
    expect(screen.getAllByRole("status")).toHaveLength(2);
    expect(
      screen.getByText("Sending to the 6529 Network.")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Getting your poll ready.")
    ).not.toBeInTheDocument();
  });

  it("gives no detail to a line that isn't done", () => {
    render(<ChainEntryStageLine stage="waiting" />);
    expect(screen.getByText("Waiting for a block.")).not.toHaveAttribute(
      "tabindex"
    );
  });

  it("shows a detail on hover too", async () => {
    render(
      <ChainStageDetail detail="In a block, not final yet">
        Done
      </ChainStageDetail>
    );
    fireEvent.mouseEnter(screen.getByText("Done"));
    expect(
      await screen.findByRole("tooltip", {}, { timeout: 2000 })
    ).toHaveTextContent("In a block, not final yet");
  });

  it("says where the viewer's vote stands: in a block, then final", async () => {
    act(() =>
      setVoteStages(new Map([["drop-1", { stage: "in_block", amount: 5 }]]))
    );
    const { unmount } = render(
      <ChainVoteStageDetail dropId="drop-1" amount={5}>
        5 REP
      </ChainVoteStageDetail>
    );
    expect(await focusDetail("5 REP")).toHaveTextContent(
      "In a block, not final yet"
    );
    unmount();

    act(() =>
      setVoteStages(new Map([["drop-1", { stage: "final", amount: 5 }]]))
    );
    render(
      <ChainVoteStageDetail dropId="drop-1" amount={5}>
        5 REP
      </ChainVoteStageDetail>
    );
    expect(await focusDetail("5 REP")).toHaveTextContent("Final");
  });

  it("gives no detail when the vote shown isn't the one followed", () => {
    // A list the overlay doesn't keep (the wave chat's) still shows 3.
    act(() =>
      setVoteStages(new Map([["drop-1", { stage: "in_block", amount: 5 }]]))
    );
    render(
      <ChainVoteStageDetail dropId="drop-1" amount={3}>
        3 REP
      </ChainVoteStageDetail>
    );
    expect(screen.getByText("3 REP")).not.toHaveAttribute("tabindex");
  });

  it("gives no detail to a vote with no stage, such as a refusal", () => {
    // A refusal in a block not final has no stage (heldWrites' voteStagesOf).
    act(() =>
      setVoteStages(new Map([["drop-2", { stage: "in_block", amount: 5 }]]))
    );
    render(
      <ChainVoteStageDetail dropId="drop-1" amount={5}>
        5 REP
      </ChainVoteStageDetail>
    );
    expect(screen.getByText("5 REP")).not.toHaveAttribute("tabindex");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
