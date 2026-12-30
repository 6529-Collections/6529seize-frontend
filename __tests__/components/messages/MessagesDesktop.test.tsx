import { render } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { usePathname } from "next/navigation";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import MessagesDesktop from "@/components/messages/MessagesDesktop";
import MessagesWorkspace from "@/components/messages/MessagesWorkspace";
import WavesMessagesWrapper from "@/components/shared/WavesMessagesWrapper";

jest.mock("next/navigation", () => ({ usePathname: jest.fn() }));
jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: jest.fn() }));
jest.mock("@/components/brain/ContentTabContext", () => ({
  ContentTabProvider: ({ children }: PropsWithChildren) => children,
}));
jest.mock(
  "@/components/waves/header/options/delete/WaveDeleteFlowContext",
  () => ({
    WaveDeleteFlowProvider: ({ children }: PropsWithChildren) => children,
  })
);
jest.mock("@/components/messages/MessagesWorkspace", () => jest.fn(() => null));
jest.mock("@/components/shared/WavesMessagesWrapper", () =>
  jest.fn(({ children }: PropsWithChildren) => children)
);

const id = `0x${"Ab".repeat(32)}`;

describe("Messages desktop routes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    { path: "/messages", activeGroup: null, composing: false },
    {
      path: `/messages/encrypted/${id}`,
      activeGroup: id.toLowerCase(),
      composing: false,
    },
    { path: "/messages/new", activeGroup: null, composing: true },
    { path: "/messages/encrypted/new", activeGroup: null, composing: true },
  ])(
    "opens the inbox workspace for $path",
    ({ path, activeGroup, composing }) => {
      jest.mocked(usePathname).mockReturnValue(path);
      jest.mocked(isE2eeEnabled).mockReturnValue(true);
      render(<MessagesDesktop>detail</MessagesDesktop>);
      expect(jest.mocked(MessagesWorkspace).mock.calls[0]?.[0]).toEqual({
        activeGroup,
        composing,
        children: "detail",
      });
      expect(
        jest.mocked(WavesMessagesWrapper).mock.calls[0]?.[0]
      ).toMatchObject({
        defaultPath: "/messages",
        showLeftSidebar: false,
      });
    }
  );

  it.each([
    { path: `/messages/${id}`, enabled: true },
    { path: "/messages", enabled: false },
    { path: "/messages/new", enabled: false },
  ])(
    "keeps the wave layout for $path with encryption enabled=$enabled",
    ({ path, enabled }) => {
      jest.mocked(usePathname).mockReturnValue(path);
      jest.mocked(isE2eeEnabled).mockReturnValue(enabled);
      render(<MessagesDesktop>detail</MessagesDesktop>);
      expect(
        jest.mocked(WavesMessagesWrapper).mock.calls[0]?.[0]
      ).toMatchObject({
        defaultPath: "/messages",
        showLeftSidebar: true,
        children: "detail",
      });
      expect(MessagesWorkspace).not.toHaveBeenCalled();
    }
  );
});
