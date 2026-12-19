# Proxy TDH

Parent: [Network Index](README.md)

## Overview

Proxy TDH lets another identity use your TDH for votes or ratings until
a date you choose. Either of you can end the proxy sooner.

When network signing is available, connect a wallet linked to your identity.
Select `Grant proxy TDH` at `/network/proxy-tdh` to choose who can use your TDH.
Open your Proxy tab to manage grants and ratings.

## Location in the site

- Route: `/network/proxy-tdh`
- Menu: `Network -> Proxy TDH`, after `TDH`.
- Every build has `/network/proxy-tdh`. The Proxy tab lists proxy TDH only
  where the site has a chain gateway (`NEXT_PUBLIC_CHAIN_GATEWAY_URL`).

## What the page says

- The picture shows how another identity can vote with your TDH.
  Wide screens show the two identities side by side. Narrow screens stack
  the boxes to keep the text legible. Screen readers announce one
  description of the diagram in either layout.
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
- When it ends: for a new proxy, choose a UTC end date 3 to 366 TDH days
  ahead. This leaves time for the TDH day to change while you sign. Either
  side can end the proxy sooner. If the proxy ends before it takes effect
  for votes, you get your voting power back at once. For an active voting
  proxy, you get it back after the next daily TDH update.
- Where to see it: open an identity page and select the
  [Proxy tab](../profiles/tabs/feature-proxy-tdh-tab.md). Proxy TDH comes first.

## Changing an end date

Choose a UTC date 2 to 366 TDH days ahead. Either side can shorten a
grant. Only the identity that granted it can extend it.

The network accepts an end date at least 2 TDH days ahead for a new proxy
or 1 day ahead for a change. The form adds a day to each minimum in case
the TDH day changes while you sign.
