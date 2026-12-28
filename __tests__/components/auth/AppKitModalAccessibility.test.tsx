import { render, waitFor } from "@testing-library/react";
import AppKitModalAccessibility from "@/components/auth/AppKitModalAccessibility";

jest.unmock("focus-trap-react");
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "de-DE",
}));

function addIcon(header: ShadowRoot, icon: string) {
  const host = document.createElement("wui-icon-button");
  host.setAttribute("icon", icon);
  header.append(host);
  const button = document.createElement("button");
  host.attachShadow({ mode: "open" }).append(button);
  return { host, button };
}

function mountWallet() {
  const modal = document.createElement("w3m-modal");
  document.body.append(modal);
  const card = document.createElement("wui-card");
  card.setAttribute("aria-modal", "true");
  card.tabIndex = 0;
  modal.attachShadow({ mode: "open" }).append(card);
  const host = document.createElement("w3m-header");
  card.append(host);
  const header = host.attachShadow({ mode: "open" });
  const title = document.createElement("wui-text");
  title.textContent = "Connect Wallet";
  header.append(title);
  return { modal, card, header, title };
}

afterEach(() => {
  jest.useRealTimers();
  document.body.replaceChildren();
});

it("waits for the SDK, labels nested buttons and follows view changes", async () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const { unmount } = render(<AppKitModalAccessibility />);
  expect(opener).not.toHaveAttribute("inert");

  const { modal, card, header, title } = mountWallet();
  await waitFor(() => expect(card).toHaveAttribute("role", "dialog"));
  expect(opener).toHaveAttribute("inert");
  const help = addIcon(header, "helpCircle");
  const close = addIcon(header, "close");
  await waitFor(() =>
    expect(help.button).toHaveAccessibleName("Was ist eine Wallet?")
  );
  expect(close.button).toHaveAccessibleName("Schließen");
  expect(close.button).toHaveAttribute("lang", "de-DE");
  expect(card).toHaveAccessibleName("Connect Wallet");
  expect(card).toHaveAttribute("lang", "en-US");
  expect(document.activeElement).toBe(modal);
  const escape = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  const onEscape = jest.fn();
  globalThis.addEventListener("keydown", onEscape, { once: true });
  close.button.dispatchEvent(escape);
  expect(escape.defaultPrevented).toBe(true);
  expect(onEscape).toHaveBeenCalledTimes(1);
  expect(opener).toHaveAttribute("inert");

  help.host.setAttribute("data-hidden", "true");
  await waitFor(() => expect(help.host).toHaveAttribute("inert"));
  help.host.remove();
  const back = addIcon(header, "chevronLeft");
  title.textContent = "What is a wallet?";
  await waitFor(() => expect(back.button).toHaveAccessibleName("Zurück"));
  expect(card).toHaveAccessibleName("What is a wallet?");

  card.remove();
  await waitFor(() => expect(opener).toHaveFocus());
  expect(opener).not.toHaveAttribute("inert");
  unmount();
});

it("restores the original opener after it lost focus while loading", async () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  const { modal, card } = mountWallet();
  render(<AppKitModalAccessibility opener={opener} />);
  await waitFor(() => expect(document.activeElement).toBe(modal));
  card.remove();
  await waitFor(() => expect(opener).toHaveFocus());
});

it("leaves focus in a successor dialog and preserves unrelated inert regions", async () => {
  const opener = document.createElement("button");
  const behind = document.createElement("div");
  behind.setAttribute("inert", "");
  document.body.append(opener, behind);
  opener.focus();
  const { modal } = mountWallet();
  const { unmount } = render(<AppKitModalAccessibility opener={opener} />);
  await waitFor(() => expect(document.activeElement).toBe(modal));
  jest.useFakeTimers();
  unmount();
  const successor = document.createElement("button");
  document.body.append(successor);
  successor.focus();
  jest.runOnlyPendingTimers();
  expect(successor).toHaveFocus();
  expect(behind).toHaveAttribute("inert");
});
