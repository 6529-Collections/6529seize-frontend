# Wave discovery

`/discover` shows `Worth Checking Out` first and `Active Votes` second.
The names and positions of both tabs stay the same when you switch views.
You can browse public Waves on both tabs without a wallet. To see a restricted
Wave, sign in with a profile that has access.

## Active Votes

Open `/discover?view=active-votes`, or select `View all` in the Active Votes
sidebar heading. The heading counts the waves open for voting that you can
view. The note below the heading explains that each Wave sets its own voting
rules. Select a Wave to check your eligibility and vote.

Below 640px, each row shows the Wave cover, name, voting status and one line
of its description. Score, Hot and the full REP total appear below the
description when available.

At 640px and above, the grid shows two cards per row. It fits three when
the grid has at least 1,088px of space after navigation and padding.
Each card shows the cover on the left, a single-line title and one line of
description. Score, Hot and REP wrap below the description as needed. The
card border brightens on hover.

Approval waves show the number of submissions open for voting. A muted zero
means there are no open submissions. Other waves show the earlier of the next
result and voting deadline. If neither has a date, the status reads
`Voting open`.

The Memes - Main Stage appears first whenever it has active voting. Remaining
waves with active leaderboard entries appear above waves with zero. Within
each group, the waves with the highest total Wave REP appear first.
Use `Load more` to browse additional results.

The list includes ongoing TDH and card-set TDH votes, even in Waves you have
not joined or pinned. Waves labeled `TDH + xTDH` count TDH alone. You won’t
see votes before they start or after they close, direct messages or
their subwaves. Each Wave sets its own voting requirements.

The list and count refresh every minute while the view is active.
If there are no results, you’ll see `No active TDH votes right now.`
If the request fails, select `Try again`.

## Worth Checking Out

Select `View all` beside `Worth Checking Out` in the sidebar to open
`/discover?view=recommendations&sort=QUALITY`. The
[Wave cards](feature-discover-cards.md) show recent activity and scores.

Signed-out visitors see `Active discussions`. When you use your own profile,
the list excludes Waves you follow and the heading reads
`Active discussions you are not yet following`. Choose `Newest` to see
`Newest waves` in either view.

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

Select a Wave to open its thread. To post or vote, sign in and check the
[participation rules](../flow-wave-participation.md) for that Wave.

## Navigation and search

Open `Discovery` from the web navigation, the app drawer, the bottom
navigation or the `Pages` results in the header search. In the profile’s
Waves feed, look for `Discover Waves` beside the heading on desktop or
below the description on smaller screens.

In the app, if you open `Discover Waves` from a profile’s Waves feed,
`Back` returns you to your reading position in the feed. You can change
tabs, sort or filters before going back. If you enter from the main
navigation or a direct link, the header shows the menu button.

To search across collections, use `Find a wave…` in the
[sidebar](../sidebars/feature-wave-list-navigation.md). Search results
include only Waves you can access.
