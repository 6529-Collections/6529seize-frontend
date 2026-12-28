import type { ApiIdentity } from "@/generated/models/ApiIdentity";

export const ABOUT_SUBSCRIPTIONS_HREF = "/about/subscriptions";

/** Leave page changes to Next. On the same page, reuse each section's scroll and focus handler. */
export function navigateToSubscriptionSection(
  event: { preventDefault(): void },
  href: string
) {
  const current = globalThis.location;
  const target = new URL(href, current.href);
  if (
    !target.hash ||
    target.origin !== current.origin ||
    target.pathname !== current.pathname ||
    target.search !== current.search
  ) {
    return;
  }
  event.preventDefault();
  if (current.hash === target.hash) {
    // Repeated clicks on the current fragment don't emit hashchange.
    globalThis.dispatchEvent(new HashChangeEvent("hashchange"));
    return;
  }
  current.hash = target.hash;
}

export function getProfileSubscriptionsHref(
  connectedProfile: ApiIdentity | null | undefined
): string | undefined {
  const profilePathCandidate =
    connectedProfile?.normalised_handle?.trim() ||
    connectedProfile?.handle?.trim() ||
    connectedProfile?.primary_wallet?.trim() ||
    connectedProfile?.wallets?.[0]?.wallet?.trim();

  return profilePathCandidate
    ? `/${encodeURIComponent(profilePathCandidate)}/subscriptions`
    : undefined;
}
