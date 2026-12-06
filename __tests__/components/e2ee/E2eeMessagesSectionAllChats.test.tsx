import { render, screen, within } from "@testing-library/react";
import { E2eeMessagesSection } from "@/components/e2ee/sidebar/E2eeMessagesSection";
import {
  contextFor,
  conversation,
  createFakeE2eeEngine,
  E2eeTestProvider,
} from "./fakeE2eeEngine";

let mockLegacyDmsClosed = true;
jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: () => mockLegacyDmsClosed,
}));

let mockPhone = false;
jest.mock("@/hooks/usePhoneMessagesLayout", () => ({
  usePhoneMessagesLayout: () => mockPhone,
}));

jest.mock("next/navigation", () => ({
  usePathname: () => "/messages",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
}));

const CHATS = 11;

function renderSection(variant: "web" | "app" = "web") {
  const engine = createFakeE2eeEngine({
    conversations: Array.from({ length: CHATS }, (_, index) =>
      conversation({
        g: `0x${index.toString(16).padStart(64, "0")}`,
        name: `Chat ${index + 1}`,
        updatedAt: Date.UTC(2026, 11, 1) - index * 60_000,
      })
    ),
  });
  return render(
    <E2eeTestProvider value={contextFor(engine)}>
      <E2eeMessagesSection variant={variant} />
    </E2eeTestProvider>
  );
}

const rows = async () =>
  within(
    await screen.findByRole("list", { name: "Encrypted chats" })
  ).getAllByRole("listitem");

describe("E2eeMessagesSection: the sidebar list", () => {
  beforeEach(() => {
    mockLegacyDmsClosed = true;
    mockPhone = false;
  });

  it("lists every chat in the side pane once unencrypted DMs are closed, with no link to all of them", async () => {
    renderSection();
    expect(await rows()).toHaveLength(CHATS);
    // The ones past the old eight-chat preview too.
    expect(screen.getByText(`Chat ${CHATS}`)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "All encrypted chats" })
    ).toBeNull();
  });

  it("keeps the entry into encrypted messages in the side pane while there is no list", () => {
    // No enrolled device yet: no chats to list, and setup starts there.
    render(
      <E2eeTestProvider value={contextFor(null, { availability: "idle" })}>
        <E2eeMessagesSection />
      </E2eeTestProvider>
    );
    expect(
      screen.getByRole("link", { name: /^Encrypted messages/ })
    ).toBeInTheDocument();
  });

  it("previews eight chats and links to the rest while the unencrypted list still follows", async () => {
    mockLegacyDmsClosed = false;
    renderSection();
    expect(await rows()).toHaveLength(8);
    expect(
      screen.getByRole("link", { name: "All encrypted chats" })
    ).toBeInTheDocument();
  });

  it.each([
    ["closed", true],
    ["still listed", false],
  ])(
    "keeps the preview and the link into the inbox on a phone (unencrypted DMs %s)",
    async (_state, closed) => {
      mockPhone = true;
      mockLegacyDmsClosed = closed;
      renderSection("app");
      expect(await rows()).toHaveLength(8);
      expect(
        screen.getByRole("link", { name: "All encrypted chats" })
      ).toBeInTheDocument();
    }
  );
});
