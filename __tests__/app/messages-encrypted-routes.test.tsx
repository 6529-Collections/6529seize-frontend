import { render, screen } from "@testing-library/react";
import EncryptedConversationPage from "@/app/messages/encrypted/[group]/page";
import EncryptedMessagesLoading from "@/app/messages/encrypted/loading";
import MessagesLoading from "@/app/messages/loading";
import EncryptedMessagesDevicesPage from "@/app/messages/encrypted/devices/page";
import NewEncryptedChatPage from "@/app/messages/encrypted/new/page";
import EncryptedMessagesPage from "@/app/messages/encrypted/page";
import { isE2eeEnabled } from "@/config/e2eeEnv";

jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: jest.fn() }));
jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
  permanentRedirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  }),
}));
jest.mock("@/components/e2ee/routes/E2eeMessagesRoute", () => ({
  __esModule: true,
  default: ({ view }: { readonly view: { kind: string; g?: string } }) => (
    <div data-testid="e2ee-route">
      {view.kind}:{view.g ?? ""}
    </div>
  ),
}));

const isE2eeEnabledMock = isE2eeEnabled as jest.Mock;
const GROUP = `0x${"c".repeat(64)}`;

describe("/messages/encrypted routes", () => {
  beforeEach(() => {
    isE2eeEnabledMock.mockReturnValue(true);
  });

  it.each([
    ["new", () => NewEncryptedChatPage()],
    ["devices", () => EncryptedMessagesDevicesPage()],
  ])("404s the %s route when the flag is off", (_name, renderPage) => {
    isE2eeEnabledMock.mockReturnValue(false);
    expect(renderPage).toThrow("NEXT_NOT_FOUND");
  });

  it("404s a conversation when the flag is off", async () => {
    isE2eeEnabledMock.mockReturnValue(false);
    await expect(
      EncryptedConversationPage({ params: Promise.resolve({ group: GROUP }) })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("sends the former devices page to Preferences → Devices & security", () => {
    expect(() => EncryptedMessagesDevicesPage()).toThrow(
      "NEXT_REDIRECT /preferences?tab=security"
    );
  });

  it.each([
    { Loading: MessagesLoading, label: "Loading messages" },
    { Loading: EncryptedMessagesLoading, label: "Loading encrypted chats…" },
  ])("renders one visible route status for $label", ({ Loading, label }) => {
    render(<Loading />);
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status", { name: label })).toBeVisible();
  });

  it("keeps the former inbox unavailable when encryption is disabled", async () => {
    isE2eeEnabledMock.mockReturnValue(false);
    await expect(
      EncryptedMessagesPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it.each([
    [{}, "/messages"],
    [{ wake: "1" }, "/messages?wake=1"],
  ] as const)(
    "redirects the old inbox with %j to %s",
    async (params, destination) => {
      await expect(
        EncryptedMessagesPage({ searchParams: Promise.resolve(params) })
      ).rejects.toThrow(new Error(`NEXT_REDIRECT ${destination}`));
    }
  );

  it("accepts only 32-byte hex group handles", async () => {
    const page = await EncryptedConversationPage({
      params: Promise.resolve({
        group: GROUP.toUpperCase().replace("0X", "0x"),
      }),
    });
    render(page);
    expect(screen.getByTestId("e2ee-route")).toHaveTextContent(
      `conversation:${GROUP}`
    );
    await expect(
      EncryptedConversationPage({
        params: Promise.resolve({ group: "not-a-handle" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
