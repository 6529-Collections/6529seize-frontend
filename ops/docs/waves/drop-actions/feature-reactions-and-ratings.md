# Wave Drop Reactions and Rating Actions

## Overview

Posted full drops support two interaction paths:

- emoji reactions (quick react, picker, and reaction chips)
- clap rating (set value with `+` / `-`, then submit with clap)

Reactions and ratings saved on 6529.io update immediately. For ratings on the 6529 Network, the score changes when a block includes your vote.

## Location in the Site

- Public or group waves: `/waves/{waveId}`
- Direct messages: `/messages/{waveId}`
- Desktop hover action bar on full drops
- Touch drop action menu
- Reaction chips below full drop content

## Entry Points

- Submission and winner cards both support reactions and replies. On desktop, hover the card to reveal its action bar; on touch, long-press its content.
- Use quick-react buttons in the action bar/menu. Each button names its emoji in its accessible label and desktop tooltip, such as `React with Thumbs up`.
- On desktop, hover an action or reach it with keyboard focus to read its label beside the control. Labels stay within the viewport in notifications, My Stream, profiles, and wave threads. Moving away, scrolling, resizing, pressing Escape, or clicking dismisses them. Touch uses the drop action menu.
- Use `Add Reaction` / `Update Reaction` to open the emoji picker.
- Click or tap a reaction chip to toggle that same reaction.
- To see who reacted, open **Reactions** without changing your reaction.
  - With a keyboard, focus an enabled reaction chip and press `Down Arrow`.
  - With a mouse, hover over a chip and select `+N more` if it appears.
  - On a touchscreen, press and hold a chip.
- When rating is visible, set value with `+` / `-` and submit with clap.

## User Journey

1. Open a wave or direct-message thread and locate a posted full drop.
2. React with quick react, picker, or a reaction chip.
3. The app keeps one reaction per viewer per drop:
   - choosing a new emoji replaces your previous reaction
   - choosing your current emoji removes your reaction
4. Reaction chips show emoji + count. Desktop tooltip previews up to 3 profiles.
5. If more profiles reacted, **+N more** opens **Reactions**.
6. In **Reactions**, pick an emoji on the left and review profile rows on the right.
7. If rating controls are visible, adjust value with `+` / `-` and press clap.
8. For a rating on the 6529 Network, the clap button shows a spinner while you wait. You can clap again when the spinner clears.

## Common Scenarios

- Desktop and touch quick-react controls show up to three available emojis, ranked by local usage. If none can be displayed, one `:+1:` button appears; tapping that fallback sends a thumbs-up reaction.
- The emoji picker's **Frequently used** section and quick reactions share usage history. Emoji selections in the composer also contribute to that history. History stays in the current browser or app installation and does not sync between devices.
- On touch devices, the reaction picker keeps **Close** above the scrollable emoji list. Tap **Close** while the search keyboard is open to dismiss the picker in one step.
- Reactions added or removed by other people appear live while the wave or direct-message thread is open. Names in an open reaction tooltip or **Reactions** dialog refresh with the counts. Reopening details checks the current list without reloading the page.
- Viewers can react even when a wave's chat group does not permit them to post.
- Repeated clap taps in a short burst are merged into one rating request.
- Rating values are clamped to each drop's allowed min/max range.

## Edge Cases

- Temporary drops (`temp-*`) cannot be reacted to and do not show rating actions.
- Quick-react buttons and `Add Reaction` / `Update Reaction` are hidden while signed out, using a proxy role, or loading a profile. They require an authenticated session for your own profile.
- Reaction chips keep their counts visible in unavailable sessions, but cannot add, replace, or remove your reaction until your own profile is authenticated.
- For an authenticated own-profile session, reaction controls are disabled when chatting and reacting are disabled for the entire wave. A chat-group restriction alone does not disable reactions.
- Light placeholder drops do not render reaction or rating controls.
- Chat drops do not show clap rating controls.
- Memes-wave participatory drops hide clap rating controls.
- In the mobile action menu, rating controls are hidden for the drop author.
- On touch devices, long press opens reaction details instead of toggling the chip.
- If a reaction count reaches zero, that chip disappears.
- Profiles without a handle are shown as plain IDs (no profile link).

## Failure and Recovery

- If add/remove reaction receives a failure response, optimistic reaction state rolls back and the app refreshes the canonical drop state.
- If the API rejects the current session, the app starts one authentication recovery attempt for that session and temporarily disables reaction actions. The failed reaction is not automatically replayed; retry after authentication succeeds.
- If a reaction request times out or its response is lost to a network error, the app briefly checks the saved state. A saved reaction that matches your latest choice stays in place without an error or rollback. The app does not automatically retry the write.
- If the app cannot confirm your choice, it shows the latest state it could read and asks you to refresh and check before trying again. The original request may still have changed your reaction; repeating the same choice can undo that change.
- If 6529.io rejects a rating, the score returns to its previous value. If the 6529 Network refuses a vote, the score stays unchanged.
- Failures surface as toast errors; an unconfirmed timeout or network error shows a warning. Users stay in the same thread.
- If reaction names cannot load, the chip keeps its count. Close and reopen the tooltip or **Reactions** dialog to try loading the names again.

## Limitations / Notes

- This page covers thread drop action controls only.
- Standalone voting controls are documented in:
  - [Wave Drop Vote Slider](feature-vote-slider.md)
  - [Wave Drop Vote Summary and Modal](feature-vote-summary-and-modal.md)
- Rating controls are hidden in most unavailable states (for example: not logged in, no profile, proxy session, winner, voting not started/ended, or ineligible to vote).
- If rating is visible but the viewer has no available credit, clap stays visible in a disabled state with a tooltip.

### Language support

Reaction prompts, the default thumbs-up label and Drop controls such as `Copy link` and `Edit` follow your browser language. Other emoji names come from the emoji data. Missing translations appear in English.

## Related Pages

- [Wave Drop Actions Index](README.md)
- [Waves Index](../README.md)
- [Wave Drop Touch Menu](feature-touch-drop-menu.md)
- [Wave Drop Vote Slider](feature-vote-slider.md)
- [Wave Drop Vote Summary and Modal](feature-vote-summary-and-modal.md)
- [Wave Drop Open and Copy Links](feature-open-and-copy-links.md)
- [Docs Home](../../README.md)
