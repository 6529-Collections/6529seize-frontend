# Wave Leaderboard Drop Entry and Eligibility

## Overview

This page explains who can start a leaderboard submission and where the start
control appears.

Entry behavior differs by wave type:

- standard rank waves
- curation waves
- memes waves

## Location in the Site

- Wave thread route: `/waves/{waveId}`
- Legacy wave route: `/waves?wave={waveId}` redirects to `/waves/{waveId}` and
  keeps other query params
- Direct-message wave route: `/messages/{waveId}`
- Entry controls appear in leaderboard header, leaderboard empty states, meme
  tabs header, or curation `Drop Artwork` modal entry actions

## Entry Surfaces

- Open a wave and select `Leaderboard`.
- On phones, open `More wave actions` and choose `How to Submit` when submission
  is unavailable. A bottom sheet with an X close control shows the existing
  access details or Main Stage nomination guidance. Submission help is not
  repeated at the top of Leaderboard.
- Standard waves:
  - Header `Drop` is shown only when logged in and eligible.
  - On phones, Rank waves group the available `Drop` and `My submissions`
    actions above the view and sort controls.
  - Empty list shows `Drop` in the `No drops to show` card.
- Approval waves, including QUORUM:
  - On phones, `Approval rules` sits on the right beside the first status row.
    The footer shows the create action and `My submissions` independently
    when available. If neither is available, the footer is hidden.
  - All four status rows remain visible. Time-weighted scoring guidance and
    approval loading errors with their retry action remain above the footer.
  - Tablet and desktop layouts keep the actions in the toolbar.
  - In QUORUM, `Create Proposal` opens a tall sheet on phones and a dialog
    on larger screens. The current step and navigation stay visible as you
    scroll. The final step previews the proposal card and lets you expand
    its details. Close an edited form to choose `Keep editing` or
    `Discard changes`.
- Curation waves:
  - Eligible users can use header `Drop Art`.
  - On phones, the actions and `Filters` stay above the view and sort controls.
    The price fields open below those controls.
  - Empty curation lists can show `Drop`.
  - Both entry points open the curation `Drop Artwork` modal.
- Memes waves:
  - Chat and Leaderboard use the same Main Stage submission control in the top
    wave header, above the tabs. On web, use `Submit Work to The Memes` (or the
    compact `Submit Work` label) to open the artwork submission form.
  - If participation eligibility is missing, use `How to Submit` in that same
    header to open nomination guidance. Submission timing and limit restrictions
    also stay in the header.
  - The native app uses the icon-only equivalent in its top wave header in
    both views; select a lock to see the restriction reason or nomination help.
  - `My submissions` appears in the leaderboard toolbar when you have entries.
    Main Stage has no
    separate `Drop` button beside the leaderboard sort controls.

## User Journey

1. Open leaderboard content.
2. The app checks:
   - login
   - proxy mode
   - participation eligibility
   - submission window (`NOT_STARTED`, `ACTIVE`, `ENDED`)
   - per-user submission limits
   - active submissions in the selected decision; winning, withdrawn, and
     deleted submissions do not use capacity, and other decisions have separate
     limits
3. The app renders the wave-specific entry control.
4. If blocked, the UI uses one of these states:
   - hidden controls
   - restriction controls that reveal why submission is unavailable
   - empty-state restriction message
5. After a standard or Quorum submission is saved, a confirmation checks its
   decision entry directly. A confirmed entry offers **View my entry**.
6. On ordinary wave leaderboards, **My submissions** opens your active and
   winning entries in that wave without changing the leaderboard sort or filters.
   It appears as a text button beside the entry action in the toolbar. On
   leaderboards without price controls, the controls stay on one row when they
   fit. Otherwise, view controls and the selected sort occupy the first row,
   with **My submissions** on the left and the entry action on the right below.
   Curation leaderboards retain their price-control layout. The sort button
   shows the selected sort without a visible `Sort:` prefix.

## Common Scenarios

- Standard empty state can show disabled `Drop` with explicit messages, such as:
  - `Please log in to make submissions`
  - `Proxy users cannot make submissions`
  - `You don't have permission to submit in this wave`
  - `You have reached the maximum number of drops allowed`
  - `Submissions haven't started yet`
  - `Submission period has ended`
- Curation empty state shows `No curated drops yet` and can show restriction
  messaging.
- Curation entry opens a `Drop Artwork` modal with URL-only submission controls.
- When curation eligibility fails specifically on level requirement, the helper
  card can show:
  - `Curation wave submissions require at least Level 10.`
  - `Learn more about Network Levels` link
- Memes entry can show submit restriction states (for example `How to Submit`,
  `Submission Limit Reached`, or closed/open timing states). Select the
  restriction control to open the full explanation; the same explanation is
  available from keyboard focus and pointer hover. On The Memes Main Stage,
  `How to Submit` opens `Unlock submissions` with MemesNominee REP progress and
  a nomination action on desktop and in the native app header.
- Unavailable conversation-header submission actions show only a lock icon on
  desktop, tablet, and phone. Their details card retains the full reason,
  including opening or closing dates and submission limits. The Memes
  `How to Submit` helper keeps its desktop label.
- In ordinary Rank and Approve Chat headers, that details card also shows the
  submission access group and a `View submission rules` link to Settings. For a
  public group, the member count links to its criteria and members, and the
  criteria appear below the count in the card.
  The rules link preserves a decision selected before entering Chat, including
  when copied or opened in a new tab.
  Group and signing details use that decision or the current default.
  Loading and unavailable states keep the rules link usable.
  Hidden and direct-message groups show only `Private group`. These details
  appear on demand; restricted submissions do not add an access panel to chat.
- When the submission period or decision has ended, the lock remains and
  its card says `Submission period has ended`, with `Closed {date}` when the
  closing date is known. The submission group appears on one compact row above
  `View submission rules`. This explains closure without claiming that the
  viewer fails the group requirements; a public group does not reopen submissions.
  An early decision end uses the earlier closing date. If no closing date is
  available, the card omits the date. An already-open card updates when the
  submission deadline passes and catches up when the page becomes visible again.
- Available Memes desktop submit labels are responsive: compact desktop widths
  can show `Submit Work`, while extra-wide desktop shows
  `Submit Work to The Memes`.
- If voting has ended, `Leaderboard` is removed from available tabs, so
  leaderboard entry controls are no longer available.

## Edge Cases

- Curation header action label is `Drop Art` (not `Drop`) when shown.
- On narrow curation layouts, entry actions can collapse to icon-only controls.
- Eligible curation users can still have both header and empty-state entry
  controls, depending on current list state.
- Curation empty-state helper messaging appears only when the leaderboard list is
  empty; populated lists can hide restriction text.
- The curation helper link to Network Levels appears only for the Level 10
  restriction case.
- In non-empty leaderboards, blocked users may see no restriction text; the
  entry controls can simply be absent.
- Main Stage keeps its submission control in the top wave header when switching
  between Chat and Leaderboard on desktop, mobile web, and the native app.
  The control locks when your active entries reach the configured limit.
  Winning entries do not use an active slot.
  `My submissions` stays available to signed-in users on their own profile in
  the leaderboard toolbar when they have entries, including when they cannot
  currently submit. A confirmed empty lookup hides it; a failed lookup still
  allows retry.
- Memes desktop urgency/remaining badges are visible only on extra-wide desktop;
  compact desktop and app headers keep submit-state guidance behind the
  restriction icon or short label.
- Memes leaderboard empty state does not show a submit button; submission starts
  from the header/tabs controls.

## Failure and Recovery

- If entry is blocked, select or focus the restriction control to read the
  reason, then recover by logging in, disabling proxy mode, waiting for the
  submission window, or freeing submission capacity.
- If curation `Drop Artwork` modal closes accidentally, reopen from header
  `Drop Art` or empty-state `Drop`.
- If a create panel/modal opens but submit fails, retry from the same surface.
- If the artwork was saved but its decision entry cannot be confirmed, use
  **Check again** or **View artwork** before submitting another copy. **Check
  again** reads the saved entry; it does not submit another drop.
- **My submissions** is available on your own signed-in profile even when you
  cannot currently submit. Native decisions show it when you have entries,
  hide it after an empty lookup, and keep it available after a failed lookup
  for retry. Proxy mode hides this personal control.
- If wave timing or eligibility changed while viewing, refresh leaderboard to
  re-evaluate entry controls.

## Limitations / Notes

- This page owns entry gating, start controls and ordinary-wave submission recovery.
- The Memes keeps its specialized submission flow. Native decisions have
  their own [entry confirmation and My submissions](../competitions/feature-competitions.md).
- Full submit format and validation rules live in curation and memes submission
  pages.
- Restriction helper text is most explicit in empty states; populated lists can
  show fewer inline prompts.

## Related Pages

- [Wave Leaderboards Index](README.md)
- [Wave Leaderboard Drop States](feature-drop-states.md)
- [Wave Leaderboard Sort and Price Filters](feature-sort-and-group-filters.md)
- [Wave Content Tabs](../chat/feature-content-tabs.md)
- [Wave Curation URL Submissions](../composer/feature-curation-url-submissions.md)
- [Memes Submission Workflows](../memes/feature-memes-submission.md)
- [Docs Home](../../README.md)
