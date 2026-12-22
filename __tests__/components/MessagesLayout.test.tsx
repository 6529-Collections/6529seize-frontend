import MessagesLayout, {
  MessagesPrivateContent,
} from "@/components/messages/layout/MessagesLayout";
import MessagesRouteLayout from "@/app/messages/layout";
import { render, screen } from "@testing-library/react";
import React from "react";

const mockUseParams = jest.fn();
const mockUseSelectedLayoutSegments = jest.fn();
jest.mock("next/navigation", () => ({
  usePathname: () => "/messages",
  useParams: () => mockUseParams(),
  useSelectedLayoutSegments: () => mockUseSelectedLayoutSegments(),
}));

const mockUseAuthenticatedContent = jest.fn();
const mockUseCreateModalState = jest.fn();
const mockUseDeviceInfo = jest.fn();
const mockCreateDirectMessageModal = jest.fn(
  ({ isOpen }: { readonly isOpen: boolean }) =>
    isOpen ? <div data-testid="create-dm-modal" /> : null
);

jest.mock("@/hooks/useAuthenticatedContent", () => ({
  useAuthenticatedContent: () => mockUseAuthenticatedContent(),
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => mockUseDeviceInfo(),
}));

jest.mock("@/hooks/useCreateModalState", () => ({
  __esModule: true,
  default: () => mockUseCreateModalState(),
}));

jest.mock("@/components/waves/create-dm/CreateDirectMessageModal", () => ({
  __esModule: true,
  default: (props: { readonly isOpen: boolean }) =>
    mockCreateDirectMessageModal(props),
}));

jest.mock("@/components/messages/MessagesDesktop", () => ({
  __esModule: true,
  default: ({ children }: { readonly children: React.ReactNode }) => (
    <div data-testid="messages-desktop">
      <button type="button">Inbox control</button>
      {children}
    </div>
  ),
}));

jest.mock("@/components/messages/MessagesMobile", () => ({
  __esModule: true,
  default: ({ children }: { readonly children: React.ReactNode }) => (
    <div data-testid="messages-mobile">{children}</div>
  ),
}));

jest.mock("@/components/common/ConnectWallet", () => ({
  __esModule: true,
  default: ({
    title,
    description,
    action,
  }: {
    readonly title?: string;
    readonly description?: string;
    readonly action?: React.ReactNode;
  }) => (
    <div data-testid="connect-wallet">
      <h1>{title ?? "This content is only available to connected wallets."}</h1>
      <p>{description ?? "Connect your wallet to continue."}</p>
      {action}
    </div>
  ),
}));

jest.mock("@/components/user/utils/set-up-profile/UserSetUpProfileCta", () => ({
  __esModule: true,
  default: () => <button type="button">Create profile</button>,
}));

describe("MessagesLayout", () => {
  beforeEach(() => {
    mockUseParams.mockReturnValue({});
    mockUseSelectedLayoutSegments.mockReturnValue([]);
    mockUseAuthenticatedContent.mockReturnValue({
      contentState: "not-authenticated",
      connectedProfile: null,
    });
    mockUseCreateModalState.mockReturnValue({
      close: jest.fn(),
      isDirectMessageModalOpen: false,
    });
    mockUseDeviceInfo.mockReturnValue({ isApp: false, isMobileDevice: false });
  });

  it("allows a signed-out legacy wave page to resolve its redirect", () => {
    mockUseParams.mockReturnValue({ wave: "public-wave" });
    mockUseSelectedLayoutSegments.mockReturnValue(["public-wave"]);
    render(
      <MessagesRouteLayout>
        <div data-testid="wave-redirect" />
        <MessagesPrivateContent>
          <div data-testid="private-messages" />
        </MessagesPrivateContent>
      </MessagesRouteLayout>
    );

    expect(screen.getByTestId("wave-redirect")).toBeInTheDocument();
    expect(screen.getByTestId("connect-wallet")).toBeInTheDocument();
    expect(screen.queryByTestId("private-messages")).not.toBeInTheDocument();
  });

  it.each([
    ["/messages", {}, []],
    ["/messages/create", {}, ["create"]],
    [
      "/messages/encrypted/encrypted-chat",
      { group: "encrypted-chat" },
      ["encrypted", "encrypted-chat"],
    ],
    ["/messages/wave/nested", { wave: "wave" }, ["wave", "nested"]],
    ["unavailable segments", { wave: "wave" }, null],
  ])("keeps all children gated on %s", (_pathname, params, segments) => {
    mockUseSelectedLayoutSegments.mockReturnValue(segments);
    mockUseParams.mockReturnValue(params);
    render(
      <MessagesRouteLayout>
        <div data-testid="private-messages" />
      </MessagesRouteLayout>
    );

    expect(screen.getByTestId("connect-wallet")).toBeInTheDocument();
    expect(screen.queryByTestId("private-messages")).not.toBeInTheDocument();
  });

  it("does not render a legacy wave page during an authenticated startup", () => {
    mockUseParams.mockReturnValue({ wave: "chat" });
    mockUseSelectedLayoutSegments.mockReturnValue(["chat"]);
    const page = (
      <div data-testid="wave-page">
        <MessagesPrivateContent>Private chat</MessagesPrivateContent>
      </div>
    );
    mockUseAuthenticatedContent.mockReturnValue({ contentState: "loading" });
    const { rerender } = render(<MessagesRouteLayout>{page}</MessagesRouteLayout>);
    expect(screen.queryByTestId("wave-page")).not.toBeInTheDocument();

    mockUseAuthenticatedContent.mockReturnValue({ contentState: "measuring" });
    rerender(<MessagesRouteLayout>{page}</MessagesRouteLayout>);
    expect(screen.queryByTestId("wave-page")).not.toBeInTheDocument();

    mockUseAuthenticatedContent.mockReturnValue({ contentState: "ready" });
    rerender(<MessagesRouteLayout>{page}</MessagesRouteLayout>);
    expect(screen.getByTestId("messages-desktop")).toContainElement(
      screen.getByTestId("wave-page")
    );
    expect(screen.getByText("Private chat")).toBeInTheDocument();
  });

  it("preserves the signed-in shell from the inbox through legacy chats", () => {
    mockUseAuthenticatedContent.mockReturnValue({
      connectedProfile: null,
      contentState: "ready",
    });
    const { rerender } = render(
      <MessagesRouteLayout>Inbox</MessagesRouteLayout>
    );
    const shell = screen.getByTestId("messages-desktop");
    const control = screen.getByRole("button", { name: "Inbox control" });
    shell.scrollTop = 120;
    control.focus();

    for (const wave of ["chat-one", "chat-two"]) {
      mockUseParams.mockReturnValue({ wave });
      mockUseSelectedLayoutSegments.mockReturnValue([wave]);
      rerender(
        <MessagesRouteLayout>
          <MessagesPrivateContent>{wave}</MessagesPrivateContent>
        </MessagesRouteLayout>
      );

      expect(screen.getByText(wave)).toBeInTheDocument();
      expect(screen.getByTestId("messages-desktop")).toBe(shell);
      expect(shell.scrollTop).toBe(120);
      expect(control).toHaveFocus();
    }
  });

  it("renders messages content only when ready", () => {
    mockUseAuthenticatedContent.mockReturnValue({
      connectedProfile: null,
      contentState: "ready",
    });

    render(
      <MessagesLayout>
        <div data-testid="message-content">DM content</div>
      </MessagesLayout>
    );

    expect(screen.getByTestId("message-content")).toBeInTheDocument();
    expect(screen.getByTestId("messages-desktop")).toBeInTheDocument();
    expect(screen.queryByTestId("connect-wallet")).not.toBeInTheDocument();
  });

  it("owns the desktop create-direct-message modal from the layout", () => {
    const close = jest.fn();
    const connectedProfile = { handle: "seize", primary_wallet: "0x1" };
    mockUseAuthenticatedContent.mockReturnValue({
      connectedProfile,
      contentState: "ready",
    });
    mockUseCreateModalState.mockReturnValue({
      close,
      isDirectMessageModalOpen: true,
    });

    render(
      <MessagesLayout>
        <div data-testid="message-content">DM content</div>
      </MessagesLayout>
    );

    expect(screen.getByTestId("create-dm-modal")).toBeInTheDocument();
    expect(mockCreateDirectMessageModal).toHaveBeenCalledTimes(1);
    expect(mockCreateDirectMessageModal).toHaveBeenCalledWith({
      isOpen: true,
      onClose: close,
      profile: connectedProfile,
    });
  });

  it("keeps messages content gated when profile setup is needed", () => {
    mockUseAuthenticatedContent.mockReturnValue({
      connectedProfile: null,
      contentState: "needs-profile",
    });

    render(
      <MessagesLayout>
        <div data-testid="message-content">DM content</div>
      </MessagesLayout>
    );

    expect(screen.getByTestId("connect-wallet")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "You need to set up a profile to continue.",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Create a profile to access messages.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create profile" })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("message-content")).not.toBeInTheDocument();
    expect(screen.queryByTestId("messages-desktop")).not.toBeInTheDocument();
  });
});

it.each(["loading", "measuring"])(
  "shows the messages skeleton during %s, never a login prompt",
  (contentState) => {
    mockUseAuthenticatedContent.mockReturnValue({
      contentState,
      connectedProfile: null,
    });
    mockUseDeviceInfo.mockReturnValue({ isApp: false });
    mockUseCreateModalState.mockReturnValue({
      close: jest.fn(),
      isDirectMessageModalOpen: false,
    });
    render(
      <MessagesLayout>
        <div>Private messages</div>
      </MessagesLayout>
    );
    expect(screen.getByRole("status")).toHaveClass("tw-sr-only");
    expect(screen.queryByText("Loading account")).toBeNull();
    expect(screen.queryByTestId("connect-wallet")).not.toBeInTheDocument();
    expect(screen.queryByText("Private messages")).not.toBeInTheDocument();
  }
);
