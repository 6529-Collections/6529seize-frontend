# Proxy TDH in the Proxy Tab

Parent: [Profiles Tabs](README.md)

## Overview

The first section of the `Proxy` tab at `/{user}/proxy` lists the proxy TDH an
identity granted and the proxy TDH it holds on the 6529 Network. Every visitor
sees it. It only reads; nothing is signed here. On your own identity, the
[older proxies](feature-proxy-tab.md) follow it.

## Location in the Site

- Route: `/{user}/proxy`. The old route `/{user}/proxy-tdh` redirects there.
- Tab label: `Proxy`, after `xTDH`.
- The section shows only in builds with a chain gateway
  (`NEXT_PUBLIC_CHAIN_GATEWAY_URL`). Without one, the `Proxy` tab shows only
  on your own identity, with your older proxies alone.
- The network page [Proxy TDH](../../network/feature-proxy-tdh.md) explains
  what proxy TDH is.

## What the Tab Shows

- An intro: "Proxy TDH lets other identities use your TDH for you. It lasts
  until its end date, and either side can end it sooner."
- Two lists. On your own identity they are `Proxy TDH you granted` and
  `Proxy TDH you hold`. On another identity they are
  `Proxy TDH <name> granted` and `Proxy TDH <name> holds`.
- Each row shows:
  - the amount in whole TDH, in the reader's locale, such as `12,000 TDH` in
    US English or `12.000 TDH` in German;
  - `to <holder>` or `from <grantor>`. A known handle links to its identity
    page, underlined, so color isn't its only mark. Otherwise the row says
    `identity 0x1234…abcd` or
    `wallet 0x1234…abcd`. Proxy TDH that one of the identity's wallets holds
    on its own adds `held by wallet 0x1234…abcd`;
  - `For <what it covers>`, such as `For votes in every wave decision`;
  - `Until <end date>`, a UTC day in the reader's locale, such as
    `Until Jan 9, 2027` in US English or `Until 9 Jan 2027` in UK English;
  - the status.
- Statuses:
  - `Active`.
  - `Starts after the next daily TDH update`, only for a proxy that covers
    votes. A proxy for ratings only is active at once.
  - `Ended`.
  - For the grantor, on their own identity:
    `Ended. Your votes count again after the next daily TDH update`, until
    those votes count again.
- Active and starting proxies come first. Ended ones sit behind
  `Show ended (N)`.

## How It Reads

- It finds the identity on the 6529 Network by the page's handle, as long as
  that identity also holds one of the page's wallets, else by the page's
  wallets. The page's primary wallet counts too, when the wallet list lacks
  it.
- It reads, at the chain head, every page of the proxy TDH the identity
  granted, the proxy TDH it holds, and the proxy TDH each of its wallets
  holds on its own. Each row is checked against the identity or wallet it
  was read for.
- It reads at most 20 pages of 500 for one list. A longer list isn't cut
  short: the tab says so instead.
- It then reads the handles of up to 50 other identities in the lists. A
  handle that fails to read leaves that identity as `identity 0x1234…abcd`,
  and the lists still show.

## States

- Loading: `Reading proxy TDH from the 6529 Network…`
- A failed read: `Couldn't read proxy TDH from the 6529 Network.` with
  `Try again`. It never shows an empty list in place of an error.
- A list longer than 20 pages:
  `This identity's proxy TDH lists are too long to show here.`, with no
  `Try again` and no automatic retry, since reading again won't change it.
  Other failed reads retry as the rest of the site's reads do.
- No identity on the 6529 Network yet: the tab says so.
- Empty lists: `You haven't granted any proxy TDH.`,
  `No one has granted you proxy TDH.`, or the same with the identity's name.
- Only ended proxies: `None of it is active now.` above `Show ended (N)`.
