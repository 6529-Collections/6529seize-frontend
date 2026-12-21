import { fireEvent, render, screen } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { ReadonlyURLSearchParams, useSearchParams } from "next/navigation";
import PhoneNavigationStack from "@/components/mobile-navigation/PhoneNavigationStack";
import type { PhoneNavigationRoute } from "@/helpers/waves/phone-navigation-route";

jest.mock("next/dynamic", () => () => () => null);
jest.mock("next/navigation", () => ({
  ...jest.requireActual("next/navigation"),
  useSearchParams: jest.fn(),
}));
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ registerRef: jest.fn() }),
}));
jest.mock(
  "@/components/mobile-navigation/PhoneListLayoutProvider",
  () =>
    ({ children }: { children: ReactNode }) =>
      children
);
jest.mock("@/components/navigation/BottomNavigation", () => () => null);
jest.mock("@/components/header/HeaderPlaceholder", () => () => null);
jest.mock("@/components/providers/PullToRefresh", () => () => null);
jest.mock("@/hooks/useNativeKeyboard", () => ({
  useNativeKeyboard: () => ({ isVisible: false }),
}));
jest.mock("@/contexts/EditingDropContext", () => ({
  useEditingDrop: () => ({ editingDropId: null }),
}));
jest.mock("@/lib/motion/phone-navigation", () => ({
  createPhoneNavigationMotion: () => ({ commit: jest.fn() }),
}));
jest.mock("@/lib/motion/phone-navigation-registry", () => ({
  registerPhoneNavigationMotion: () => () => undefined,
}));

beforeEach(() => {
  jest.mocked(useSearchParams).mockReturnValue(new ReadonlyURLSearchParams(""));
});

function focusActiveList() {
  const skip = screen.getByRole("link", { name: "Skip to main content" });
  const main = screen.getByRole("main");
  expect(skip).toHaveAttribute("href", `#${main.id}`);
  fireEvent.click(skip);
  expect(main).toHaveFocus();
  return main.id;
}

function renderStack(family: PhoneNavigationRoute["family"]) {
  const view = (route: PhoneNavigationRoute) => (
    <StrictMode>
      <PhoneNavigationStack route={route}>
        <p>Conversation</p>
      </PhoneNavigationStack>
    </StrictMode>
  );
  const root: PhoneNavigationRoute = {
    screen: family,
    destination: null,
    family,
  };
  const { container, rerender } = render(view(root));
  return {
    container,
    navigate: (
      screen: PhoneNavigationRoute["screen"],
      destination: PhoneNavigationRoute["destination"]
    ) => rerender(view({ screen, destination, family })),
    backToRoot: () => rerender(view(root)),
  };
}

const focusActiveList = () => {
  const skip = screen.getByRole("link", { name: "Skip to main content" });
  const main = screen.getByRole("main");
  expect(skip).toHaveAttribute("href", `#${main.id}`);
  fireEvent.click(skip);
  expect(main).toHaveFocus();
  return main.id;
};

it.each([
  ["waves", "conversation"],
  ["messages", "conversation"],
  ["messages", "encrypted-devices"],
] as const)(
  "retains the same %s list through a StrictMode round trip to %s",
  (family, detail) => {
    const { container, navigate, backToRoot } = renderStack(family);
    const list = container.querySelector<HTMLElement>(
      `[data-phone-navigation-screen="${family}"]`
    );
    if (!list) throw new Error("Expected the root list");
    const rootId = focusActiveList();
    list.scrollTop = 850;

    expect(list).not.toHaveClass("tw-overflow-clip");

    navigate(detail, family);
    expect(list).toHaveAttribute("aria-hidden", "true");
    expect(list).toHaveAttribute("inert");
    expect(list.isConnected).toBe(true);
    // Only hidden screens are clipped; the open page is not.
    expect(list).toHaveClass("tw-overflow-clip");
    expect(
      container.querySelector(`[data-phone-navigation-screen="${detail}"]`)
    ).not.toHaveClass("tw-overflow-clip");

    backToRoot();
    expect(list).toHaveAttribute("aria-hidden", "false");
    expect(list).not.toHaveAttribute("inert");
    expect(list).not.toHaveClass("tw-overflow-clip");
    expect(list.scrollTop).toBe(850);
    expect(focusActiveList()).toBe(rootId);
    expect(
      container.querySelector(`[data-phone-navigation-screen="${family}"]`)
    ).toBe(list);
    expect(
      container.querySelectorAll("[data-phone-navigation-screen]")
    ).toHaveLength(1);
  }
);

it("retains both Waves and its profile feed while a conversation is open", () => {
  const { container, navigate, backToRoot } = renderStack("waves");
  const rootId = focusActiveList();
  const waves = container.querySelector(
    '[data-phone-navigation-screen="waves"]'
  );
  const rootId = focusActiveList();
  navigate("conversation", "waves");
  navigate("feed", "waves");
  const feed = container.querySelector('[data-phone-navigation-screen="feed"]');
  expect(feed).toHaveAttribute("aria-hidden", "false");
  expect(focusActiveList()).not.toBe(rootId);
  navigate("conversation", "feed");
  expect(feed).toHaveAttribute("inert");
  expect(feed?.isConnected).toBe(true);

  backToRoot();
  expect(focusActiveList()).toBe(rootId);
  expect(waves).toHaveAttribute("aria-hidden", "false");
  expect(
    container.querySelector('[data-phone-navigation-screen="waves"]')
  ).toBe(waves);
  expect(container.querySelector('[data-phone-navigation-screen="feed"]')).toBe(
    feed
  );
  expect(
    container.querySelectorAll("[data-phone-navigation-screen]")
  ).toHaveLength(2);
});
