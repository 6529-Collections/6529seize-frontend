import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { E2eeRenewalBanner } from "@/components/e2ee/gate/E2eeRenewalBanner";
import { E2eeConversationListPage } from "@/components/e2ee/list/E2eeConversationListPage";
import EncryptedMessagesLoading from "@/app/messages/encrypted/loading";
import { MessagesHeaderContext } from "@/components/layout/MessagesHeaderContext";
import MessagesWorkspace from "@/components/messages/MessagesWorkspace";
import { E2eeMessagesSection } from "@/components/e2ee/sidebar/E2eeMessagesSection";
import { setE2eeChatMuted } from "@/components/e2ee/e2eeMutedChats";
import { useE2eeUnreadSummary } from "@/hooks/e2ee/useE2ee";
import {
  ALICE_ID,
  BOB_ID,
  contextFor,
  conversation,
  createFakeE2eeEngine,
  device,
  DM_G,
  E2eeTestProvider,
  GROUP_G,
  member,
  message,
  SELF_ID,
} from "./fakeE2eeEngine";

const mockSecurityState = jest.fn();
const emojiSource = "data:image/webp;base64,UklGRg==";
const mockEmojiSources = new Map([["gm", emojiSource]]);
jest.mock("@/components/e2ee/conversation/E2eeEmojiProvider", () => ({
  E2eeEmojiProvider: ({ children }: { children: ReactNode }) => children,
  useE2eeEmojis: () => ({ sources: mockEmojiSources, native: new Map() }),
}));
const mockSearch = jest.fn(() => new URLSearchParams());
jest.mock("@/components/device-signing/DeviceSecurityStatus", () => ({
  useDeviceSecurityState: () => mockSecurityState(),
}));
jest.mock("@/hooks/device-signing/useEnableSignedMessages", () => ({
  useEnableSignedMessages: () => ({ canEnable: false, isEnabling: false }),
}));

const mockOpenComposer = jest.fn();
jest.mock("@/hooks/useCreateModalState", () => ({
  __esModule: true,
  default: () => ({ isApp: false, openDirectMessage: mockOpenComposer }),
}));

const mockReplace = jest.fn();
const mockPathname = jest.fn(() => "/messages");
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useSearchParams: () => mockSearch(),
  useRouter: () => ({
    push: jest.fn(),
    replace: mockReplace,
    prefetch: jest.fn(),
  }),
}));

const conversations = [
  conversation({
    unread: 3,
    mentions: 1,
    lastMessage: message({ id: "m1", text: "gm everyone" }),
  }),
  conversation({
    g: DM_G,
    kind: "dm",
    name: null,
    members: [member(SELF_ID, "me"), member(ALICE_ID, "alice")],
    status: "invalid",
    lastMessage: message({ id: "m2", g: DM_G, deleted: true }),
  }),
];

describe("encrypted conversation list", () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    mockSecurityState.mockReturnValue({
      proofGrant: null,
      proofRenewal: null,
      encryptionRenewal: null,
    });
    mockSearch.mockReturnValue(new URLSearchParams());
    mockPathname.mockReturnValue("/messages");
  });

  it("shares a combined renewal dismissal between Waves and Messages", () => {
    const expiresAt = Date.UTC(2026, 10, 10);
    const thisDevice = device({
      deviceKey: "combined-device",
      authorProofGrantId: "combined-grant",
      expiresAt,
    });
    mockSecurityState.mockReturnValue({
      proofGrant: { id: "combined-grant", expires_at: expiresAt },
      proofRenewal: 1000,
      encryptionRenewal: 1000,
    });
    const context = contextFor(createFakeE2eeEngine({ thisDevice }));
    const banner = (
      <E2eeTestProvider value={context}>
        <E2eeRenewalBanner />
      </E2eeTestProvider>
    );
    const { rerender } = render(banner);
    expect(
      screen.getByRole("button", { name: "Renew signed posts" })
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Renew encrypted DMs" })
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss renewal reminder" })
    );
    mockPathname.mockReturnValue("/waves/example");
    rerender(
      <E2eeTestProvider value={context}>
        <E2eeRenewalBanner />
      </E2eeTestProvider>
    );
    expect(
      screen.queryByRole("button", { name: "Renew signed posts" })
    ).toBeNull();
  });

  it("previews renewal only on Waves and Messages without enabling signing", () => {
    mockSearch.mockReturnValue(new URLSearchParams("showRenewal=true"));
    mockPathname.mockReturnValue("/preferences");
    const { rerender } = render(<E2eeRenewalBanner />);
    expect(
      screen.queryByRole("button", { name: "Renew encrypted DMs" })
    ).toBeNull();
    mockPathname.mockReturnValue("/messages/example");
    rerender(<E2eeRenewalBanner />);
    expect(
      screen.getByRole("button", { name: "Renew encrypted DMs" })
    ).toBeDisabled();
  });

  it("lists chats with previews, unread counts and status", () => {
    render(
      <E2eeTestProvider
        value={contextFor(createFakeE2eeEngine({ conversations }))}
      >
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    const list = screen.getByRole("list", { name: "Encrypted chats" });
    const rows = within(list).getAllByRole("link");
    expect(rows[0]).toHaveAttribute("href", `/messages/encrypted/${GROUP_G}`);
    expect(rows[0]).toHaveTextContent("Collectors");
    expect(rows[0]).toHaveTextContent("gm everyone");
    expect(within(rows[0]!).getByText("3 unread messages")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("1 mention")).toBeInTheDocument();
    // A DM is titled by the other person.
    expect(rows[1]).toHaveTextContent("alice");
    expect(rows[1]).toHaveTextContent("Message deleted");
    expect(rows[1]).toHaveTextContent("Paused");
    expect(
      screen.getByRole("heading", { name: "Messages" })
    ).toBeInTheDocument();
    expect(screen.getByText("End-to-end encrypted")).toBeInTheDocument();
  });

  it.each([
    { name: "inbox", Component: E2eeConversationListPage },
    { name: "sidebar", Component: E2eeMessagesSection },
  ])(
    "formats Markdown in $name previews without nested links or resources",
    async ({ Component }) => {
      const chats = [
        conversation({
          lastMessage: message({
            id: "markdown-preview",
            senderProfileId: SELF_ID,
            text: "**Bold** *italic* ~~struck~~ [Link](https://preview.invalid)\n\n```js\nconsole.log('hi');\n```\n\n- first\n- second\n\n![Photo](https://preview.invalid/image.png)",
          }),
        }),
      ];
      render(
        <E2eeTestProvider
          value={contextFor(createFakeE2eeEngine({ conversations: chats }))}
        >
          <Component />
        </E2eeTestProvider>
      );
      const row = within(
        await screen.findByRole("list", { name: "Encrypted chats" })
      ).getByRole("link");
      expect(row).toHaveTextContent(
        "You: Bold italic struck Link console.log('hi'); first second Photo"
      );
      expect(row.querySelector("strong")).toHaveTextContent("Bold");
      expect(row.querySelector("em")).toHaveTextContent("italic");
      expect(row.querySelector("del")).toHaveTextContent("struck");
      expect(row.querySelector("code")).toHaveTextContent("console.log('hi');");
      expect(
        row.querySelector("a, img, input, pre, p, ul, li, div")
      ).toBeNull();
      expect(row).not.toHaveTextContent("https://preview.invalid");
      expect(row).not.toHaveTextContent("```");
    }
  );

  it.each([
    { name: "inbox", Component: E2eeConversationListPage },
    { name: "sidebar", Component: E2eeMessagesSection },
  ])("renders compact emojis in $name previews", async ({ Component }) => {
    const chats = [
      conversation({
        lastMessage: message({
          id: "custom-emoji-preview",
          senderProfileId: SELF_ID,
          text: "gm :gm: 😀 :unknown:",
        }),
      }),
    ];
    render(
      <E2eeTestProvider
        value={contextFor(createFakeE2eeEngine({ conversations: chats }))}
      >
        <Component />
      </E2eeTestProvider>
    );
    const row = within(
      await screen.findByRole("list", { name: "Encrypted chats" })
    ).getByRole("link");
    const emoji = within(row).getByRole("img", { name: ":gm:" });
    expect(emoji).toHaveAttribute("src", emojiSource);
    expect(emoji).toHaveAttribute("width", "16");
    expect(emoji).toHaveAttribute("height", "16");
    expect(emoji.parentElement).toHaveClass("tw-truncate");
    expect(row).toHaveTextContent("You: gm 😀 :unknown:");
    expect(row).toHaveAttribute("href", `/messages/encrypted/${GROUP_G}`);
  });

  it("lists a DM holding someone else as its own chat, by its members", () => {
    const pair = {
      kind: "dm" as const,
      name: null,
      admins: [SELF_ID, ALICE_ID],
    };
    const real = conversation({
      ...pair,
      g: DM_G,
      members: [member(SELF_ID, "me"), member(ALICE_ID, "alice")],
    });
    // Sorts first by g, so it would have been the current chat with alice.
    const crowded = conversation({
      ...pair,
      g: GROUP_G,
      lastMessage: message({ id: "m3", senderProfileId: BOB_ID, text: "hi" }),
    });
    render(
      <E2eeTestProvider
        value={contextFor(
          createFakeE2eeEngine({ conversations: [real, crowded] })
        )}
      >
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    const list = screen.getByRole("list", { name: "Encrypted chats" });
    const rows = within(list).getAllByRole("link");
    expect(rows.map((row) => row.getAttribute("href")).sort()).toEqual(
      [`/messages/encrypted/${DM_G}`, `/messages/encrypted/${GROUP_G}`].sort()
    );
    const crowdedRow = rows.find((row) =>
      row.getAttribute("href")?.endsWith(GROUP_G)
    );
    expect(crowdedRow).toHaveTextContent("alice and bob");
    expect(crowdedRow).toHaveTextContent("bob: hi");
    const realRow = rows.find((row) =>
      row.getAttribute("href")?.endsWith(DM_G)
    );
    expect(realRow).toHaveTextContent("alice");
    expect(realRow).not.toHaveTextContent("bob");
  });

  it("keeps a page heading in the native inbox under the shared app header", () => {
    render(
      <E2eeTestProvider
        value={contextFor(createFakeE2eeEngine({ conversations }))}
      >
        <E2eeConversationListPage native />
      </E2eeTestProvider>
    );
    const inbox = screen.getByRole("region", { name: "Messages" });
    expect(
      within(inbox).getByRole("heading", { name: "Messages", level: 1 })
    ).toBeInTheDocument();
  });

  describe("the desktop browser inbox", () => {
    const matchMedia = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = (query) => ({
        ...matchMedia(query),
        matches: query === "(min-width: 1024px)",
      });
    });
    afterEach(() => {
      window.matchMedia = matchMedia;
    });

    function inbox(value: ReturnType<typeof contextFor>, composing = false) {
      return (
        <E2eeTestProvider value={value}>
          <MessagesWorkspace activeGroup={null} composing={composing}>
            {composing && "Compose form"}
          </MessagesWorkspace>
        </E2eeTestProvider>
      );
    }

    it("shows only the inbox until compose opens beside it", () => {
      const engine = createFakeE2eeEngine();
      const value = contextFor(engine);
      const view = render(inbox(value));
      const prompt = () =>
        screen.queryByRole("heading", { name: "Select a Conversation" });
      expect(prompt()).toBeNull();
      expect(screen.getByRole("link", { name: "New message" })).toHaveAttribute(
        "href",
        "/messages/new"
      );
      act(() => engine.update({ conversations }));
      expect(prompt()).toBeNull();
      const detail = screen.getByRole("region", { name: "Encrypted messages" });
      expect(detail).toHaveAttribute("inert");
      expect(detail).toHaveAttribute("tabindex", "-1");
      const devices = screen.getByRole("link", { name: "Devices & security" });
      expect(devices).toHaveAttribute("title", "Devices & security");
      expect(devices).toHaveTextContent("Devices & security");
      const list = screen.getByRole("list", { name: "Encrypted chats" });
      const row = within(list).getByRole("link", { name: /Collectors/ });
      expect(within(row).queryByRole("time")).toBeNull();
      expect(within(list).getAllByRole("time")[0]).toBeVisible();
      expect(within(row).getByText("3 unread messages")).toBeInTheDocument();
      expect(within(row).getByText("1 mention")).toBeInTheDocument();
      expect(within(row).queryByRole("button")).toBeNull();
      view.rerender(inbox(value, true));
      expect(prompt()).toBeNull();
      expect(detail).not.toHaveAttribute("inert");
      expect(within(detail).getByText("Compose form")).toBeVisible();
      expect(list).toBeInTheDocument();
    });

    it("keeps tab recovery available once without an empty conversation prompt", () => {
      const value = contextFor(null, { availability: "elsewhere" });
      render(inbox(value));
      const list = within(screen.getByRole("region", { name: "Messages" }));
      fireEvent.click(list.getByRole("button", { name: "Use here" }));
      expect(value.takeOverHere).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Select a Conversation")).toBeNull();
    });

    it("keeps the timestamp description and restores focus on close", () => {
      const value = contextFor(createFakeE2eeEngine({ conversations }));
      const view = render(inbox(value));
      const row = screen.getByRole("link", { name: /Collectors/ });
      row.focus();
      const timestamp = row.getAttribute("aria-describedby");
      expect(timestamp).toBeTruthy();
      view.rerender(
        <E2eeTestProvider value={value}>
          <MessagesWorkspace activeGroup={GROUP_G} composing={false}>
            <button type="button">Chat action</button>
          </MessagesWorkspace>
        </E2eeTestProvider>
      );
      expect(row).toHaveFocus();
      expect(row).toHaveAttribute("aria-describedby", timestamp);
      screen.getByRole("button", { name: "Chat action" }).focus();
      view.rerender(inbox(value));
      expect(row).toHaveFocus();
      expect(row).toHaveAttribute("aria-describedby", timestamp);
    });

    it.each(["pending", "waiting", "failed"] as const)(
      "retains the %s state in the list",
      (initialSyncStatus) => {
        const value = contextFor(createFakeE2eeEngine({ initialSyncStatus }));
        render(inbox(value));
        const list = within(screen.getByRole("region", { name: "Messages" }));
        if (initialSyncStatus === "pending") {
          expect(
            list.getByText("Loading encrypted chats…")
          ).toBeInTheDocument();
        } else {
          const name =
            initialSyncStatus === "failed" ? "Try again" : "Check again";
          expect(list.getByRole("button", { name })).toBeVisible();
        }
        expect(screen.queryByText("Select a Conversation")).toBeNull();
      }
    );
  });

  it("moves focus out of the hidden list and back to the same row on narrow screens", () => {
    const value = contextFor(createFakeE2eeEngine({ conversations }));
    const workspace = (activeGroup: string | null) => (
      <E2eeTestProvider value={value}>
        <MessagesWorkspace activeGroup={activeGroup} composing={false}>
          {activeGroup}
        </MessagesWorkspace>
      </E2eeTestProvider>
    );
    const width = globalThis.innerWidth;
    try {
      globalThis.innerWidth = 834;
      const view = render(workspace(null));
      const row = screen.getByRole("link", { name: /Collectors/ });
      row.focus();
      view.rerender(workspace(GROUP_G));
      expect(
        screen.getByRole("region", { name: "Encrypted messages" })
      ).toHaveFocus();
      view.rerender(workspace(null));
      expect(row).toHaveFocus();
    } finally {
      globalThis.innerWidth = width;
    }
  });

  it("retains the complete inbox and its scroll position as chats open, switch and close", () => {
    const chats = Array.from({ length: 14 }, (_, i) =>
      conversation({
        g: `0x${(i + 1).toString(16).padStart(64, "0")}`,
        name: `Thread ${i}`,
      })
    );
    const value = contextFor(createFakeE2eeEngine({ conversations: chats }));
    const workspace = (activeGroup: string | null) => (
      <E2eeTestProvider value={value}>
        <MessagesWorkspace activeGroup={activeGroup} composing={false}>
          {activeGroup}
        </MessagesWorkspace>
      </E2eeTestProvider>
    );
    const view = render(workspace(null));
    const list = screen.getByRole("list", { name: "Encrypted chats" });
    const scroller = list.closest<HTMLElement>("[data-messages-scroll]")!;
    scroller.scrollTop = 320;
    expect(within(list).getAllByRole("link")).toHaveLength(14);
    expect(screen.queryByText("All encrypted chats")).toBeNull();
    const selected = within(list).getByRole("link", { name: /Thread 12/ });
    expect(selected).toHaveAttribute(
      "href",
      `/messages/encrypted/${chats[12]!.g}`
    );
    view.rerender(workspace(chats[12]!.g));
    expect(within(list).getByRole("link", { current: "page" })).toHaveAttribute(
      "href",
      "/messages"
    );
    view.rerender(workspace(chats[10]!.g));
    expect(
      within(list).getByRole("link", { current: "page" })
    ).toHaveTextContent("Thread 10");
    mockReplace.mockClear();
    const dialog = document.createElement("dialog");
    dialog.open = true;
    document.body.append(dialog);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(mockReplace).not.toHaveBeenCalled();
    dialog.remove();
    const drop = document.createElement("div");
    drop.setAttribute("data-wave-drop-overlay", "");
    document.body.append(drop);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(mockReplace).not.toHaveBeenCalled();
    drop.remove();
    const composer = document.createElement("textarea");
    document.body.append(composer);
    composer.focus();
    fireEvent.keyDown(composer, { key: "Escape" });
    expect(mockReplace).not.toHaveBeenCalled();
    composer.remove();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(mockReplace).toHaveBeenCalledWith("/messages", { scroll: false });
    view.rerender(workspace(null));
    expect(screen.getByRole("list", { name: "Encrypted chats" })).toBe(list);
    expect(scroller.scrollTop).toBe(320);
    expect(within(list).getByRole("link", { name: /Thread 10/ })).toHaveFocus();
  });

  it.each([E2eeConversationListPage, E2eeMessagesSection])(
    "keeps an older pinned chat above newer chats in %p",
    async (List) => {
      const chatList = [
        conversation({ updatedAt: 100_000 }),
        conversation({
          g: DM_G,
          name: "Pinned earlier",
          pinned: true,
          updatedAt: 0,
        }),
      ];
      render(
        <E2eeTestProvider
          value={contextFor(createFakeE2eeEngine({ conversations: chatList }))}
        >
          <List />
        </E2eeTestProvider>
      );
      const rows = within(
        await screen.findByRole("list", { name: "Encrypted chats" })
      ).getAllByRole("link");
      expect(rows[0]).toHaveAttribute("href", `/messages/encrypted/${DM_G}`);
      expect(
        within(rows[0]!).getByText("Pinned", { exact: true })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { pressed: true })
      ).toHaveAccessibleName("Pin Pinned earlier to top");
    }
  );

  it("marks a chat muted on this device and leaves it out of the badge", () => {
    setE2eeChatMuted(SELF_ID, GROUP_G, true);
    const engine = createFakeE2eeEngine({ conversations });
    const summaries: { unread: number; hasUnread: boolean }[] = [];
    function Summary() {
      summaries.push(useE2eeUnreadSummary());
      return null;
    }
    render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eeConversationListPage />
        <Summary />
      </E2eeTestProvider>
    );
    const list = screen.getByRole("list", { name: "Encrypted chats" });
    const [mutedRow] = within(list).getAllByRole("link");
    expect(mutedRow).toHaveTextContent("Muted");
    expect(mutedRow).not.toHaveTextContent("3 unread messages");
    // The only other chat is paused, so nothing counts.
    expect(summaries.at(-1)).toMatchObject({ unread: 0, hasUnread: false });
  });

  it("shows one DM row for ended and concurrent chats, preserving unread counts and the active history", async () => {
    const pair = {
      kind: "dm" as const,
      admins: [SELF_ID, ALICE_ID],
      members: [member(SELF_ID, "me"), member(ALICE_ID, "alice")],
    };
    const currentG = `0x${"a".repeat(64)}`;
    const otherG = `0x${"b".repeat(64)}`;
    const oldG = `0x${"c".repeat(64)}`;
    const current = conversation({ ...pair, g: currentG, unread: 2 });
    const other = conversation({ ...pair, g: otherG, unread: 4 });
    const old = conversation({
      ...pair,
      g: oldG,
      status: "left",
      unread: 20,
      updatedAt: current.updatedAt + 1,
    });
    mockPathname.mockReturnValue(`/messages/encrypted/${oldG}`);
    setE2eeChatMuted(SELF_ID, otherG, true);
    render(
      <E2eeTestProvider
        value={contextFor(
          createFakeE2eeEngine({ conversations: [old, other, current] })
        )}
      >
        <E2eeConversationListPage />
        <E2eeMessagesSection />
      </E2eeTestProvider>
    );
    const lists = await waitFor(() => {
      const rendered = screen.getAllByRole("list", { name: "Encrypted chats" });
      expect(rendered).toHaveLength(2);
      return rendered;
    });
    const [inbox, sidebar] = lists;
    for (const [list, href] of [
      [inbox!, `/messages/encrypted/${currentG}`],
      [sidebar!, "/messages"],
    ] as const) {
      const links = within(list).queryAllByRole("link");
      expect(links).toHaveLength(1);
      expect(links[0]).toHaveAttribute("href", href);
      expect(links[0]).toHaveTextContent("2 unread messages");
    }
    expect(
      within(sidebar!).getByRole("link", { current: "page" })
    ).toBeVisible();
  });

  it("pins the thread while opening the session with unread incoming messages", async () => {
    const pair = {
      kind: "dm" as const,
      admins: [SELF_ID, ALICE_ID],
      members: [member(SELF_ID, "me"), member(ALICE_ID, "alice")],
    };
    const current = conversation({ ...pair, g: "a" });
    const incoming = conversation({ ...pair, g: "b", unread: 1 });
    const engine = createFakeE2eeEngine({ conversations: [current, incoming] });
    render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    const list = within(screen.getByRole("list", { name: "Encrypted chats" }));
    const link = list.getByRole("link");
    const pin = list.getByRole("button", { name: "Pin alice to top" });
    expect(link).toHaveAttribute("href", "/messages/encrypted/b");
    expect(link).toHaveTextContent("1 unread message");
    expect(link).not.toContainElement(pin);
    await act(async () => fireEvent.click(pin));
    expect(engine.setConversationPinned).toHaveBeenCalledWith(current.g, true);
  });

  it("keeps unread histories unread until viewed and previews the history it opens", () => {
    const pair = {
      kind: "dm" as const,
      admins: [SELF_ID, ALICE_ID],
      members: [member(SELF_ID, "me"), member(ALICE_ID, "alice")],
    };
    const earlier = conversation({ ...pair, g: "a", unread: 2 });
    const incoming = conversation({
      ...pair,
      g: "b",
      unread: 3,
      updatedAt: earlier.updatedAt + 1,
      lastMessage: message({
        id: "incoming",
        g: "b",
        text: "new incoming history",
      }),
    });
    const muted = conversation({
      ...pair,
      g: "c",
      unread: 9,
      updatedAt: earlier.updatedAt + 2,
      lastMessage: message({
        id: "muted",
        g: "c",
        text: "muted history preview",
      }),
    });
    setE2eeChatMuted(SELF_ID, "c", true);
    const engine = createFakeE2eeEngine({
      conversations: [earlier, incoming, muted],
    });
    render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    const thread = within(
      within(screen.getByRole("list", { name: "Encrypted chats" })).getByRole(
        "listitem"
      )
    );
    const getRow = () => thread.getByRole("link");
    expect(getRow()).toHaveTextContent("5 unread messages");
    expect(getRow()).toHaveTextContent("new incoming history");
    expect(thread.getByRole("time")).toHaveAttribute(
      "datetime",
      new Date(muted.updatedAt).toISOString()
    );
    expect(getRow()).not.toHaveTextContent("muted history preview");
    expect(getRow()).toHaveAttribute("href", "/messages/encrypted/b");
    act(() =>
      engine.update({
        conversations: [earlier, { ...incoming, unread: 0 }, muted],
      })
    );
    expect(getRow()).toHaveTextContent("2 unread messages");
    expect(getRow()).toHaveAttribute("href", "/messages/encrypted/a");
  });

  it("keeps the sorting instructions on an undated pin", () => {
    const engine = createFakeE2eeEngine({
      conversations: [
        conversation({ g: DM_G, name: "Undated", pinned: true, updatedAt: 0 }),
        conversation({ name: "Dated", pinned: true }),
      ],
    });
    render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    const pin = screen.getByRole("link", { name: /Undated/ });
    const instructions = pin.getAttribute("aria-describedby");
    expect(instructions).toBeTruthy();
    expect(document.getElementById(instructions!)).toHaveTextContent(/\S/);
  });

  it("places chats with only device history last without showing a date", () => {
    const engine = createFakeE2eeEngine({
      conversations: [
        conversation({ g: DM_G, name: "Undated", updatedAt: 0 }),
        conversation({ name: "Dated" }),
      ],
    });
    render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    const rows = within(
      screen.getByRole("list", { name: "Encrypted chats" })
    ).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Dated");
    expect(within(rows[0]!).getByRole("time")).toBeVisible();
    expect(rows[1]).toHaveTextContent("Undated");
    expect(within(rows[1]!).queryByRole("time")).toBeNull();
    expect(within(rows[1]!).getByRole("link")).not.toHaveAttribute(
      "aria-describedby"
    );
  });

  it.each(["left", "invalid", "restored"] as const)(
    "preserves unread and mention counts on a %s group chat",
    (status) => {
      render(
        <E2eeTestProvider
          value={contextFor(
            createFakeE2eeEngine({
              conversations: [conversation({ status, unread: 3, mentions: 1 })],
            })
          )}
        >
          <E2eeConversationListPage />
        </E2eeTestProvider>
      );
      const row = within(
        screen.getByRole("list", { name: "Encrypted chats" })
      ).getByRole("link");
      expect(row).toHaveTextContent("3 unread messages");
      expect(row).toHaveTextContent("1 mention");
    }
  );

  it.each([false, true])(
    "keeps the displayed ended DM history counts and mute state (muted: %s)",
    (muted) => {
      const pair = {
        kind: "dm" as const,
        admins: [SELF_ID, ALICE_ID],
        members: [member(SELF_ID, "me"), member(ALICE_ID, "alice")],
      };
      const earlier = conversation({
        ...pair,
        g: "old",
        status: "left",
        unread: 9,
      });
      const latest = conversation({
        ...pair,
        g: "latest",
        status: "left",
        unread: 2,
        mentions: 1,
        updatedAt: earlier.updatedAt + 1,
      });
      setE2eeChatMuted(SELF_ID, latest.g, muted);
      render(
        <E2eeTestProvider
          value={contextFor(
            createFakeE2eeEngine({ conversations: [earlier, latest] })
          )}
        >
          <E2eeConversationListPage />
        </E2eeTestProvider>
      );
      const row = within(
        screen.getByRole("list", { name: "Encrypted chats" })
      ).getByRole("link");
      expect(row).toHaveAttribute("href", "/messages/encrypted/latest");
      expect(within(row).queryByText("2 unread messages") !== null).toBe(
        !muted
      );
      expect(within(row).queryByText("1 mention") !== null).toBe(!muted);
      expect(within(row).queryByText("Muted") !== null).toBe(muted);
      expect(row).not.toHaveTextContent("9 unread messages");
    }
  );

  it("keeps the existing inbox mounted while the selected chat loads", () => {
    const value = contextFor(createFakeE2eeEngine({ conversations }));
    const workspace = (group: string | null) => (
      <E2eeTestProvider value={value}>
        <MessagesWorkspace activeGroup={group} composing={false}>
          {group && <EncryptedMessagesLoading />}
        </MessagesWorkspace>
      </E2eeTestProvider>
    );
    const view = render(workspace(null));
    const list = screen.getByRole("list", { name: "Encrypted chats" });
    for (const group of [GROUP_G, DM_G]) {
      mockPathname.mockReturnValue("/messages/encrypted/" + group);
      view.rerender(workspace(group));
      expect(screen.getByRole("list", { name: "Encrypted chats" })).toBe(list);
      expect(
        view.container.querySelector(
          '[data-messages-detail] [data-messages-skeleton="chat"]'
        )
      ).toBeInTheDocument();
      expect(
        view.container.querySelector('[data-messages-skeleton="rows"]')
      ).toBeNull();
    }
    mockPathname.mockReturnValue("/messages");
    view.rerender(workspace(null));
    expect(screen.getByRole("list", { name: "Encrypted chats" })).toBe(list);
    expect(view.container.querySelector("[data-messages-skeleton]")).toBeNull();
  });

  it.each(["needs-enrollment", "enrolling", "load-failed"] as const)(
    "explains the unavailable compact inbox while the chat handles %s",
    (status) => {
      const blocked =
        status === "load-failed"
          ? contextFor(null, { availability: "failed" })
          : contextFor(createFakeE2eeEngine({ status }));
      const inbox = (value: ReturnType<typeof contextFor>) => (
        <E2eeTestProvider value={value}>
          <E2eeConversationListPage compact />
        </E2eeTestProvider>
      );
      const { rerender } = render(inbox(blocked));
      expect(screen.getByText("Unavailable", { exact: true })).toBeVisible();
      expect(
        screen.queryByRole("list", { name: "Encrypted chats" })
      ).toBeNull();

      rerender(inbox(contextFor(createFakeE2eeEngine({ conversations }))));
      expect(screen.queryByText("Unavailable", { exact: true })).toBeNull();
      expect(
        screen.getByRole("list", { name: "Encrypted chats" })
      ).toBeVisible();
    }
  );

  it("shows rows during discovery, then keeps available chats visible as sync continues", () => {
    const engine = createFakeE2eeEngine({
      status: "loading",
      initialSyncStatus: "pending",
    });
    const { container } = render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    const skeleton = () =>
      container.querySelector('[data-messages-skeleton="rows"]');
    expect(skeleton()).toBeInTheDocument();
    act(() => engine.update({ status: "ready" }));
    expect(skeleton()).toBeInTheDocument();
    expect(screen.getByText("Loading encrypted chats…")).toHaveClass(
      "tw-sr-only"
    );
    act(() => engine.update({ conversations }));
    const list = screen.getByRole("list", { name: "Encrypted chats" });
    for (const initialSyncStatus of [
      "pending",
      "waiting",
      "awaiting-invitation",
      "delayed",
      "failed",
      "complete",
    ] as const) {
      act(() => engine.update({ initialSyncStatus }));
      expect(screen.getByRole("list", { name: "Encrypted chats" })).toBe(list);
      expect(skeleton()).toBeNull();
      expect(
        screen.queryByText(
          /Waiting for encrypted|Loading encrypted|Check device setup|Try again/
        )
      ).toBeNull();
    }
  });

  it("replaces device setup with loading rows when an invitation enters the queue", () => {
    const engine = createFakeE2eeEngine({ initialSyncStatus: "waiting" });
    const { container } = render(
      <E2eeTestProvider value={contextFor(engine)}>
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    expect(
      screen.getByRole("link", { name: "Check device setup" })
    ).toBeVisible();

    act(() => engine.update({ initialSyncStatus: "pending" }));
    expect(screen.queryByText("Check device setup")).toBeNull();
    expect(
      container.querySelector('[data-messages-skeleton="rows"]')
    ).toBeInTheDocument();

    act(() => engine.update({ conversations }));
    expect(
      container.querySelector('[data-messages-skeleton="rows"]')
    ).toBeNull();
    expect(screen.getByRole("list", { name: "Encrypted chats" })).toBeVisible();
  });

  it.each(["waiting", "awaiting-invitation"] as const)(
    "offers device setup during %s without claiming there are no chats",
    (initialSyncStatus) => {
      const engine = createFakeE2eeEngine({ initialSyncStatus });
      render(
        <E2eeTestProvider value={contextFor(engine)}>
          <E2eeConversationListPage />
        </E2eeTestProvider>
      );
      expect(
        screen.getByRole("link", { name: "Check device setup" })
      ).toHaveAttribute("href", "/preferences?tab=security");
      expect(screen.getByRole("button", { name: "Check again" })).toBeVisible();
      expect(screen.queryByText("No encrypted chats yet")).toBeNull();
      expect(screen.queryByText(/Waiting for encrypted/)).toBeNull();
      act(() => engine.update({ conversations }));
      expect(screen.queryByText("Check device setup")).toBeNull();
      expect(
        screen.getByRole("list", { name: "Encrypted chats" })
      ).toBeVisible();
    }
  );

  it.each(["failed", "delayed"] as const)(
    "offers a retry on an empty %s inbox",
    async (initialSyncStatus) => {
      const engine = createFakeE2eeEngine({ initialSyncStatus });
      render(
        <E2eeTestProvider value={contextFor(engine)}>
          <E2eeConversationListPage />
        </E2eeTestProvider>
      );
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      });
      expect(engine.sync).toHaveBeenCalledWith({ recheckInbox: true });
    }
  );

  it("keeps compose in the inbox until the page shell supplies its own compose button", () => {
    const context = contextFor(createFakeE2eeEngine({ conversations }));
    const { rerender } = render(
      <E2eeTestProvider value={context}>
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    expect(screen.getByRole("button", { name: "New message" })).toBeVisible();

    rerender(
      <MessagesHeaderContext.Provider value>
        <E2eeTestProvider value={context}>
          <E2eeConversationListPage />
        </E2eeTestProvider>
      </MessagesHeaderContext.Provider>
    );
    expect(screen.queryByRole("button", { name: "New message" })).toBeNull();
  });

  it("shows an empty state with a way to start a chat", () => {
    render(
      <E2eeTestProvider value={contextFor(createFakeE2eeEngine())}>
        <E2eeConversationListPage />
      </E2eeTestProvider>
    );
    expect(screen.getByText("No encrypted chats yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New message" })).toHaveAttribute(
      "href",
      "/messages/new"
    );
    const compose = screen.getByRole("button", { name: "New message" });
    expect(compose).toBeVisible();
    fireEvent.click(compose);
    expect(mockOpenComposer).toHaveBeenCalledTimes(1);
  });
});

describe("E2eeMessagesSection", () => {
  it("renders nothing when encrypted messages are off", () => {
    const { container } = render(
      <E2eeTestProvider value={contextFor(null, { availability: "disabled" })}>
        <E2eeMessagesSection />
      </E2eeTestProvider>
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("is a single entry before this browser enrolled", () => {
    render(
      <E2eeTestProvider value={contextFor(null, { availability: "idle" })}>
        <E2eeMessagesSection />
      </E2eeTestProvider>
    );
    const entry = screen.getByRole("link", { name: "Messages" });
    expect(entry).toHaveAttribute("href", "/messages");
    expect(
      screen.getByRole("heading", { name: "Direct messages" })
    ).toBeInTheDocument();
  });

  it.each([false, true])(
    "links the selected chat back to the inbox (collapsed: %s)",
    async (collapsed) => {
      mockPathname.mockReturnValue(`/messages/encrypted/${GROUP_G}`);
      render(
        <E2eeTestProvider
          value={contextFor(createFakeE2eeEngine({ conversations }))}
        >
          <E2eeMessagesSection collapsed={collapsed} />
        </E2eeTestProvider>
      );
      if (collapsed) {
        expect(screen.getByRole("link", { name: "Messages" })).toHaveAttribute(
          "href",
          "/messages"
        );
      }
      const list = within(
        await screen.findByRole("list", { name: "Encrypted chats" })
      );
      expect(list.getByRole("link", { current: "page" })).toHaveAttribute(
        "href",
        "/messages"
      );
      expect(
        list.getByRole("link", { current: false, name: /alice/ })
      ).toHaveAttribute("href", `/messages/encrypted/${DM_G}`);
    }
  );
});
