import {
  commitMessagesNavigation,
  rememberInboxChatNavigation,
  returnToMessagesInbox,
} from "@/helpers/messages-chat-history";

const chatA = `/messages/encrypted/0x${"a".repeat(64)}`;
const chatB = `/messages/encrypted/0x${"b".repeat(64)}`;

describe("returning from an encrypted chat", () => {
  const router = { back: jest.fn(), replace: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.history.replaceState(null, "", "/messages");
  });

  it("goes back to the existing inbox after opening and switching chats", () => {
    rememberInboxChatNavigation(chatA, false);
    globalThis.history.pushState({ routerState: 1 }, "", chatA);
    commitMessagesNavigation(chatA);
    expect(globalThis.history.state).toMatchObject({ routerState: 1 });

    rememberInboxChatNavigation(chatB, true);
    globalThis.history.replaceState(null, "", chatB);
    commitMessagesNavigation(chatB);
    returnToMessagesInbox(router);

    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("clears an interrupted inbox navigation on the next committed route", () => {
    rememberInboxChatNavigation(chatA, false);
    globalThis.history.pushState(null, "", "/waves");
    commitMessagesNavigation("/waves");

    globalThis.history.pushState(null, "", chatA);
    commitMessagesNavigation(chatA);
    returnToMessagesInbox(router);

    expect(router.replace).toHaveBeenCalledWith("/messages", { scroll: false });
    expect(router.back).not.toHaveBeenCalled();
  });

  it("replaces a direct chat even if the URL has the old origin parameter", () => {
    globalThis.history.replaceState(null, "", `${chatA}?from=messages`);
    commitMessagesNavigation(chatA);
    returnToMessagesInbox(router);

    expect(router.replace).toHaveBeenCalledWith("/messages", { scroll: false });
    expect(router.back).not.toHaveBeenCalled();
  });
});
