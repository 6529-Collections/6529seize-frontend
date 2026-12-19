# Proxy TDH

Parent: [Network Index](README.md)

## Overview

`/network/proxy-tdh` explains proxy TDH on the 6529 Network. An identity lets
other identities use its TDH for votes or ratings until an end date, and
either side can end it sooner. The page opens with one picture, then five
short sections. When network signing is enabled, connect a wallet of your
own identity to use `Grant proxy TDH` here or follow the link to manage
grants and ratings in your Proxy tab.

## Location in the site

- Route: `/network/proxy-tdh`
- Menu: `Network -> Proxy TDH`, after `TDH`.
- Every build has `/network/proxy-tdh`. The Proxy tab lists proxy TDH only
  where the site has a chain gateway (`NEXT_PUBLIC_CHAIN_GATEWAY_URL`).

## What the page says

- The picture: you grant another identity proxy TDH, an amount of your TDH
  until an end date, that it votes with for you. Either of you can end it at
  any time.
  - From the `sm` breakpoint (640px) up, it's a drawing with the two
    identities side by side. On a narrower screen, the same boxes stack in
    page-sized text, so no label shrinks.
  - Screen readers hear the picture once, by its one name, on any screen.
- Lead: "Proxy TDH lets other identities use your TDH for you. It lasts until
  its end date, and either side can end it sooner."
- What it is: you choose who holds proxy TDH, how much, what it covers and
  until when. The TDH stays yours. The identity that holds it can use it
  only for what you chose, until that date.
- What it can cover: votes in wave decisions, REP, NIC and wave REP, or any
  mix of them. A proxy can cover every wave decision, or only some waves or
  decisions.
- When it starts: a proxy that covers votes starts after the next daily TDH
  update. A proxy for ratings only starts at once.
- For a new proxy, choose a UTC end date 3 to 366 TDH days ahead. This
  leaves time for the TDH day to change while you sign. Either side can
  end the proxy sooner. If the proxy ends before it takes effect for votes,
  you get your voting power back at once. For an active voting proxy, you
  get it back after the next daily TDH update.
- Where to see it: open an identity page and select the
  [Proxy tab](../profiles/tabs/feature-proxy-tdh-tab.md). Proxy TDH comes first.
