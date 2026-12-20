import { FocusTrap } from "focus-trap-react";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/about-faq";

function modalRoot() {
  return document.querySelector("w3m-modal")?.shadowRoot;
}

function getCard() {
  return (
    modalRoot()?.querySelector<HTMLElement>("wui-card[aria-modal=true]") ?? null
  );
}

// AppKit can publish "open" before Lit inserts the host or renders the card.
function subscribeToCard(notify: () => void) {
  const observer = new MutationObserver(() => {
    watchRoot();
    notify();
  });
  function watchRoot() {
    const root = modalRoot();
    if (root) observer.observe(root, { childList: true, subtree: true });
  }
  observer.observe(document.body, { childList: true });
  watchRoot();
  return () => observer.disconnect();
}

const iconNames = new Map<string, MessageKey>([
  ["close", "common.close"],
  ["helpCircle", "about.faq.whatIsAWallet"],
  ["chevronLeft", "common.back"],
]);

function labelHeader(
  card: HTMLElement,
  header: ShadowRoot,
  locale: MessageLocale
) {
  const title = header.querySelector("wui-text")?.textContent.trim() ?? "";
  const fallback = "webSidebar.account.connect";
  card.setAttribute("aria-label", title || t(locale, fallback));
  card.lang = title ? DEFAULT_LOCALE : getMessageLocale(locale, fallback);

  for (const icon of header.querySelectorAll("wui-icon-button")) {
    const key = iconNames.get(icon.getAttribute("icon") ?? "");
    const button = icon.shadowRoot?.querySelector("button");
    if (!key || !button) continue;

    // AppKit hides its help icon with opacity alone during view changes.
    icon.toggleAttribute("inert", icon.getAttribute("data-hidden") === "true");
    button.setAttribute("aria-label", t(locale, key));
    button.lang = getMessageLocale(locale, key);
  }
}

function showFocus(card: HTMLElement) {
  if (!card.matches(":focus-within")) return;
  let target = document.activeElement;
  while (target?.shadowRoot?.activeElement)
    target = target.shadowRoot.activeElement;
  if (!(target instanceof HTMLElement) || !target.matches(":focus-visible"))
    return;

  const { style } = target;
  const ring = "2px solid var(--apkt-tokens-theme-textPrimary, currentColor)";
  if (style.outline === ring) return;
  const { outline, outlineOffset } = style;
  style.outline = ring;
  style.outlineOffset = "-3px";
  target.addEventListener(
    "blur",
    () => {
      style.outline = outline;
      style.outlineOffset = outlineOffset;
    },
    { once: true }
  );
}

export default function AppKitModalAccessibility({
  opener,
}: {
  readonly opener?: HTMLElement | null;
}) {
  const card = useSyncExternalStore(subscribeToCard, getCard, () => null);
  const locale = useBrowserLocale();

  useLayoutEffect(() => {
    const header = card?.querySelector("w3m-header")?.shadowRoot;
    if (!card || !header) return;

    card.setAttribute("role", "dialog");
    labelHeader(card, header, locale);
    let focusFrame = 0;
    let headerFrame = 0;
    // A focus move inside one shadow root does not bubble past its host.
    const updateFocus = () => {
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(() => showFocus(card));
    };
    function onKeyDown(event: KeyboardEvent) {
      // AppKit handles Escape on window. Mark it handled for the drawer beneath.
      if (event.key === "Escape") event.preventDefault();
      if (event.key === "Tab") updateFocus();
    }
    // Lit renders each button inside a separate shadow root after the header.
    const sync = () => {
      cancelAnimationFrame(headerFrame);
      headerFrame = requestAnimationFrame(() => {
        labelHeader(card, header, locale);
        if (document.activeElement === document.body && card.isConnected) {
          header
            .querySelector("wui-icon-button:not([inert])")
            ?.shadowRoot?.querySelector("button")
            ?.focus();
        }
        updateFocus();
      });
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(header, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ["data-hidden", "icon"],
    });
    card.addEventListener("focusin", updateFocus);
    card.addEventListener("keydown", onKeyDown, true);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(focusFrame);
      cancelAnimationFrame(headerFrame);
      card.removeEventListener("focusin", updateFocus);
      card.removeEventListener("keydown", onKeyDown, true);
    };
  }, [card, locale]);

  if (!card) return null;
  return (
    <FocusTrap
      containerElements={[card]}
      focusTrapOptions={{
        // Keep AppKit in charge of Escape, backdrop clicks and close guards.
        escapeDeactivates: false,
        allowOutsideClick: true,
        isolateSubtrees: "inert",
        tabbableOptions: { getShadowRoot: true },
        initialFocus: card,
        fallbackFocus: card,
        setReturnFocus: (previous) => {
          if (document.activeElement !== document.body) return false;
          if (opener?.isConnected && opener !== document.body) return opener;
          return previous;
        },
      }}
    />
  );
}
