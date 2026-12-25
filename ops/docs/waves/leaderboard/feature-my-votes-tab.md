# Decision votes

Open **Votes** in the [wave’s tab row](../chat/feature-content-tabs.md) and
choose **My Votes** to change, explain or reset your votes. This list shows
active submissions where your vote is above or below zero. Past winners
leave the list, but the wave keeps their voting history.

## Where to find votes

Look for **Votes** in a rank wave at `/waves/{waveId}` or a rank-wave
direct message at `/messages/{waveId}`. The tab can remain available after
the [leaderboard](README.md) disappears.

Choose one of the three rounded tabs below the main tabs. On desktop,
mobile web and in the app, all three follow the selected decision,
including the original decision in an older wave.

- **My Votes** shows your votes. If you’re signed out, choose **Connect
  Wallet** below the message to connect your profile.
- **All votes** shows voter profiles, ranks and totals.
- **Activity** shows recorded vote changes.

You can read public **All votes** and **Activity** lists while signed out.
Their totals leave your available voting credit unchanged. Look below the
three tabs for notices about paused results. The leaderboard shows
[submission eligibility](feature-drop-states.md).

## Review and change your votes

1. In **My Votes**, find the submission by artwork, title or author. Each
   row shows your vote, the total, the voter count and the rank when
   available. If the list is empty, you see “You haven't voted on any
   submissions in this wave yet.”
2. Enter a new amount. **Save vote** appears inside the field when you
   change the value. Check the limit beside the vote. In a competition,
   correct any amount outside the range before saving. In older waves,
   the field can adjust your amount to the limit. Check the adjusted
   amount before you submit.
3. Choose **Save vote** or press **Enter**. The server checks your voting
   permissions and the amount. Wait for the save to finish before you
   edit again. **Save vote** disappears when you save or restore the
   previous amount.

Scroll to load more votes. If the next rows do not load automatically,
choose **Load more**. Rows stay visible while the list refreshes. Vote
fields load as their rows approach the screen.

### Signing and confirming a vote

In a wave on the 6529 Network, **Saving…** below the amount means the
request is in progress. A browser key can sign a vote if you gave it
permission and the fee is within its limit. Otherwise, check your
connected wallet for a signature request.

Open the drop to check its
[vote summary](../drop-actions/feature-vote-summary-and-modal.md).
If your vote has a dotted underline, hover over it or focus it with the
keyboard to read the status.

- **Waiting for a block** means the network has yet to include the vote.
- **In a block, not final yet** means the network included the vote
  but can still replace that block.
- **Final** means the network confirmed the vote.

Once the list catches up, the status disappears. If browser storage is
available, your confirmed vote can stay visible for up to ten minutes
while you wait. Use the same wallet and browser if you reload.

### Entering an amount

The field shows grouped numbers at rest and plain digits while you edit.
You can enter `۵۰`, `৫০` or `५०` for 50. If you paste a number, use the
group separators for your selected language. Totals, credit and limits
use that language’s number format.

You can leave the field empty or type a minus sign while editing. If you
move focus away while the field contains only `-`, the original amount
or nothing, the field restores the saved vote without sending a change.
If your vote or limit changes while you edit, the field returns to the
current values.

### Explaining a vote

Choose **Explain vote** beside a saved vote to open a public chat reply.
The draft begins with `Vote rationale (...)` and includes your vote total
at posting. If you changed the vote during this session and the change
differs from the total, the reply includes both numbers.

Review the reply and send it separately. Opening the draft leaves the
vote unchanged. You need a saved vote other than zero to explain it.
The button appears only if you can chat in the wave.

## Reset selected votes

1. On mobile, choose **Select** to show the checkboxes. Holding a card
   also enters selection mode and selects that card. Scrolling cancels
   the hold. On desktop, the checkboxes are already visible.
2. Check individual boxes or choose **Select all** beside the sort
   control. **Select all** covers only the rows already loaded. The
   selected count and **Reset votes** appear when you select a row.
3. Choose **Reset votes** and check the count. Cancel to leave the votes
   unchanged or confirm to set them to zero. The server checks your
   permissions and validates each reset.

The site resets one row at a time. On the 6529 Network, each reset needs
its own signature. While **Resetting votes...** shows progress, you cannot
edit votes, change selection, sort or start another reset.

On desktop or in mobile selection mode, click a row outside its controls
to select or clear it. Selecting text leaves the checkbox unchanged.
Use **Deselect all** to clear the selection. On mobile, **Done** also
clears the selection and exits selection mode. Clearing all rows hides
the count and reset button.

When voting closes, you can still open the drop from the artwork or
title, but you cannot select votes for reset.

## Sort your votes

The sort control shows the current order. Choose it to open a dropdown
on desktop. Below 1024px and in the app, the options open at the bottom
of the screen.

- **Your vote amount** starts with the highest signed value, including
  negative votes. This is the default. Among ties, the oldest
  allocation update comes first. If the times match, the artworks stay
  in a consistent order.
- **Leaderboard position** puts the highest rank first. Ties follow the
  leaderboard order. Unranked entries come last.
- **Last voted** puts your latest successful vote or change first.
  Automatic credit adjustments and unchanged saves do not count. Ties
  use a stable artwork order. Older records show times to the second.
  Entries with no known change time come last.

Sorting covers all eligible votes, including rows still to load. This
browser remembers the order for your connected profile and decision.
Changing the order clears the reset selection and returns to the first
page. Your votes stay unchanged. You can sort while loading or retrying.
After you save a vote, the list refreshes the loaded pages before it
loads more rows.

## Read vote totals and changes

In **All votes**, each row shows rank, avatar, name and signed amounts on
the left. The vote total and credit unit sit on the right.
In **Activity**, each row shows the voter, change, drop creator and time.
Below 768px, the change and creator
appear on separate lines under the voter, with an arrow beside the creator.
The time and **View drop in chat** stay on the first line.

Both lists have **Load more** below the rows.
While either list is open, it refreshes when the network reports a new block
or replaces a block. A vote in a completed block can still change. When the
list shows finalized votes, a recent vote can appear later. **Activity** shows
recorded changes. Several edits in the same block can appear as one change.

If the list changes while you load more rows, **Try again** starts at the
first page. A timeout can leave the previous list on screen with a warning.
If updates pause while you are offline, the list disappears until the site
can check your access again. **Load more** waits for any refresh to finish.

The lists use thin dividers between rows and show placeholders while
loading. **All votes** loads each profile as its row approaches the
screen. A placeholder stays until the
profile loads. With reduced motion, the placeholders stay still.

## Row layout and controls

Each **My Votes** row spans the wave’s content area. Choose the artwork or
title to open the drop, or focus either button and press **Enter** or
**Space**. Profile links and vote controls keep their own actions. The
media icon sits beside the title. The filled vote field is 46px high, includes
the credit unit and fills the space beside **Explain vote**. The button
has equal padding on both sides.

**Available in wave** appears when the wave supplies a numeric vote limit.
The controls wrap on narrow screens. Each tab shows a muted, left-aligned
message when its list is empty.

### On mobile web below 1024px and in the app

- The balance sits above the sort control. **Select** or **Done** sits
  on the right. Checkboxes appear during selection.
- The 64px frame preserves the artwork’s proportions. A 16px gap separates
  it from the title and author. The title and author each occupy one line
  and end in an ellipsis if needed. Opening the artwork shows the full work.
- Rank, total and voter count share a line below the artwork and author
  in 13px text. Each voter avatar has its own 24px by 44px profile link.
- The amount and **Explain vote** sit side by side. On narrow rows they
  fill the width. Inputs use 16px text. The keyboard includes a minus
  sign for negative votes. The range appears on focus or error. Server
  errors stay visible when you leave the field. A ring marks focus.
- **Save vote** and **Explain vote** use text buttons with 44px touch
  targets. **Select** and **Done** change color on hover. A tap restores
  their usual colors.
- In the app, if the keyboard covers the focused amount, the list scrolls
  far enough to reveal it. The last vote can also scroll above the
  keyboard. Mobile web uses the browser’s usual focus scrolling.

### On desktop

- The balance appears at the right of the toolbar, opposite the sort and
  selection controls.
- Artwork is 96px wide. Rank, total and voter count share one text size
  below the handle, aligned with the profile image. The range stays visible.
- Where space permits, artwork, title, author, stats and controls share
  one row. The controls align to the right. Even in narrow desktop windows,
  **Save vote** stays blue and **Explain vote** keeps its border. Both
  buttons change color on hover. Each is 36px high with a 44px target
  on touch devices.

Hovering over an unselected row lightens its charcoal background. The
title turns blue on hover or focus. Reduced motion keeps fades and removes
selection movement and scaling on save.

## Links to a decision

Use `tab=votes` with `voteTab=mine`, `voteTab=all` or `voteTab=activity`
to keep the selected view on reload or when you use Back and Forward.
Older `tab=voters` links open **All votes**.

You can also [vote from a drop](../drop-actions/feature-vote-slider.md).
Find other wave tools in the [docs index](../../README.md).

## If a list or vote fails

- If a list fails to load or refresh, choose **Try again**. In **My Votes**
  you can also change the sort order. Existing rows stay visible after a
  failed background refresh.
- **Preview unavailable** leaves your vote and controls visible. Choose
  **Try again** to reload the missing artwork and author details.
- **Profile unavailable** in **All votes** leaves the rank and total
  visible. **Try again** reloads that profile alone.
- If a notice asks you to reconnect your wallet, reconnect and try again.
  If a save fails, check the error and edit the same row to retry.
- If a reset fails, the site stops at that row and shows the error. Once
  the progress bar clears, retry the remaining selection. Votes already
  reset to zero leave the selection.
- If you cannot find the wave, see
  [wave navigation help](../troubleshooting-wave-navigation-and-posting.md).
