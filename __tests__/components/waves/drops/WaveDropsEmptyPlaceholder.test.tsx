import { render, screen } from "@testing-library/react";
import React from "react";
import WaveDropsEmptyPlaceholder from "@/components/waves/drops/WaveDropsEmptyPlaceholder";

describe("WaveDropsEmptyPlaceholder", () => {
  it("shows subtitle when drop id present", () => {
    render(<WaveDropsEmptyPlaceholder dropId="1" />);
    expect(
      screen.getByText("Share your thoughts and join the discussion")
    ).toBeInTheDocument();
  });

  it("hides subtitle when drop id not provided", () => {
    render(<WaveDropsEmptyPlaceholder dropId={null} />);
    expect(
      screen.queryByText("Share your thoughts and join the discussion")
    ).toBeNull();
  });

  it("invites the first message in an open chat", () => {
    render(<WaveDropsEmptyPlaceholder dropId={null} />);
    expect(screen.getByText("Start the conversation")).toBeInTheDocument();
    expect(screen.queryByText("No messages")).toBeNull();
  });

  it("says a closed chat has no messages, with nothing to start", () => {
    render(<WaveDropsEmptyPlaceholder dropId="1" closed />);
    expect(screen.getByText("No messages")).toBeInTheDocument();
    expect(screen.queryByText("Start the conversation")).toBeNull();
    expect(
      screen.queryByText("Share your thoughts and join the discussion")
    ).toBeNull();
  });
});
