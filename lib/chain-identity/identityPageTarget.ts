/**
 * Where each part of /network/identity is on your own identity page: the
 * old section's #fragment names the tab that holds it now. Each section
 * keeps its id there, so the fragment still lands on it.
 */
const TAB_BY_SECTION: Readonly<Record<string, string>> = {
  // Handle, details, and REP and NIC left to give: the Identity tab.
  "chain-identity-handle": "",
  "chain-identity-profile": "",
  "chain-identity-rating": "",
  // Balances, $fake6529 for fees, and adding or removing wallets.
  "chain-identity-summary": "wallets",
  "chain-identity-fees": "wallets",
  "chain-identity-wallets": "wallets",
  // This browser's key, beside the devices, and the delegations link.
  "chain-identity-session": "control",
  "chain-identity-delegations": "control",
};

/**
 * The identity page for `/network/identity{hash}`: `/{handle}` at the tab
 * that holds the section the fragment names, with the fragment kept.
 * Without a fragment, or with one for a part that stays on
 * /network/identity, the Identity tab.
 */
export function identityPagePath(handle: string, hash: string): string {
  const base = `/${encodeURIComponent(handle.toLowerCase())}`;
  const section = hash.startsWith("#") ? hash.slice(1) : hash;
  const tab = Object.hasOwn(TAB_BY_SECTION, section)
    ? TAB_BY_SECTION[section]
    : undefined;
  if (tab === undefined) {
    return base;
  }
  const path = tab === "" ? base : `${base}/${tab}`;
  return `${path}#${section}`;
}
