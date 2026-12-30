# Proxy TDH in the Proxy tab

Parent: [Profiles Tabs](README.md)

## Overview

The first section of the `Proxy` tab at `/{user}/proxy` lists the proxy TDH an
identity granted and the proxy TDH it holds on the 6529 Network. Every visitor
sees it. You can manage grants on your own identity, where the
[older proxies](feature-proxy-tab.md) follow it.

## Location in the site

- Route: `/{user}/proxy`. The old route `/{user}/proxy-tdh` redirects there.
- Tab label: `Proxy`.
- The section shows only in builds with a chain gateway
  (`NEXT_PUBLIC_CHAIN_GATEWAY_URL`). Without one, the `Proxy` tab shows only
  on your own identity, with your older proxies alone.
- The network page [Proxy TDH](../../network/feature-proxy-tdh.md) explains
  what proxy TDH is.

## Manage your proxy TDH

Sign in with a wallet of your identity and turn off any active profile proxy.
Grant controls appear where network signing is enabled.
For a grant held by a particular wallet, connect that wallet.

- To grant to a particular person, open their `Proxy` tab and select
  `Grant proxy TDH`. Below 1024px, the form opens in a bottom sheet.
  At 1024px and wider, it opens below the grant card.
  Their handle is filled in and locked. Check your
  sending identity, then review the recipient's handle and network identity
  ID before signing. The latest block and the final record must agree. If
  the handle moves, start again from the correct profile.
  To grant to someone else or a wallet, use your own `Proxy` tab.
- Choose one of seven scopes. None is selected automatically. `Everything`
  covers all votes and ratings, including REP, NIC and wave REP.
- On your own tab, select `Grant proxy TDH` next to the introduction or
  below it when space is tight. Below 1024px, the form opens in a bottom
  sheet. At 1024px and wider, it opens below the introduction.
  Enter a handle or wallet address,
  choose what the grant covers, enter a whole amount within the limit shown
  and choose an end date.
  For a single wave or decision, supply its link or ID. The form allows 3 to
  366 days from the current network TDH day, leaving time for the day to
  change while you sign.
- To revoke a grant, follow the link to manage grants in your own `Proxy` tab.
  On a running grant, either side can choose `End a proxy` or
  `Change when a proxy ends`. Pick a date at least two TDH days ahead.
  Only the identity that granted it can extend it. Ratings already made stay
  with that identity.
- Select `Rate` on a grant you hold that covers ratings. Choose REP, NIC or
  wave REP as available. Enter a handle, a wallet linked to an identity or a wave. REP needs a category.
  Select `Check rating`, then enter the new total within the limits shown.
  Zero clears a rating made with this grant. Select `Review rating`.
  The rating uses the grantor's TDH. You pay the network fee.

Review the change and fee, then confirm in your wallet. If a network read
fails, the grant changes or your wallet needs more signatures, the site stops
before signing. After signing, the site checks the sender, permissions and
change again. If it can't verify them, it discards the signature without
submitting. Check the details again. The lists refresh as the transaction
enters a block and when it becomes final.

## What the tab shows

- An intro: "Proxy TDH lets other identities use your TDH for you. It lasts
  until its end date, and either side can end it sooner."
- Two lists. On your own identity they are `Proxy TDH you granted` and
  `Proxy TDH you hold`. On another identity they are
  `Proxy TDH <name> granted` and `Proxy TDH <name> holds`.
- Each row shows:
  - the amount in whole TDH, in the reader's locale, such as `12,000 TDH` in
    US English or `12.000 TDH` in German;
  - `to <holder>` or `from <grantor>`. A known handle links to its identity
    page. The link uses a heavier font than the surrounding text. Otherwise the row says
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

## How the tab finds proxy TDH

- The tab looks up the page's handle on the 6529 Network. It accepts a match
  only if the identity holds one of the profile's wallets. Otherwise the tab
  looks up the wallets directly. Both checks include the primary wallet even
  when the profile's wallet list omits it.
- At the latest block, the tab reads the proxy TDH the identity granted,
  the proxy TDH it holds and the proxy TDH each of its wallets holds.
  The tab checks each row against the identity or wallet it requested.
  While this tab is visible, the lists update when the Network adds or
  replaces a block. Grants can change again before the block is final.
  The tab reuses names for up to 30 seconds.
- The tab reads up to 20 pages of 500 entries per list. If a list exceeds the
  limit, the tab shows the length warning below in place of a partial list.
- The tab looks up the handles of up to 50 other identities. If a lookup
  fails, the lists still appear with a short ID such as `identity 0x1234…abcd`.

## States

- Loading: `Reading proxy TDH from the 6529 Network…`
- A failed read: `Couldn't read proxy TDH from the 6529 Network.` with
  `Try again`. It never shows an empty list in place of an error.
- A list longer than 20 pages:
  `This identity's proxy TDH lists are too long to show here.`, with no
  `Try again` and no automatic retry, since reading again won't change it.
  Other failed reads retry as the rest of the site's reads do.
- On your own page, if no identity matches, the tab shows
  `You have no identity on the 6529 Network yet, so there is no proxy TDH to show.`
  On another identity's page the message uses its name.
- Empty lists: `You haven't granted any proxy TDH.`,
  `No one has granted you proxy TDH.`, or the same with the identity's name.
- Only ended proxies: `None of it is active now.` above `Show ended (N)`.
