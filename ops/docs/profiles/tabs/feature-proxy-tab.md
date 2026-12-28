# Profile Proxy Tab

## Overview

The `Proxy` tab at `/{user}/proxy` shows [proxy TDH](feature-proxy-tdh-tab.md)
first. On your own identity, `Older proxies` follows it: the proxies made on
6529.io before proxy TDH, in two sections, `Received proxies` and
`Granted proxies`.

From the identity freeze, proxy TDH replaces their REP and NIC actions. The
list then shows only the other actions, and a proxy left with none drops out.
With no older proxies left, `Older proxies` hides where proxy TDH shows above
it, and otherwise says `No proxies.`, so the section never leaves the tab
blank. An identity with no handle has none to show. The account menu's
`Proxy Profile` list drops a received proxy with only REP and NIC actions,
unless you are using it. `Assign Proxy`, `Add A Proxy`, credit rows and
credit editing below apply only before the freeze, since `Allocate Rep` and
`Allocate NIC` were the only types they offered.

`Received proxies` means profiles that let you act for them. `Granted proxies`
means profiles you let act for you. Each pair shares one card. The names at the
top link to their profiles. Each action has its own row.

Use this page to:

- review proxy actions and statuses
- assign a proxy target from your own profile
- create and manage proxy actions when your current session is allowed

## Location in the Site

- Route: `/{user}/proxy`
- Parent route: `/{user}`

## Entry Points

- Open `/{user}/proxy` directly.
- Open your profile and switch to the `Proxy` tab.
- Open a shared link to a profile proxy route.

## Visibility and Access Rules

- In builds with a chain gateway, every visitor sees the `Proxy` tab with its
  proxy TDH section. `Older proxies` shows only on your own identity:
  the same handle or consolidation key as your signed-in identity.
- Without a chain gateway, the `Proxy` tab is visible only on your own
  identity.
- `/{user}/proxy-tdh` redirects to `/{user}/proxy`.
- If you open `/{user}/proxy` while your signed-in profile session is still
  loading, the tab stays visible until the app finishes checking whether the
  opened profile is yours.
- If `/{user}/proxy` is opened in a context where the tab is hidden, profile tab
  routing replaces it with the first visible profile tab and keeps the current
  query string. For direct `/{user}/proxy` loads, that fallback happens only
  after the ownership check finishes.
- `Assign Proxy` and accept/reject/revoke/restore buttons are shown only in
  owner mode (your own profile and no active proxy session).
- Credit and end-time edit controls are shown only when your connected profile
  is the grantor for that relationship.

## User Journey

1. Open `/{user}/proxy`.
2. Use the list filter (`All`, `Received`, `Granted`) to scope the visible
   sections.
3. Review each relationship group:
   - grantor and receiver profiles
   - action rows with plain-text statuses, start time, end time, and, for credit-based
     actions, both `Credit` and `Spent`
4. In owner mode, click `Assign Proxy`:
   1. Search and select a profile owner target (`Search profile`).
   2. If that target already has a relationship, the existing relationship is
      reused.
   3. Choose an available action type.
   4. Configure credit (if required) and optional end time. On desktop this
      opens inline. Below 1024px it opens in a bottom sheet. Cancel, swiping
      the sheet down, or tapping outside returns to the action choices.
      The sheet stays open while saving.
      Choose the end-time unit in the sheet’s `Time Mode` view. Selecting a
      unit returns to the form and updates `Expires At`. The back arrow returns
      to the form with the current unit, and swiping down closes the whole sheet.
   5. Save and return to list view.

## Current Tab Behavior

### Switch into a received proxy

Open your account menu and select a profile under `Proxy Profile`. If your
wallet is disconnected, reconnect the wallet belonging to your signed-in
profile. The selected proxy resumes after reconnection and asks for a sign-in
signature. If your wallet uses an unsupported network, switch to a supported
network and select the profile again.

Your current profile stays signed in until the replacement sign-in succeeds.
Canceling the wallet prompt or a failed sign-in leaves your current selection
in place and shows an error. Select your own profile under `Proxy Profile` to
return to your primary profile; that switch also requires signing in.

### Relationship list

- Default list filter is `All`.
- `All`, `Received`, and `Granted` are visible tabs on phone, tablet, and desktop.
  The compact filters share one row with `Assign Proxy` when that button is
  available. The filters scroll sideways when space is limited.
  Use the arrow keys to switch tabs, or `Home` / `End` to select the first / last tab.
- Loading/empty states:
  - `Loading proxies...`
  - `No received proxies`
  - `No granted proxies`
- Only relationships with at least one action appear in the list.
- Outside owner mode, only currently active actions are shown. On the
  `Received` side, revoked actions are removed from the list.
- Within each relationship, pending actions appear first, accepted actions come
  next, and rejected or revoked actions come last. Actions keep their original
  order within each group.
- The `Start` value is rendered from the action's effective `start_time`, so it
  can differ from when the action record was originally created.
- Credit-based action rows show both the granted credit amount and a read-only
  `Spent` total.
- Current action creation UI supports these action types:
  - `Allocate Rep`
  - `Allocate NIC`
- A relationship can have at most one action per type; after a type exists, it
  is removed from the add-action choices.
- `Add A Proxy` appears on a relationship only when an addable action type is
  still available.

## Action Controls and Status

- On wide cards, the action name appears on the left, its statuses and details
  in the middle and its buttons on the right. On narrow cards, the buttons
  follow the details.
- Rejected and revoked actions have muted titles.
- Statuses read from grantor to receiver, separated by an arrow:
  - grantor side: `Granted` or `Revoked`
  - receiver side: `Pending`, `Accepted`, or `Rejected`
- `Granted` and `Accepted` use emerald text; `Pending` is amber, and `Rejected`
  and `Revoked` are red. `Accept` is a solid emerald button, to the right of any
  other action. `Reject` and `Revoke` have rose labels and borderless tinted
  fills. Their labels stay rose on hover and focus. `Restore` uses a neutral
  secondary button.
- Owner-side lifecycle controls:
  - grantor: `Revoke` and `Restore` (when revoked)
  - receiver: `Accept` and `Reject` (depends on current state)
- Grantors can edit:
  - credit amount (credit actions only)
  - end time (`No end time` toggle or specific end time)
- Credit and end-time editors open in the action row on desktop and in
  a bottom sheet below 1024px on mobile web and in the app. The sheet title is
  the action name. On phones, `Cancel` and `Update` share one row.
  `Cancel` returns to the action details without saving. The end-time unit
  opens in the sheet's `Time Mode` view and returns to the same draft.
- `Spent` is informational only, is shown for credit-based actions in both
  received and granted lists, and falls back to `0` when the API does not
  return a spent value.
- For `Allocate Rep` and `Allocate NIC`, save stays disabled until credit is
  greater than `0`.
- Proxy labels use English when a translation is unavailable. Expiry previews
  use the active app locale and the viewer’s time zone.

## Failure and Recovery

- Search requests do not run until at least `3` characters are entered.
- No matches in target search leaves the dropdown without selectable options.
- If wallet auth is rejected, create/update/acceptance actions do not submit.
- Create/update/acceptance request failures show toast errors and keep the form
  in place for retry.
- On first successful `Accept`, a guidance modal can appear for proxy profile
  switching. It can be dismissed and set to not show again.

## Limitations / Notes

- List filtering (`All`/`Received`/`Granted`) is local UI state and is not
  stored in the URL.
- Since identity editing paused for the move to the 6529 Network, `Assign Proxy`
  and `Add A Proxy` don't show: the only types they offered were `Allocate Rep`
  and `Allocate NIC`, which proxy TDH replaces.
- Query-string profile routing behavior is owned by profile navigation docs:
  [Profile Routes and Tab Visibility](../navigation/feature-tabs.md).

## Related Pages

- [Profiles Index](../README.md)
- [Profiles Tabs Index](README.md)
- [Profile Routes and Tab Visibility](../navigation/feature-tabs.md)
- [Profile Navigation Flow](../navigation/flow-navigation.md)
- [Profile Troubleshooting](../troubleshooting/troubleshooting-routes-and-tabs.md)
