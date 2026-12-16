import { act, render, screen } from "@testing-library/react";
import RatingDisplaySource from "@/components/user/rep/RatingDisplaySource";
import { reportNetworkDisplay } from "@/services/api/network-display";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
it.each([
  "rep/ratings/by-rater",
  "cic/ratings/by-rater",
  "rep/categories/Art%20and%20Design/contributors",
  "rep/ratings/received",
])("scopes fallback, recovery and close to %s", (path) => {
  const endpoint = `profiles/alice/${path}`;
  const notify = (value: "finalized" | "completed", page = 1) =>
    act(() =>
      reportNetworkDisplay(
        `https://example.test/api/${endpoint}?given=false&page=${page}`,
        value
      )
    );
  const view = render(
    <>
      <RatingDisplaySource identity="alice" />
      <RatingDisplaySource identity={endpoint} />
    </>
  );
  notify("finalized");
  notify("completed", 2);
  expect(screen.getAllByRole("status")).toHaveLength(1);
  notify("finalized", 2);
  notify("completed");
  expect(screen.getAllByRole("status")).toHaveLength(1);
  notify("completed", 2);
  expect(screen.queryByRole("status")).toBeNull();
  notify("finalized");
  view.rerender(<RatingDisplaySource identity="alice" />);
  expect(screen.queryByRole("status")).toBeNull();
  view.rerender(<RatingDisplaySource identity={endpoint} />);
  expect(screen.queryByRole("status")).toBeNull();
});
