import { fireEvent, render, screen } from "@testing-library/react";
import CommonProfileSearchItem from "@/components/utils/input/profile-search/CommonProfileSearchItem";

let mockLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));

beforeEach(() => {
  mockLocale = "en-US";
});

const profile = {
  handle: "alice",
  wallet: "0x1",
  display: "Alice",
  pfp: "img.png",
} as any;

it("renders an interactive option and calls on select", () => {
  const onSelect = jest.fn();

  render(
    <ul role="listbox">
      <CommonProfileSearchItem
        profile={profile}
        isSelected={true}
        onProfileSelect={onSelect}
        id="profile-search-item-0x1"
      />
    </ul>
  );

  expect(screen.getByAltText(/Alice avatar/i)).toBeInTheDocument();

  const option = screen.getByRole("option");
  expect(option).toHaveAttribute("id", "profile-search-item-0x1");
  expect(option).toHaveAttribute("aria-selected", "true");
  expect(option.querySelector('[data-icon="check"]')).not.toBeNull();

  fireEvent.click(screen.getByRole("button"));

  expect(onSelect).toHaveBeenCalledWith(profile);
});

it("uses the language's word order for the avatar without changing the name", () => {
  mockLocale = "ja-JP";
  render(
    <ul role="listbox">
      <CommonProfileSearchItem
        profile={profile}
        onProfileSelect={jest.fn()}
        id="profile-search-item-0x1"
      />
    </ul>
  );
  expect(screen.getByAltText("Aliceのアバター")).toBeInTheDocument();
  expect(screen.getByText("Alice")).toBeVisible();
});
