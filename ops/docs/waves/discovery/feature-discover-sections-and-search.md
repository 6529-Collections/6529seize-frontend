# Wave Discovery

## Overview

`/discover` shows `Worth Checking Out` first and `Active Votes` second.
The names and positions of both tabs stay the same when you switch views.
You can browse both tabs without a wallet. Wave visibility rules apply.

## Active Votes

Open `/discover?view=active-votes`, or select `View all` in the Active Votes
sidebar heading. The heading counts the waves open for voting that you can
view. Select a wave to check your eligibility and vote.

Below 640px, each row shows the wave cover, name, voting status and one line
of its description.
Each card shows Score, Hot and the full REP total below the description when
those values are available.

At 640px and above, each card shows the cover along the left edge, a single-line
title and a one-line description. Score, Hot and REP stay visible below the
description and wrap as needed. The card border brightens on hover.

Approval waves show the number of submissions open for voting. A muted zero
means there are no open submissions. Other waves show the earlier of the next
result and voting deadline. If neither has a date, the status reads
`Voting open`.

The Memes - Main Stage appears first whenever it has active voting. Remaining
waves with active leaderboard entries appear above waves with zero. Within
each group, the waves with the highest total Wave REP appear first.
Use `Load more` to browse additional results.

The list includes waves with ongoing TDH votes and card-set TDH votes, whether
or not you have joined or pinned the wave. Older `TDH + xTDH` waves are
included; they count TDH alone since xTDH was retired. Upcoming, ended, completed and unresolved-result waves are
excluded. DMs, subwaves of DMs and inaccessible waves are excluded, even when
you can read the DM parent. Visibility does not guarantee
that your profile meets a wave's voting rules.

Loading placeholders match the rows or cards. No-active-votes and request-failure
states are explicit. Select
`Try again` after a request failure. The count and list refresh periodically.

## Worth Checking Out

Open `/discover?view=recommendations&sort=QUALITY` from the sidebar's
`View all` link in the Worth Checking Out sidebar heading. Switching views preserves the
sort and score filter in the URL. Recommendations focus on waves outside the viewer's followed set.
Signed-out visitors see the heading `Active discussions`, without following
language. Signed-in personal views say `Active discussions you are not yet
following`. The Newest sort uses `Newest waves` for everyone.

Use Balanced, Quality, Hot, REP, Newest, or Latest Posts to choose the order.
On compact layouts, select the current sort button to open all six choices in a
bottom sheet. Selecting a choice closes the sheet. Escape, the close button, or
the backdrop closes it without changing the sort. Wider content areas show the
six choices inline.

Below 640px, tap the sliders beside the tabs to sort or select All, Score 50+,
Hot 60+, or REP 60+. A dot marks an active threshold when space is tight.
Choosing a threshold updates results immediately. Close the sheet to see them.
On wider screens, the thresholds appear in the sort row. Swipe or scroll the
row when it does not fit the available width. The
scrollbar is hidden, and dark edge fades indicate which side has more controls
offscreen. Use the edge arrows with a mouse, or swipe the row on touchscreens.
The fades and arrows disappear when all controls fit.
Arrow keys move focus to the selected threshold as the URL updates. Closing
the sheet returns focus to the sort button.
Newest and Latest Posts disable score thresholds and reset them to All.
Sort and threshold choices remain in the URL when switching between discovery
tabs. Use `Score formula` beside the tabs to open the score explanation.
On phones, tap the calculator beside the section heading. The icon has the
same accessible name and tooltip.
The score page keeps the originating Discover view, including its sort and
threshold. In the app, use Back in the header to return to that view. The page's
`Back to previous page` link provides the same return path on the web.

Selecting a wave opens its thread. Existing auth and access rules still apply
when interacting there.

## Navigation and Search

The `Discovery` destination remains available in web navigation, app drawer,
mobile navigation and header search Pages results. The Profile Waves Feed content header has a labeled `Discover Waves` link
with a compass, aligned right on desktop and below the description on smaller
screens. The sidebar uses each section’s `View all` link.

In the native app, opening `Discover Waves` from Profile Waves Feed shows a
header `Back` button that returns to the feed at its saved reading position.
Switching Discover tabs, sort, or score filters keeps this return path. Opening
Discovery directly or from main navigation keeps its usual menu control.

The sidebar's `Find a wave…` searches accessible waves across collections;
there is no new relevance algorithm or route-local search on `/discover`.

## Related Pages

- [Wave List Navigation](../sidebars/feature-wave-list-navigation.md)
- [Discover Cards](feature-discover-cards.md)
