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
  const [profile, dialog] = screen.getAllByRole("status");
  expect(profile).toBeEmptyDOMElement();
  expect(dialog).toBeEmptyDOMElement();
  notify("finalized");
  notify("completed", 2);
  expect(profile).toBeEmptyDOMElement();
  expect(dialog).toHaveTextContent(/last final block/i);
  notify("finalized", 2);
  notify("completed");
  expect(profile).toBeEmptyDOMElement();
  expect(dialog).toHaveTextContent(/last final block/i);
  notify("completed", 2);
  expect(dialog).toBeEmptyDOMElement();
  expect(dialog).toBeInTheDocument();
  notify("finalized");
  expect(dialog).toHaveTextContent(/last final block/i);
  view.rerender(<RatingDisplaySource identity="alice" />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  view.rerender(<RatingDisplaySource identity={endpoint} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});
