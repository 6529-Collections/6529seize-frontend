import { act, render, screen } from "@testing-library/react";
import { Suspense, type ReactNode } from "react";
import { ReadonlyURLSearchParams, useSearchParams } from "next/navigation";
import PhoneNavigationStack from "@/components/mobile-navigation/PhoneNavigationStack";

// Like next/dynamic: only an import with a loading state or with ssr off gets
// a Suspense boundary of its own. Here the others never finish loading.
jest.mock(
  "next/dynamic",
  () => (_load: unknown, options?: { ssr?: boolean; loading?: unknown }) => {
    if (options?.ssr === false || options?.loading) return () => null;
    const { use } = jest.requireActual<typeof import("react")>("react");
    const neverLoads = new Promise<never>(() => undefined);
    return function NeverLoaded() {
      use(neverLoads);
      return null;
    };
  }
);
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

it.each(["waves", "messages"] as const)(
  "shows the open page while the %s list is still loading",
  async (family) => {
    await act(async () => {
      render(
        <Suspense fallback={<p>App layout loading</p>}>
          <PhoneNavigationStack
            route={{ screen: "conversation", destination: family, family }}
          >
            <p>Conversation</p>
          </PhoneNavigationStack>
        </Suspense>
      );
    });

    expect(screen.getByText("Conversation")).toBeInTheDocument();
    expect(screen.queryByText("App layout loading")).not.toBeInTheDocument();
    expect(
      document.querySelector("[data-phone-navigation-stack]")
    ).toBeInTheDocument();
    expect(
      document.querySelector(`[data-phone-navigation-screen="${family}"]`)
    ).toBeInTheDocument();
  }
);
