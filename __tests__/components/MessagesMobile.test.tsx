import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { useParams } from "next/navigation";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import MessagesMobile from "@/components/messages/MessagesMobile";
import { PhoneChatLoadingContext } from "@/components/messages/MessagesSkeleton";

jest.mock("next/navigation", () => ({ useParams: jest.fn() }));
jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: jest.fn() }));
jest.mock(
  "@/components/brain/BrainMobile",
  () =>
    ({ children }: { children: ReactNode }) =>
      children
);
jest.mock("@/hooks/useSidebarState", () => ({
  SidebarProvider: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("@/components/brain/ContentTabContext", () => ({
  ContentTabProvider: ({ children }: { children: ReactNode }) => children,
}));
jest.mock("@/components/messages/MessagesRouteLoading", () => () => null);
jest.mock(
  "@/components/e2ee/routes/E2eeMessagesRoute",
  () =>
    ({ view }: { view: { g: string } }) => <article>{view.g}</article>
);

const group = `0x${"A".repeat(64)}`;
function content(active: boolean, child: string) {
  return (
    <PhoneChatLoadingContext.Provider value={active}>
      <MessagesMobile>{child}</MessagesMobile>
    </PhoneChatLoadingContext.Provider>
  );
}

it("keeps the active phone chat mounted when the page arrives", () => {
  jest.mocked(useParams).mockReturnValue({ group });
  jest.mocked(isE2eeEnabled).mockReturnValue(true);
  const { rerender } = render(content(true, "Loading"));
  const chat = screen.getByRole("article");
  expect(chat).toHaveTextContent(group.toLowerCase());
  expect(screen.queryByText("Loading")).toBeNull();
  rerender(content(true, "Loaded"));
  expect(screen.getByRole("article")).toBe(chat);
  expect(screen.queryByText("Loaded")).toBeNull();
});

it.each([
  { active: false, enabled: true, id: group },
  { active: true, enabled: false, id: group },
  { active: true, enabled: true, id: "invalid" },
  { active: true, enabled: true, id: undefined },
])(
  "preserves route content for $active, $enabled, $id",
  ({ active, enabled, id }) => {
    jest.mocked(useParams).mockReturnValue(id ? { group: id } : {});
    jest.mocked(isE2eeEnabled).mockReturnValue(enabled);
    render(content(active, "Route content"));
    expect(screen.getByText("Route content")).toBeVisible();
    expect(screen.queryByRole("article")).toBeNull();
  }
);
