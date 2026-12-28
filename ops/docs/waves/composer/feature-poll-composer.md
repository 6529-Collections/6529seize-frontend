# Create a Wave poll

## Overview

Eligible Wave administrators can attach a poll to a chat post. Enter a
question, at least two unique options and a future closing time.

If the Wave has moved to the 6529 Network, create the poll on 6529.io.
The Desktop app cannot create these polls. Choose 2–32 options and set
the poll to close 10 minutes to 30 days from now. Your connected wallet
signs the poll and pays a network fee. You may still pay the fee if the
network rejects the poll.

Chat polls are separate from Decisions and do not settle competition results.

## Location in the Site

- Wave thread composer: `/waves/{waveId}`
- The poll action appears only for eligible wave administrators in chat mode.
- Poll and Storm modes cannot be active together.

## User Journey

1. Open the composer actions and choose **Poll**.
2. Enter the poll question in the composer field labeled **Ask a poll
   question**.
3. Choose whether voters can select one option or more than one option.
4. Enter at least two unique options. Choose **Add option** to move to a
   new field. When you remove an option, focus moves to the next field or,
   if you removed the last option, to the previous field.
5. Set the closing time. You can limit responses to people who can post in
   the chat. **Anonymous poll** hides voters on 6529.io. On the 6529 Network,
   ballots remain public even if you choose this setting.
6. Choose **Post** and check that the poll appears in the Wave chat.

## Validation and Recovery

- Opening a poll keeps the required question field neutral. It shows **Add a
  poll question.** if the field loses focus while empty or if the other poll
  settings become valid and the missing question is the only remaining block.
  The message stays aligned directly below the question field.
- Empty option rows show **Enter at least 2 options.**
- Duplicate options, overlong options, and non-future closing times show a
  specific message next to the poll fields.
- Fixing the invalid field clears its message and restores the Post action
  when the rest of the composer is valid.
- To remove the draft, use the close button in the poll header. The toolbar
  hides **Poll** while the draft is open.

## Related Pages

- [Wave Composer Index](README.md)
- [First-Message Wave Guidelines](feature-first-message-guidelines.md)
- [Wave Chat Content Tabs](../chat/feature-content-tabs.md)
