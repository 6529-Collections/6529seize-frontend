import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NegativeVotingToggle from "@/components/waves/create-wave/voting/NegativeVotingToggle";
import TimeWeightedToggle from "@/components/waves/create-wave/voting/components/TimeWeightedToggle";

it("mirrors both voting toggles in RTL and handles Space", async () => {
  const user = userEvent.setup();
  const onNegative = jest.fn();
  const onWeighted = jest.fn();
  const toggles = (enabled: boolean) => (
    <div dir="rtl">
      <NegativeVotingToggle
        allowNegativeVotes={enabled}
        isDisabled={false}
        onChange={onNegative}
      />
      <TimeWeightedToggle enabled={enabled} onToggle={onWeighted} />
    </div>
  );
  const { rerender } = render(toggles(true));
  const negative = screen.getByRole("checkbox", {
    name: "Allow Negative Votes",
  });
  const weighted = screen.getByRole("checkbox", {
    name: "Time-Weighted Voting",
  });
  const thumb = (input: HTMLElement) =>
    input.nextElementSibling?.querySelector(".tw-transform");
  for (const input of [negative, weighted]) {
    expect(input).toBeChecked();
    expect(thumb(input)).toHaveClass(
      "tw-translate-x-[18px]",
      "rtl:-tw-translate-x-[18px]",
      "motion-reduce:tw-transition-none"
    );
    input.focus();
    await user.keyboard(" ");
  }
  expect(onNegative).toHaveBeenCalledWith(false);
  expect(onWeighted).toHaveBeenCalledTimes(1);
  rerender(toggles(false));
  for (const input of [negative, weighted]) {
    expect(input).not.toBeChecked();
    expect(thumb(input)).toHaveClass("tw-translate-x-0");
  }
});
