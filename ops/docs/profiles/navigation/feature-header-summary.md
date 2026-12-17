# Profile Header Summary

## Overview

The profile header appears on profile routes under `/{user}` and shows:

- identity and profile metadata
- profile actions (edit, follow, direct message, artwork alerts)
- a **Website** link when a published profile website is available
- a stats row (`TDH`, `NIC`, `Rep`, `Followers`)
- a `Following` count beside `Followers` on your own signed-in profile
- artist activity entry when available

## Location in the Site

- `/{user}`
- `/{user}/brain`
- `/{user}/collected`
- `/{user}/subscriptions`
- `/{user}/proxy`

## Entry Points

- Open a profile URL directly.
- Open a profile link from another area.
- Switch profile tabs.

## User Journey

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
   - **Network history** opens the available onchain identity creation date and
     the date shown under **Validator on record since**. The latter can be
     earlier on the site than on a node that only sees currently named keys.
   - the assigned level and TDH + REP. The colored bar shows each
     share of the score. A negative Rep reduces it, so that case shows
     amounts without percentages. **Per level** shows the points needed
     for each step. **Total** shows the current score at the highlighted
     level and thresholds for other levels. Both views use the same whole
     score shares when available. **Reset chart** restores the next step
     in **Per level**. Progress below the chart refers to that next step.
     Select a bar or use the arrows to see the exact cost and threshold.
     The white dot marks the selected level. Open **Compare levels** to
     compare individual steps below the stats.
     Press Escape to return to the summary. The ruler is hidden
     if the figures disagree or cannot be calculated exactly. The assigned
     level stays visible. The level does not show voting power, a rating
     allowance or time spent validating.
   - wallet and validator counts linking to their tabs. The Validators tab
     identifies which wallet runs the validators.
   - About panel (when an About statement exists)
   - stats row (`TDH`, `NIC`, `Rep`, `Followers`)
4. Use quick stats:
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
   - own profile with a handle and a confirmed direct session: desktop layouts
     show `Edit` beside `Preferences`, opening Profile cover, Profile picture,
     Profile name, Classification, and About statement together. The desktop editor loads when you select `Edit`. If it fails to open, select `Edit` again.
   - smaller layouts keep the circular `Edit profile` action, opening a field
     menu and then the selected editor; no active proxy can edit
   - `Preferences` remains a distinct owner action for privacy, direct-message,
     and notification settings; it sits in the right-side action area below the
     banner on desktop, remains an icon-only action beside `Edit profile` in the
     banner's top-right corner on smaller layouts, and sits to the
     right of the identity on smaller fine-pointer layouts
   - subscription coverage remains a separate status and navigation surface:
     a subtle row beneath Preferences on desktop layouts, and a full-width
     subtle row below the identity block on smaller layouts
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

## Common Scenarios

- Display name fallback order: `handle` -> `display` -> primary wallet -> route
  value.
- Owners use one `Edit` action beside `Preferences` on desktop. It opens a
  dialog with Profile cover, Profile picture, Profile name, Classification,
  and About statement together. Individual fields no longer have edit pencils.
  The dialog uses compact dark controls, with name and classification alongside
  each other when space allows. Classification options overlay the content
  without moving the About statement. Empty upload controls show their upload
  icon; saved or selected profile pictures show their preview inside the
  `Upload image` area. Meme search stays above it, with no separate preview row.
  Gradient and Image choices align with the left edge of the cover controls.
  The Profile picture section shows Meme search immediately, separated from
  file upload with `or`. You can type while Memes load; loading and retry states
  remain available.
- Smaller layouts keep the circular `Edit profile` button in the banner.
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
- Mobile profile banners retain their existing full-strength artwork and
  top-right owner controls. Desktop banners fade into the content surface at
  the bottom; only the profile picture crosses that boundary.
- In the app, the standard app header stays above the banner, retaining Search,
  Share page, and the usual Back or account-menu control. There is no separate
  profile Back overlay. Owner Edit profile and Preferences stay at the banner's
  top right, above the profile picture.
- The subscription status can link directly to the relevant settings,
  upcoming-drops, or top-up section. The complete status row is the link, with
  its label, current state, and contextual action kept inline when space allows.
  It remains a full-width contextual row on smaller layouts and can wrap when
  translated or dynamic content cannot fit.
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

## Edge Cases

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

## Failure and Recovery

- If header-side fetches fail (BIO statement, profile-enabled date, followers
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
- If subscription coverage cannot load, the header shows
  `Coverage unavailable`; owners can still open Subscriptions and recover there.
- If the profile cannot be resolved, users see the shared not-found screen:
  - [Route Error and Not-Found Screens](../../shared/feature-route-error-and-not-found.md).

## Limitations / Notes

- Followers count in the header is a load-time snapshot.
- Following is private to your own authenticated profile. It is hidden when
  signed out, viewing another profile, or acting through a profile proxy.
- Switching accounts or entering a proxy session closes the Following list.
- New Following and empty Followers copy falls back to English in locales
  without translations.
- **Direct Message** requires a signed-in profile and a different recipient
  profile. Both profiles need a handle. The recipient also needs a primary
  wallet when encrypted messaging is disabled or you are acting through a
  profile proxy.
- Artist badge and modal tabs depend on loaded
  `active_main_stage_submission_ids` and `winner_main_stage_drop_ids`.
- `Edit profile`, `Preferences`, and owner subscription coverage are hidden
  while an active profile proxy is in use.

## Related Pages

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
