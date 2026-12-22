import { fireEvent, render, screen } from "@testing-library/react";
import { ReactionTooltipContent } from "@/components/waves/drops/WaveDropReactionTooltipContent";
import { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { t } from "@/i18n/messages";

const props = {
  locale: "de-DE",
  total: 1,
  formattedTotal: "1",
  moreCount: 0,
  isDetailsLoading: false,
} as const;

it("distinguishes loading from a localized count when profiles are unavailable", () => {
  const empty = { ...props, displayProfiles: [], onMoreClick: jest.fn() };
  const { rerender } = render(
    <ReactionTooltipContent {...empty} isDetailsLoading />
  );
  const loading = t(
    "de-DE",
    "waves.dropControls.dropReactions.loadingReactionsStatus"
  );
  expect(screen.getByText(loading)).toHaveAttribute("lang", "de-DE");
  rerender(<ReactionTooltipContent {...empty} />);
  expect(screen.queryByText(loading)).not.toBeInTheDocument();
  expect(screen.getByText("1 Reaktion")).toHaveAttribute("lang", "de-DE");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("keeps the English chip count fallback after a failed profile lookup", () => {
  render(
    <ReactionTooltipContent
      {...props}
      locale="en-US"
      displayProfiles={[]}
      total={4}
      formattedTotal="4"
      onMoreClick={jest.fn()}
    />
  );
  expect(screen.getByText("Reactions · 4")).toHaveAttribute("lang", "en-US");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("keeps profile links, missing handles and the grouped remaining count distinct", () => {
  const onMoreClick = jest.fn();
  const profiles = [
    Object.assign(new ApiProfileMin(), { id: "1", handle: "alice" }),
    Object.assign(new ApiProfileMin(), { id: "profile-2", handle: null }),
    Object.assign(new ApiProfileMin(), { id: "3", handle: "bob" }),
  ];
  render(
    <ReactionTooltipContent
      {...props}
      displayProfiles={profiles}
      moreCount={12_345}
      total={12_348}
      formattedTotal="12.348"
      onMoreClick={onMoreClick}
    />
  );
  expect(screen.getByRole("link", { name: "alice" })).toHaveAttribute(
    "href",
    "/alice"
  );
  expect(screen.getByText("profile-2")).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "profile-2" })
  ).not.toBeInTheDocument();
  const name = t("de-DE", "waveDropControls.reactions.more.other", {
    count: "12.345",
  });
  const more = screen.getByRole("button", { name });
  expect(more).toHaveAttribute("aria-haspopup", "dialog");
  expect(more).toHaveAttribute("lang", "de-DE");
  fireEvent.click(more);
  expect(onMoreClick).toHaveBeenCalledTimes(1);
});
