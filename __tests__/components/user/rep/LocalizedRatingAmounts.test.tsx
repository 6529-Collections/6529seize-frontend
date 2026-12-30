import { render, screen } from "@testing-library/react";
import { buildRepAvatarItems } from "@/components/user/rep/buildRepAvatarItems";
import UserRateAdjustmentHelperValue from "@/components/user/utils/rate/UserRateAdjustmentHelperValue";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "de-DE",
}));

it("preserves names and signed amounts in contributor tooltips and adjustments", () => {
  const [item] = buildRepAvatarItems(
    [
      {
        profile: { handle: "bob", primary_address: "0x123", pfp: null },
        contribution: -1234.5,
      },
    ],
    1,
    { locale: "de-DE" }
  );
  render(
    <>
      {item?.tooltipContent}
      <UserRateAdjustmentHelperValue title="Change" value={1234.5} />
    </>
  );
  expect(screen.getByText("bob · -1.234,5")).toBeInTheDocument();
  expect(screen.getByText("+1.234,5")).toBeInTheDocument();
});
