import type { useRouter } from "next/navigation";
import {
  getEncryptedMessagesRoute,
  isMessagesInboxPathname,
} from "@/helpers/navigation.helpers";

const INBOX_PRECEDES_CHAT = "messagesInboxPrecedesChat";
let pendingChatPath: string | null = null;

type ChatRouter = Pick<ReturnType<typeof useRouter>, "back" | "replace">;

function inboxPrecedesChat(): boolean {
  const state: unknown = globalThis.history.state;
  return (
    typeof state === "object" &&
    state !== null &&
    INBOX_PRECEDES_CHAT in state &&
    state[INBOX_PRECEDES_CHAT] === true
  );
}

/** Record a row navigation before Next commits its new history entry. */
export function rememberInboxChatNavigation(path: string, replace: boolean) {
  const hasInboxEntry = replace
    ? inboxPrecedesChat()
    : isMessagesInboxPathname(globalThis.location.pathname);
  pendingChatPath = hasInboxEntry ? path : null;
}

export function commitMessagesNavigation(path: string) {
  if (globalThis.location.pathname !== path) return;
  const fromInbox = pendingChatPath === path;
  pendingChatPath = null;
  if (!fromInbox) return;

  // Associate the return destination with this browser entry, not the shareable URL.
  globalThis.history.replaceState(
    { ...globalThis.history.state, [INBOX_PRECEDES_CHAT]: true },
    ""
  );
}

export function returnToMessagesInbox(router: ChatRouter) {
  pendingChatPath = null;
  if (inboxPrecedesChat()) {
    router.back();
    return;
  }
  router.replace(getEncryptedMessagesRoute(), { scroll: false });
}
