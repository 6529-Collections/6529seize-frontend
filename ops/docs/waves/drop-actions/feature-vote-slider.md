# Wave drop vote slider and numeric input

## Overview

Drag the slider or type an amount to vote on a drop. Both controls edit the
same vote. You can switch between them without losing your amount, changing
the height of the voting panel or submitting a vote.

A decision uses its current voting budget. Other drops use their own allowed
range. The wave sets the unit, such as `TDH`, `Rep` or `Card Set TDH`.
Waves that used `XTDH` or `TDH + XTDH` now count and show `TDH`.

## Location in the Site

You can vote in a wave (`/waves/{waveId}`), in messages
(`/messages/{waveId}`) or on a drop opened from a thread
(`?drop={dropId}`).

## Entry Points

- On an open submission, select **Vote** to see or change your amount.
  **Vote for this artwork** opens in a dialog or a bottom sheet on a phone.
- On a leaderboard card or participation drop, select **Vote** for a first
  vote. To change it, select **Edit vote** or, in the Memes leaderboard
  grid, the button showing your amount, such as **You: 69 TDH**.
- In an artist’s active submissions or a participant’s decision entries,
  vote directly on the card. The controls show your saved amount or zero
  for a first vote.

## User Journey

1. Beside `Your vote`, choose `Slider` or `Numeric`.
2. Drag the handle, type a whole number or use the arrows beside the number.
3. Check the amount and unit on the button, for example `Vote +250 TDH`.
   Positive amounts use green, negative amounts use red and zero uses gray.
4. To add a public reply, select `Explain vote` and enter your text.
5. Select `Vote` to submit. Pressing `Enter` in the numeric field also
   submits the vote.

## Common Scenarios

### Read your decision budget

Each artwork card shows your budget below the slider or numeric field. The
full voting dialog and mobile sheet show the same amounts.

- `20,389 TDH left` tells you how much you can still spend. The unit matches
  the slider and the `Vote` button.
- `16,403 of 36,792 spent` shows how much of the total budget you’ve used.
  This group moves from the right to a second line when space is tight.

Screen readers announce `Remaining credits`, `Spent credits` and
`Available credits`. If an amount is missing, a dash takes its place.

### Explain a vote

You can add a public reply if the profile you’re voting with can chat in
the wave. This also applies when you vote by proxy in a decision.

Select `Explain vote` to open the field. The chat icon changes to an X.
Select `Explain vote` again to close it. Your draft stays in the field,
and you can submit the vote alone. If you prefer reduced motion, the field
opens and closes without the 200 millisecond transition.

- On a decision card, the field opens above `Explain vote` and `Vote`.
  The controls share a row when they fit. On narrow cards, `Vote` can move
  to the next line. Opening the field leaves the other cards at their own
  height.
- In a dialog or sheet, the field opens below `Explain vote`. The
  full-width `Vote` button stays below the field.
- The field starts at three rows on a card and four in a dialog or sheet.
  Scroll inside it to read a long draft or drag its corner to resize it.
  The note below the field reminds you that the reply is public.

Leave the field untouched to post the generated vote total. The reply
includes the change in your vote when it differs from the total. Decisions
show this text as a placeholder, so typing starts in an empty field.
Other voting dialogs fill in the text for you. The first edit turns on
the reply unless you’ve already chosen whether to include it.

### Adjust the amount

Dialogs, sheets and decision cards open in slider mode. Compact cards
outside decisions open in numeric mode and omit the reply option.

The slider uses a logarithmic scale. The track and handle share one
`Tab` stop. The handle shows a focus ring when you reach it by keyboard.
A screen reader can announce `Your vote amount` with its unit.

In numeric mode, the arrows and amount share a border. The field shows
keyboard focus and keeps the unit beside the amount. Compact cards use a
larger field and text on touch screens than on desktop.

- Click or tap an arrow once, or focus it and press `Enter` or `Space`,
  to change the amount by one.
- Hold an arrow to repeat every 100 milliseconds. The step grows from 1
  to 10 after two seconds, 100 after four and 1,000 after six. When the
  amount crosses ±69, ±420, ±6,529, ±42,069 or ±69,420, it stops at that
  value for an extra second. Release the arrow to stop.
- Dialogs and sheets also offer `-100%`, `-50%`, `+50%` and `+100%`.
  For a maximum vote of 80, `+50%` sets the amount to 40. Negative
  shortcuts appear only when the vote can be negative. Compact cards
  have arrows only.

## Edge Cases

- A range that allows both signs fills the slider on either side of zero.
  When both limits are zero, the handle rests in the center.
- Outside decisions, the numeric field limits the amount to the drop’s
  range. A decision requires a whole number within its current limits.
- Disconnecting your wallet hides the voting area on an artist’s cards.
  Outside decisions, check that you have a profile handle, you’re voting
  directly without a proxy and your group can vote. The voting period
  must be open and the drop must still be eligible.
- If you see `No credit`, the controls can still appear with a maximum
  of zero. Check the range before submitting.

## Failure and Recovery

- If you clear an edited reply, enter text or turn off `Explain vote`
  before voting. The field shows the error and announces it to screen readers.
- Canceling authentication leaves the controls open. If a decision vote
  fails, check the error and the refreshed limits before trying again.
  Your amount stays in the open form.
- A decision dialog closes after confirmation. Scores and rankings can
  continue updating. On a submission card, the vote updates in the list.
- Other dialogs can close while the vote is saving. If you see an error
  after the dialog closes, reopen it and enter your amount again. An
  immediate failure leaves the controls open.
- The public reply posts after the vote succeeds. If the reply fails, the
  vote stays saved. Retry the reply alone.

## Limitations / Notes

`My Votes` has separate controls for the amount, range and explanation of
a saved vote. For rating a drop in a thread, see
[Wave Drop Reactions and Rating Actions](feature-reactions-and-ratings.md).

## Related Pages

- [Wave Drop Actions Index](README.md)
- [Wave Drop Vote Summary and Modal](feature-vote-summary-and-modal.md)
- [Wave Drop Artist Preview Modal](feature-artist-preview-modal.md)
- [Wave Leaderboard Drop States](../leaderboard/feature-drop-states.md)
- [Waves Index](../README.md)
