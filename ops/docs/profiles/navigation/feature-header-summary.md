# Profile header summary

## What the header shows

The profile header appears on profile routes under `/{user}` and shows:

- identity and profile metadata
- profile actions (edit, follow, direct message, artwork alerts)
- a **Website** link when a published profile website is available
- the level, TDH, Rep, NIC and follower count
- a `Following` count on your own signed-in profile
- artist activity entry when available

## Where to find the header

- `/{user}`
- `/{user}/brain`
- `/{user}/collected`
- `/{user}/subscriptions`
- `/{user}/proxy`

## Open a profile

- Open a profile URL directly.
- Open a profile link from another area.
- Switch profile tabs.

## Use the profile header

1. Open a profile route.
2. If needed, the route redirects to the canonical handle and keeps the tab and
   query context.
3. The header renders:
   - banner (image or gradient fallback)
   - profile picture (image or gradient fallback)
   - profile picture overlapping the lower banner edge, with the name and
     metadata on the content surface below the banner
   - desktop name spacing follows the picture's displayed width, so narrow
     portrait pictures do not leave an empty square-sized gap
   - display name, CIC icon and any artist and validator badges
   - classification and the month the identity joined 6529.io, when available
   - About text and a personal website link, when available. The website sits
     with the wallet and validator counts below the bio. A social icon identifies the
     website’s platform. Other websites show a globe.
     Neither the icon nor a signed profile proves who owns a linked account.
   - wallet and validator counts. Select a count to open **Wallets** or
     **Validators**. Both counts sit beside **Network history**. The Validators tab identifies which wallet runs the validators.
   - **Network history** opens the available onchain identity creation date and
     the date shown under **Validator on record since**. The latter can be
     earlier on the site than on a node that only sees currently named keys.
   - TDH, Rep and NIC appear together below the profile details. The latest gain sits under
     TDH, with its date when available. Rep and NIC each show how many people
     rated the identity. On narrow phones, TDH and Rep sit above NIC and
     Followers. Wider phones can fit all five figures in one row.
     From 768 to 1099 pixels wide, TDH, Rep, NIC and Followers share a row.
     On your profile, Following sits under Followers. The level and chart
     appear in a panel below the figures. From 1100 pixels wide, the level
     and chart sit beside the profile details.
   - the assigned level with the total TDH + Rep score on the right.
     The percentages above the bar show how much of that score comes
     from TDH and Rep. The length of the filled part shows progress to the
     next level. Mint and purple divide that part in the same proportions
     as the full score.
     Tap, hover over or focus the bar to see both amounts, their percentages
     and the total. Negative Rep reduces the score. When the score has no
     valid split, the progress bar uses a single neutral color and has no
     percentages or breakdown.
     Below the bar, the percentage complete sits beside the points needed
     for the next level. Tap, hover over or focus the underlined percentage
     to see the points earned and the full cost of the step.
     **Per level** shows the points needed for each step. **Total** shows
     the current score at the highlighted level and thresholds for other
     levels. The white number above the selected column shows its value
     in the active view.
     On screens narrower than 768 pixels, tap **Compare levels** at the
     bottom of the card or the level number to open the chart in a sheet.
     The sheet shows the selected level and the total needed to reach it
     above the chart. It starts at the next level. For example, a Level 134
     profile opens the sheet at Level 135. Drag across the chart or use the
     slider or plus and minus buttons to change the selection.
     Open **Points per level** to compare nearby steps and read the rules
     for level thresholds. **How levels work** opens separately.
     **Back to Level** selects the profile’s current level and keeps the
     chart view you chose. The button disappears at that level.
     **Close** returns to the profile.
     At 768 pixels and wider, the chart appears in the header. **Reset chart**
     restores the next step in **Per level**. Select **Compare levels** above
     the chart to start at the profile’s current level. Select the step below
     the chart to start at that step. Choose a level with the slider, the
     plus and minus buttons or a row. The information icon explains the chart view.
     Each row in **Points per level** shows the points needed for one step.
     Longer bars mean the step costs more. Mint marks the step from the
     profile’s current level to the next. A grey background marks the selected row.
     **Level thresholds** shows the total needed for the selected level,
     the increase from the previous level and how far the profile’s score
     is above or below the threshold. On phones these figures appear
     above the graph. A check mark means the profile reached that level.
     For the next level, the filled part of the bar shows progress.
     Mint and purple show the TDH
     and Rep shares when both are available.
     Tap, hover over or focus a row to see how its cost compares with a nearby
     step when available.
     From 768 pixels wide, the list and rules stay visible in the comparison.
     Open **How levels work** to learn how the two chart views differ.
     Press Escape to return to the summary. The ruler is hidden
     if the figures disagree or cannot be calculated exactly. The assigned
     level stays visible. The level does not show voting power, a rating
     allowance or time spent validating.
4. Select a figure to open its details.
   - `TDH` -> `/{user}/collected`
   - `NIC` and `Rep` -> `/{user}`
   - `Followers` -> opens the followers modal (no route change)
   - `Following` -> opens the identities you follow, on your own signed-in profile
5. If artist activity exists, a badge appears:
   - palette icon: active submissions only
   - trophy icon: winning artworks only
   - trophy icon plus blue dot: both
6. Click the artist badge to open Artist Activity:
   - active-only: opens `Active Submissions`
   - winners-only: opens `Winning Artworks`
   - both: opens `Active Submissions` first
7. Actions depend on viewer context:
   - On the 6529 Network, open your **Identity** tab and select **Edit your
     details**. The header editor stays hidden after the move to the network.
   - Where site editing is still open, sign in directly to your profile with a
     handle. Select **Edit** beside **Preferences** on desktop or **Edit profile**
     next to the profile picture on smaller screens.
   - To change your handle from any profile tab, select the pencil after
     your name and badges. If you have no handle, select **Claim a handle**.
   - Look for **Subscriptions** and the **Preferences** gear beside your
     picture. A long subscription status can move to the next line.
     **Preferences** opens privacy, direct message and notification settings.
   - Choose **Follow** to follow a profile. **Follow back** appears when that
     profile already follows you.
   - **Following** shows opposing arrows when you both follow each other.
     Hover over or focus the button to see **You follow each other**. Select
     **Following** to see the relationship and choose **Unfollow**.
   - **Profile actions → Artwork alerts** independently opts into new Main Stage
     artwork submissions by that artist; the menu shows On with a check mark when enabled.
     Signed-in viewers see it for profiles with an artist activity badge, or
     while alerts are already on so they can still be turned off.
     On desktop, opening Profile actions with a pointer leaves rows unselected;
     hovering uses a background highlight. Keyboard navigation shows a focus ring,
     and Escape closes the menu and returns focus to its button.
     See [Artist Artwork Alerts](../../notifications/feature-artist-artwork-alerts.md).
   - The profile's **More** button sits immediately to the right of Follow or Following.
   - **Direct Message** appears beside Follow or Following for another profile.
     On mobile web and in the app, its 36px icon button matches the More button.
     It opens **New message** with that person selected. Opening the composer
     creates no chat. See [Starting a chat](../../encrypted-messages.md#starting-a-chat).

The **Website** action opens the profile's published custom website. Its home
page can use a readable address such as `/{user}/studio`; the normal profile stays
at `/{user}`. To create or edit a website, open `/{user}/cms/builder`.

After first profile setup, the Identity tab's
[getting-started card](../tabs/feature-identity-tab.md#getting-started-after-profile-setup)
also offers a direct shortcut to add or edit an optional About statement.

## Common tasks

- Display name fallback order: `handle` -> `display` -> primary wallet -> route
  value.
- Where site editing is open, **Edit** beside **Preferences** opens a
  dialog with Profile cover, Profile picture, Profile name, Classification,
  and About statement together.
  Save and Cancel stay below the scrolling fields on short screens.
  The dialog uses compact dark controls, with name and classification alongside
  each other when space allows. Classification options overlay the content
  without moving the About statement. Empty upload controls show their upload
  icon; saved or selected profile pictures show their preview inside the
  `Upload image` area. Meme search stays above it, with no separate preview row.
  Gradient and Image choices align with the left edge of the cover controls.
  The Profile picture section shows Meme search immediately, separated from
  file upload with `or`. You can type while Memes load; loading and retry states
  remain available.
- Press `Escape` in the Classification options to close the list and return
  focus to Classification. Your profile editor stays open.
- If the profile name check fails, select `Retry` to check the same name
  again. Your draft stays in the editor.
- On smaller screens, the site editor opens from **Edit profile** below the banner.
  Choose a field in its icon menu to open that editor; use `Back` to return.
  These editors use the same compact field styling as desktop. The picture
  editor shows Meme search and file upload together, separated by `or`.
- About text stays read-only in the header. An empty About has no placeholder;
  add one through the profile editor. Clear the About editor and save to remove it.
- Long About text is clamped to six lines on mobile with `See more` /
  `See less` when it overflows; desktop stays expanded.
- Profile editing is hidden from visitors, signed-out users, and active proxies.
- The desktop editor keeps unsaved changes after a save error. If one field
  saves before another fails, retry saves only the remaining changes. Closing
  with unsaved desktop changes asks whether to discard them.
- Only the profile picture overlaps the banner. On phones, the actions
  sit below the banner.
- If you have an xTDH record, select **Download my xTDH record** above the
  tabs. When both notices appear, **Anything that needs you** comes first.
- In the app, the standard app header stays above the banner, retaining Search,
  Share page, and the usual Back or account-menu control. There is no separate
  profile Back overlay.
- On the web and Android, your **Subscriptions** button shows your status
  or next action beside the title when space allows. It wraps under the title
  on narrower screens. The iOS app hides the button and the
  Subscriptions tab.
  **Covered** means your subscription is funded. Select
  anywhere on the button, including the checkmark, to go to the subscription
  overview. It shows the last funded Meme and its date when available.
  On desktop, hover over the button or focus it with the keyboard to preview
  those details. On smaller screens, select **Minting settings** on the
  Subscriptions page to open the settings sheet.
- **Plan a top up**, **Running low · Top up** and **Action required · Top up**
  all open **Top up**. If one drop is still funded, you see **Running low**
  before **Action required**.
- **Choose drops** opens `Upcoming Drops`. **Set up** and **No current
  eligibility** open **Minting settings**.
- `Followers` opens a modal list; it does not navigate to a followers tab.
- `Following` shows the total number of identities you follow, including rows
  not yet loaded. The list loads when you open it and shows profile images,
  handles, levels, profile links, and follow/unfollow controls. Scroll down or
  choose `Load more` for more rows.
- Both lists use a dialog on desktop and a sheet on phones and in the app.
  Short lists fit their content with a modest minimum height; longer lists
  scroll inside a bounded panel.
- Unfollowing from the Following list removes that row and refreshes the total.
- On non-touch desktop devices, the artist badge shows a tooltip with activity
  counts.

## Special cases

- On a fresh page load, viewer-specific actions wait until the browser restores
  the signed-in session. The public profile summary remains available while
  owner actions, relationship actions, and moderation controls are loading.
- Quick stats links render only when the resolved route segment is route-safe
  (`a-z`, `A-Z`, `0-9`, `.`, `_`, `-`).
- If no banner image is set, the header uses a gradient banner.
- If banner colors are missing, random fallback colors are used.
- If both artist counts are `0` or missing, no artist badge is shown.
- If the identity is not a 6529 Network validator today, the validator badge
  and the `Validator on record since` line are hidden. See
  [Validator Badge](../../waves/drop-actions/feature-validator-badge.md).

## Troubleshooting

- If header-side fetches fail (About statement, profile-enabled date, followers
  count), the profile route still loads and missing header fields are omitted.
- Followers count falls back to `0` if the count request fails.
- The Followers dialog or mobile sheet says `No followers yet.` after a
  successful request confirms zero followers. Loading or failed list requests
  do not show this empty-state message.
- Following shows a loading indicator while its first request runs. A failed
  count request shows `Unavailable`, not `0`. Opening the list retries the count.
  If the list fails to load, choose `Retry`.
- If a later page fails, already loaded identities remain visible with `Retry`.
  An empty Following list says `You aren't following anyone yet.` only after a
  successful request.
- If the published website cannot be loaded, its header link is omitted; other
  profile actions remain available.
- **New message** shows encrypted-message eligibility and any chat creation
  errors after you open it from a profile.
- If profile header edits fail, users get a toast or inline error and can retry.
- A question mark means **Coverage unavailable**. If the service reports
  unknown coverage, select the button to open **Minting settings**. If the
  service fails to respond, the button opens the **Subscriptions** page.
- If the profile cannot be resolved, users see the shared not-found screen:
  - [Route Error and Not-Found Screens](../../shared/feature-route-error-and-not-found.md).

## Limits

- Followers count in the header is a load-time snapshot.
- Following is private to your own authenticated profile. It is hidden when
  signed out, viewing another profile, or acting through a profile proxy.
- Switching accounts or entering a proxy session closes the Following list.
- Some Following and empty Followers messages may appear in English.
- When you change a profile name, the availability result can appear in
  English even if you selected another language. If the check fails, use
  the retry button to check again without losing your draft.
- **Direct Message** requires a signed-in profile and a different recipient
  profile. Both profiles need a handle. The recipient also needs a primary
  wallet when encrypted messaging is disabled or you are acting through a
  profile proxy.
- Artist badge and modal tabs depend on loaded
  `active_main_stage_submission_ids` and `winner_main_stage_drop_ids`.
- `Edit profile`, `Preferences`, and owner subscription coverage are hidden
  while an active profile proxy is in use.

## Related pages

- [Profile Website Studio](../feature-profile-cms-builder.md)
- [Profiles Index](../README.md)
- [Profiles Navigation Index](README.md)
- [Profile Routes and Tab Visibility](feature-tabs.md)
- [Legacy Profile Route Redirects](feature-legacy-profile-route-redirects.md)
- [Profile Banner Editing](feature-banner-editing.md)
- [Profile Picture Editing](feature-profile-picture-editing.md)
- [Profile Identity Tab](../tabs/feature-identity-tab.md)
- [Profile Navigation Flow](flow-navigation.md)
- [Wave Drop Artist Preview Modal](../../waves/drop-actions/feature-artist-preview-modal.md)
- [Profile Troubleshooting](../troubleshooting/troubleshooting-routes-and-tabs.md)
