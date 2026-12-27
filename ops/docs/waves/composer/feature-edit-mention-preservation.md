# Wave Drop Edit Mention Preservation

## Overview

When you open `Edit Message`, existing user and wave mentions are restored as
mention tokens instead of plain text. You can rewrite around mentions without
rebuilding them.

## Location in the Site

- Wave detail threads: `/waves/{waveId}`
- Direct-message wave threads: `/messages/{waveId}`
- Drop action menus where `Edit Message` is available

## Entry Points

- Open a drop action menu and select `Edit Message`.
- Edit is shown only for your own non-participatory drops.
- The wave's current description (pinned drop) can be edited by its author at
  any time, including after the normal five-minute edit window. If another drop
  replaces it as the pinned description, the previous drop uses the normal
  edit window again.
- Start from a drop that already contains `@[handle]`, `#[wave_name]`, or both.

## User Journey

1. Open edit mode for a drop.
2. The editor loads current content, restores mention tokens, and places the
   caret at the end.
3. Continue typing. Mention suggestion menus still work for new user and wave
   mentions.
4. On desktop, press `Enter` to save plain text. In a bulleted or numbered
   list, `Enter` adds an item. Press it on an empty item to leave the list.
   Use `Shift+Enter` to start a paragraph after a heading. You can also
   press `Tab` to reach **Cancel** and **Save** without leaving the edit.
5. On mobile web and in the app, use **Save**. Return does not save the edit.
6. Saving unchanged content closes the editor without sending a request.
   When you change the text, the editor stays open while the request runs.
   After the save succeeds, the editor closes and the drop shows `(edited)`.

## Common Scenarios

- Editing keeps [emoji shortcodes](feature-emoji-shortcodes.md), including
  custom emoji.
- You can save multiple edits while the drop remains within its edit window.
- Editing text keeps existing images and videos attached, including when you
  reopen the editor after saving. You do not need to reload the page between edits.

## Edge Cases

- Mentions split across editor text nodes are reconstructed into mention tokens.
- Reconstruction runs in repeated passes until stable (max 20 passes).
- Incomplete or malformed mention text stays plain text until corrected.
- `Enter` does not submit while mention menus are open; it confirms the
  selected suggestion first.
- On mobile web and app edit surfaces, `Enter` is consumed and does not submit.
- Blank-line placeholders are ignored in change detection, so placeholder-only
  differences do not trigger a save.
- For storm drops, only the currently active part content is updated.

## Failure and Recovery

- If mention reconstruction fails on a segment, the editor stays usable.
- If a save fails, your changes stay in the editor. Select **Save** again
  to retry or copy your text before leaving the Wave.
- If the backend rejects editing an ordinary drop after the time window, users see
  `This drop can no longer be edited. Drops can only be edited within 5 minutes of creation.`
- If a mention renders as plain text after save, reopen `Edit Message` and
  reinsert it using autocomplete.

## Limitations / Notes

- This behavior applies to editing existing drops, not the new-drop composer.
- Mention preservation applies to recognized user and wave mentions loaded into
  edit mode.
- Edit requests keep existing drop metadata and referenced NFTs unchanged.
- Edit mode does not provide NFT hashtag autocomplete for newly typed `$[...]`
  values.

## Related Pages

- [Wave Composer Index](README.md)
- [Waves Index](../README.md)
- [Wave Mentions](feature-wave-mentions.md)
- [Wave NFT Hashtag References](feature-nft-hashtag-references.md)
- [Wave Drop Composer Enter-Key Behavior](feature-enter-key-behavior.md)
- [Wave Drop Markdown Blank-Line Preservation](feature-markdown-blank-line-preservation.md)
- [Wave Drop Markdown Code Blocks](feature-markdown-code-blocks.md)
- [Wave Drop Composer Emoji Shortcodes](feature-emoji-shortcodes.md)
- [Wave Drop Content Display](../drop-actions/feature-content-display.md)
- [Docs Home](../../README.md)
