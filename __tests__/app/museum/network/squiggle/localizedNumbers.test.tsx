import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { SquiggleHub } from "@/app/museum/network/series/_squiggle/hub/SquiggleHub";
import { RoomShell } from "@/app/museum/network/series/_squiggle/RoomShell";
import { SquiggleExplorer } from "@/app/museum/network/series/_squiggle/SquiggleExplorer";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { loadLocaleMessages } from "@/i18n/messages";

const mockReplace = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => "/squiggles",
  useSearchParams: () =>
    new URLSearchParams("type=Fuzzy&colour=11&segments=12&names=Day+Zero"),
}));

jest.mock("@/app/museum/network/series/_squiggle/RoomBarList", () => ({
  RoomBarList: ({ children }: { readonly children: ReactNode }) => (
    <ol>{children}</ol>
  ),
}));

beforeAll(async () => {
  await loadLocaleMessages("bn-BD");
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("localizes filter labels and keeps the shareable values unchanged", () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(() => new Promise<Response>(jest.fn()));
  render(
    <RouteLanguageContext value="bn-BD">
      <SquiggleExplorer />
    </RouteLanguageContext>
  );

  const filters = within(screen.getByRole("complementary"));
  expect(
    filters.getByRole("checkbox", { name: "হিউ ২৩৪ থেকে ২৫৫, ০টি Squiggle" })
  ).toBeChecked();
  expect(filters.getByText("SquiggleDAO-র নাম (১)")).toBeVisible();
  expect(filters.getByRole("checkbox", { name: "Day Zero ০" })).toBeChecked();
  expect(screen.getByRole("button", { name: "ফিল্টার (৪)" })).toBeVisible();

  fireEvent.click(filters.getByRole("checkbox", { name: "Fuzzy ০" }));
  expect(mockReplace).toHaveBeenCalledWith(
    "/squiggles?colour=11&segments=12&names=Day+Zero",
    { scroll: false }
  );
  expect(filters.getByRole("checkbox", { name: "১২ ০" })).toBeChecked();
  expect(screen.getByRole("button", { name: "ফিল্টার (৩)" })).toBeVisible();
});

it.each([
  ["bn-BD", "১", "ঘর ১", "দশ হাজার Squiggle"],
  ["en-US", "1", "Room 1", "Ten thousand Squiggles"],
] as const)(
  "marks the room in %s on the bar, heading and floor plan",
  (locale, digit, room, title) => {
    const { rerender } = render(
      <RouteLanguageContext value={locale}>
        <RoomShell room="squiggles">{null}</RoomShell>
      </RouteLanguageContext>
    );
    const link = screen.getByRole("link", { name: `${room}: ${title}` });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(within(link).getByText(digit)).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    expect(screen.getByText(room)).toBeVisible();

    rerender(
      <RouteLanguageContext value={locale}>
        <SquiggleHub set={null} facts={null} />
      </RouteLanguageContext>
    );
    expect(screen.getByText(room)).toBeVisible();
  }
);
