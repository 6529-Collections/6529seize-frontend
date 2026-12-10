# Proxy TDH

Parent: [Network Index](README.md)

## Overview

`/network/proxy-tdh` explains proxy TDH on the 6529 Network. An identity lets
other identities use its TDH for votes or ratings until an end date, and
either side can end it sooner. The page opens with one picture, then five
short sections.

## Location in the Site

- Route: `/network/proxy-tdh`
- Menu: `Network -> Proxy TDH`, after the xTDH pages.

## What the Page Says

- The picture: your TDH goes, as proxy TDH with an amount and an end date,
  to another identity that votes with it for you. Either of you can end it at
  any time.
- Lead: "Proxy TDH lets other identities use your TDH for you. It lasts until
  a date the giver sets, and either side can end it sooner."
- What it is: the giver chooses who gets proxy TDH, how much, what it covers
  and until when. The TDH stays the giver's. The identity that holds it can
  use it only for what the giver chose, until that date.
- What it can cover: votes in wave decisions, REP, NIC and wave REP, or any
  mix of them. A proxy can cover every wave decision, or only some waves or
  decisions.
- When it starts: a proxy that covers votes starts after the next daily TDH
  update. A proxy for ratings only starts at once.
- When it ends: on its end date, a UTC day from 2 to 366 days ahead, or
  sooner if either side ends it. When a proxy for votes ends, the giver's
  votes count again after the next daily TDH update.
- Where to see it: first in the Proxy tab on each identity page.

## Related

- [Proxy TDH in the Proxy Tab](../profiles/tabs/feature-proxy-tdh-tab.md)
