# Profile Subscriptions Tab

## Overview

The `Subscriptions` tab at `/{user}/subscriptions` separates the coverage answer from its supporting facts. On desktop the top zone contains the status, headline, brief message and owner actions. The quiet bottom zone contains Subscription balance, available mints, Forecast use and, when not already named by a deadline, Next unfunded. Desktop dates keep their original full-year format and UTC deadline times. The original coverage-card gradient is unchanged.

Owners see primary Top up for Action required and Running low. Covered and Plan a top up keep Top up quiet with a transparent outline. Not set up keeps its setup explanation and shows Set up, which opens Minting settings. Only No upcoming drops selected shows primary Choose drops first and secondary Top up second. Actions sit beside the message on desktop. Below 640px they follow Subscription balance and Forecast use at the bottom of the card; the two phone actions share a row. Visitors have no owner actions, and Loading shows skeletons without actions.

Facts use 14px labels and desktop values. Desktop facts wrap into compact inline rows. On phones, Subscription balance and Forecast use sit side by side, with 16px values just below their labels and N mints available below the balance without parentheses. They stack below 384px. The owner refresh sits beside the balance label on phones and at the end of the balance row on desktop. The Forecast use information button retains the shared projection tooltip. Learn more remains beside the Subscription minting heading. There is no Details, Review settings shortcut or second Top up action.

From 1024px, Subscription minting occupies the wider left column and Minting settings sits in the right column, with its three settings stacked. In that sidebar, setting labels are brighter, values and supporting details sit beneath them on the left, and owner switches sit on the right. The existing owner switches keep their selected-value labels. Delivery address uses the original short address format, with the full address available on hover, focus or tap. Below 1024px, Minting settings and Subscription History become two compact rows together after `Upcoming Drops`. The settings row summarizes the saved mode and edition preference. Below 768px, these rows have settings and clock icons beside their original titles. Settings and history open their full content in the shared mobile bottom sheet; settings uses the full-height sheet. Learn more opens the existing subscriptions guide. Inside settings, visitor settings use three columns from 768px and owner settings use two; phones stack the groups with dividers. Owner labels remain above their controls. History retains its compact pill tabs and original entries. Redeemed rows use the original shortened address format. Owners in every coverage state open Top up when needed.

[Profile Routes and Tab Visibility](../navigation/feature-tabs.md) explains when the tab appears and where links go when the tab is hidden.

## Compare automatic subscriptions on staging

Sign in directly with your wallet on the staging website and open your own profile with a handle. The comparison uses 50 ETH of test credit per wallet. The trial sends no ETH, delivers no cards and leaves your settings unchanged. **Live settings** takes you to your existing subscription. **Top up** transfers real ETH and cannot fund the trial.

Both plans run automatically. One set of controls quotes the same cards, dates and copies for each plan.

- **Collect the series** would require payment in advance for every selected copy. You cannot skip cards or cancel a series. The term ends without renewal. Series copies would replace matching Auto-mint requests. If you request three copies and prepay for two, one stays on Auto-mint.
- **Auto-mint** would charge for delivered copies. Your eligibility, seniority and the remaining supply determine what you receive. You can edit or skip before the cutoff. The comparison shows the maximum cost at the quoted price. It cannot save an Auto-mint order.

The initial quote covers one copy of each of the next 39 cards. It does not enroll you. Choose a preset or enter 1 to 999 copies per card. Use **Next 5**, **Next 39**, **1 year** or **1 epoch**. **Custom** offers an exact card count, the rest of a named season or 1 to 16 rolling seasons. When the current season has closed, you can choose the next named season. A rolling season lasts three months from the first eligible mint. A year covers four rolling seasons and an epoch covers sixteen. The epoch schedule sets the maximum card count.

The first eligible mint starts no earlier than 1 January 2027 at 15:40 UTC. A series covering at least 39 consecutive cards at confirmation would give each copy priority by the start of Phase 1 through the last card. Delivery still depends on successful settlement. Two copies of each of 38 cards cover only 38 cards. You would still prepay without added priority, even within your phase. A card can sell out before your turn. **Preview 39 cards** shows a new quote without confirming it.

Select **Review series** to check the wallet, dates, cutoff, quote expiry, total cost and remaining test balance. For example, five copies of each of 157 cards cost 51.25265 ETH at 0.06529 ETH per copy. That exceeds the test balance, so **Review cost only** shows the details without a confirmation button.

For a funded trial, check the acknowledgement and select **Confirm trial**. If the quote expires, review a fresh quote. If you lose the response, choose **Check trial status** before trying again. The receipt lasts up to 24 hours and can disappear sooner. Choose **Reset trial**, then **Clear test receipt** to remove only this record.

The trial compares prices and explains the proposed priority rule. It does not allocate cards. Earlier offline allocation examples gave every commitment priority.

## Location in the Site

- Route: `/{user}/subscriptions`
- Sections: coverage answer and `Subscription balance`, `Minting settings`, `Upcoming Drops`, `Subscription History`, and owner-only `Top up` (a desktop dialog or mobile bottom sheet)

## Entry Points

The iOS app hides the `Subscriptions` tab and subscription actions. Direct links return to the profile's Identity tab without opening subscription content. On the web and Android, the tab appears after the page loads.

- Open `/{user}/subscriptions` directly.
- Open a profile and choose the `Subscriptions` tab.
- On your own profile, the [Subscriptions button](../navigation/feature-header-summary.md#common-tasks) opens the overview when you see **Covered**. Select **Plan a top up**, **Running low · Top up** or **Action required · Top up** to open **Top up**. The icon and text open the same section. Below 1024px, select **Minting settings** on the Subscriptions page to open the settings sheet.
- On the web and Android, open a subscription top-up notification. It links to `Top up` (`/{user}/subscriptions#profile-subscriptions-top-up`). Once loaded, the dialog opens and focuses its heading in every owner coverage state, including Not set up and No upcoming drops selected, without scrolling the page behind it. On iOS, this link redirects to Identity.
- Use the subscription-awareness action on Home or a Meme card.
- Use `Learn more` on the right of the `Subscription minting` heading at any screen size to open `/about/subscriptions`.
- Links to `#profile-subscriptions-overview`, `#profile-subscriptions-settings`, `#profile-subscriptions-upcoming`, and `#profile-subscriptions-history` scroll to and focus their section heading on desktop. Below 1024px, settings and history links open the matching sheet and focus its heading instead. Resizing from desktop to a smaller screen does not open a sheet, even when its section is already in the URL. Closing a sheet clears its matching URL hash, and reconnecting effects does not reopen a dismissed sheet. Explicit deep links continue to open their section. Resizing to desktop closes an open sheet; tap the compact row to reopen it after returning to a smaller screen. On the web and Android, `#profile-subscriptions-top-up` opens and focuses the Top up dialog automatically for the owner.

## Common Scenarios

- Owner mode:
  - connected profile matches the viewed profile
  - no active proxy session
  - settings and upcoming-drop actions are enabled
  - `Top Up` is shown
- Read-only mode:
  - a non-owner context (for example viewing another profile)
  - saved settings and upcoming subscription choices are shown as read-only values
  - `Top Up` is hidden
- Active proxy session:
  - subscriptions content is not rendered

## User Journey

1. Open `/{user}/subscriptions`. The coverage card has two zones: the status, headline and owner actions above; balance, available mints and Forecast use below. Existing counts, funded dates and deadline boxes provide the explanation without a repeated sentence. At 24 funded drops, the headline is Next 24 drops funded. Positive counts below 24 and the supplied Funded through line keep their existing wording and date. When a selected forecast is fully funded and identifies no unfunded drop, the card says Covered, even if only one drop was selected. An identified shortfall with funded drops remaining is a calm reminder; the one-funded-drop state says Running low. Action required is red only when the immediate selected drop is not fully funded. Plan a top up is neutral, and Running low is amber. Visitors see factual headings and no owner instructions, deadlines or actions. Funded through appears when at least one drop is funded. When funding reaches the last drop of the 24-drop forecast with no unfunded drop, the balance may cover later drops, so the line reads Funded at least through, the Upcoming Drops boundary uses the same words, the profile header says at least through, and the compact home line says Next 24 drops funded. The profile header and coverage notification show one funded drop as Running low, like the card. When the API also reports how many drops the balance funds past the forecast (at the current mint price and current settings), the headline and the compact home line show that count as About N drops funded, or At least N drops funded when the count reached its 312-drop maximum, with the note At the current mint price and current subscription settings. This applies only when the count is larger than the forecast's funded drops; a balance that funds exactly the forecast, Manual mode and older API responses keep the existing wording. Stale coverage never shows it. A supplied top-up deadline keeps its highlighted background, bold full date/time and original Top up by wording ending in to receive The Memes #N. When the immediate drop is not covered, the owner's heading says Today's mint isn't covered only on its actual UTC mint day; otherwise it names The Memes #N. Partial coverage says isn't fully covered and the deadline names the remaining unfunded editions. Visitors see the funded edition count without the owner instruction. If no deadline is supplied, Next unfunded keeps the named Meme and full mint date; no unavailable-deadline sentence is added. The card cannot confirm mint results from balance alone; the forecast and settings can change after it is calculated. For an immediate shortfall on or after minting day, or when a supplied cutoff expires, the forecast is checked against the final subscription list before showing an alarm. A confirmed payment for all requested editions shows Subscription paid, keeps Top up optional, and preserves the funded-drop count as a last-forecast fact. Checking and failed payment reads stay neutral. Payment confirmation does not promise that the airdrop is complete. A passed authoritative cutoff with a verified unpaid immediate drop shows Deadline passed in grey, the named uncovered Meme and the exact cutoff in the highlighted box. View history opens Subscription History; Top up for future drops remains a separate quiet action. Payment is checked again when the cutoff passes, and an already-paid subscription takes priority over the expired-cutoff warning. A future authoritative cutoff keeps its actionable forecast while payment is checked. An expired later cutoff keeps funded counts and the next unfunded Meme/date, with factual Top-up deadline wording and optional Top up for future drops.
2. Read Subscription balance, available mints and Forecast use in the quiet facts zone. Desktop keeps each fact inline in 14px text. Phones place the two facts side by side, with 14px labels above 16px values and `N mints available` below the balance without parentheses. They stack below 384px. Summary dates keep their original full-year format, and deadlines retain their UTC time. Next unfunded remains in the facts only when no deadline line already names that drop. The Forecast use information button retains its existing projection note. Hover, focus or tap opens the shared tooltip; Escape or tapping elsewhere dismisses it. The settings and upcoming-drop facts remain in their own sections.
3. Select **Top up** beside the message on desktop or below it on your phone. The button opens a dialog on desktop and a bottom sheet on phones. Visitors cannot open it.
   - Choose **Recommended**, **Minimum for next drop**, **1 Card**, **Remaining SZN**, **Remaining Year**, **Remaining Epoch** or **Other**. The first two options appear when the forecast supplies them. They show how many drops the payment would fund. For **Other**, enter a card count to see the ETH amount.
   - Select **Show Deep Time Subscriptions** for **Remaining Period**, **Remaining Era** and **Remaining Eon**. Select **Hide Deep Time Subscriptions** to hide them again.
   - If you see **Connect Wallet**, the line below it previews the next step. Connect your wallet, then check the amount and recipient. Select **Top up** and confirm in your wallet.
   - For a suggested amount, the page checks the card count and mint price before you pay. If the prices differ, the error shows both prices. If the amount does not match the card count, refresh and try again. Neither error sends ETH.
   - Close the dialog with **Close**, Escape or a tap outside it. Focus returns to **Top up**. Opening it again restores your selection and any card count you entered.
4. Use `Upcoming Drops` to review the first three drops and change individual selections or quantities. From 640px, `Show More` reveals the remaining rows inline. On phones it opens the full list in the shared bottom sheet; Close, Escape or Show Less returns to the three-row preview and restores focus. Below 768px, mobile web and the native app share a 48px leading column: artwork for Minting Today, or a short month above the day inside a thin border when artwork is absent. Rows show the name first and the weekday and season beneath it, without repeating the month and day. Tap, hover or focus the date column to read the full date, including its year. Minting Today keeps its existing label and tooltip. Controls sit beside the name; owner controls move below the metadata when the row is too narrow. Names wrap as needed. Visitor status stacks above the quantity. Show More and Show Less use full-width disclosure rows at these widths. Each Meme title links to its `/the-memes/{id}` page, including before minting, with keyboard focus and the tab's existing link styling. Unpublished cards open the upcoming-card view and stay out of search indexing until publication. On mint days, the row uses the matching minted thumbnail or, before indexing, a Main Stage winner explicitly mapped to that Meme number. Winner artwork uses a small resized image or preview. Unmatched, unavailable or failed artwork leaves no image slot; below 768px the date column appears instead. Artwork data is requested only when a Minting Today row is present, reusing the shared cache; title links do not prefetch Meme pages. Visitors keep static quantity and subscription status. One amber boundary follows the last funded drop, using the existing Funded through wording. If no funded-through point is supplied, Next unfunded appears before the next unfunded drop instead. Every row shows its own season beside the date or Minting Today, including rows revealed by Show More. The boundary appears when its row is visible, including in the three-row preview. Minting Today rows stay locked; focus, tap, or hover the label for the explanation. Below 768px, a More button expands the supplied Phase, Subscription Position, Airdrop Address and Subscription Count below the row. More and details span the text grid below both lines on mobile web and in the native app. Owners also see the existing No changes allowed on minting day explanation under disabled controls; the tooltip remains. Desktop keeps those details visible below the title; the tooltip only explains the mint-day lock.
5. Use Minting settings beside the coverage panel from 1024px. Below that width, tap its compact row after `Upcoming Drops` to open the shared, settings sheet. Mode, Edition Preference and Delivery address remain in a column, with their original values, plain UTC update date and eligibility. Owner switches retain their original emerald design; Manual or Automatic and One edition or All eligible still follow their saved state. Loading uses skeleton controls, and failed reads show Unavailable without editable values. Pending updates retain their disabled controls and existing authentication, save, success/error feedback and refresh behavior. Visitors see static values. The original edition explanation remains owner-only in the shared information tooltip beside its value; the mode explanation stays below `Upcoming Drops`. The shortened wallet address retains its full accessible name and hover, focus or tap tooltip. Direct settings links focus the section or sheet heading. Close, Escape or the shared dimmed backdrop dismisses the sheet and restores focus to its row.
6. Open `Subscription History`: it is inline on desktop, or a compact row below Minting settings on screens below 1024px. In its sheet or section, choose Redeemed Subscriptions, Log History, or Top Up History. The selected pill is light; inactive pills are transparent with subtle outlines and a faint fill on hover. The labels have no counts. Pills stay on one horizontally scrollable row on narrow screens. One history view is shown at a time, retaining its original entry text, dates, addresses, transaction links, empty state and independent pagination. Phone redeemed rows place the title and Etherscan link first, address and time second, and Balance after redemption third. Top-up rows keep amount and transaction link first, then sender and time. Time has no separate bordered footer row.

## Current Behavior

- Settings use compact inline controls on the same subtle dark surface as Upcoming Drops, with the full address available in its tooltip. Upcoming Drops keeps the original mode explanation below its heading for the owner only. Minting Today has a primary-blue label and a dot that pings unless reduced motion is enabled. All rows share one panel with no nested row boxes. Later rows have no decorative dots. Today's artwork appears beside the label when the existing latest-Meme data matches its token and contract; missing, mismatched or failed artwork leaves the row usable without an image. The panel has vertical padding around the rows and footer, with subtle horizontal dividers between rows. From 768px, dates are emphasized above quieter Meme titles, including Minting Today, whose blue label takes the date's place. Its uncropped artwork is 80 × 113 from 768px and 48 × 68 below that width. Below 768px, artwork or the bordered month/day column sits beside the text, with the Meme name above the weekday and season. The owner quantity picker and switch stay paired beside the name when there is room, or below the metadata on narrower rows. Visitor status stacks above the quantity. More expands the original mint-day allocation details below the row; desktop keeps them visible. Below 768px, Show More and Show Less use a full-width footer row with a label on the left and chevron on the right; desktop keeps its centered control. Visitors see non-interactive `Subscribed` or `Not subscribed` text instead of disabled drop switches, and plain selected / eligible quantities without chip backgrounds or dropdown arrows. Owners keep the existing editable switches, quantity pickers and mint-day locks.

- Top up uses fully clickable compact cards, with small radio selectors at left, original labels and counts in the middle, and ETH amounts on the right. Blue radio and selected-row colors transition smoothly while rows stay in place; reduced motion disables the transitions. Other has a distinct bordered count input and ETH preview. Both presentations retain current funding projections. Stale projections or projections whose authoritative cutoff has passed are omitted; the generic card-count choices remain available. The button below the choices opens the wallet picker or requests a top-up. The recipient address appears below the payment button. During a transaction, the existing transaction-status dialog replaces the amount-picker dialog. Dismissing success or error returns to the amount picker.
- The profile header and coverage notifications count consecutive fully funded drops, starting with your next selected drop.
  - **Covered** means 7 or more drops are funded.
  - **Plan a top up** means 4 to 6 drops are funded.
  - **Running low** means 1 to 3 drops are funded.
  - **Action required** means the next selected drop needs more funding.
- The Subscription minting card uses the selected forecast to explain those numbers. It says `Covered` when at least one selected drop is funded and no unfunded drop is identified. One funded drop before an identified shortfall says `Running low`. Every loaded state has an explanation, and only a real immediate selected shortfall gets red owner emphasis. States that offer funding actions retain owner top-up controls, including optional future top-ups. Owners in Not set up see Set up instead of Top up.
- Non-runway states distinguish profiles that are `Not set up`, have `No current eligibility`, have `No upcoming drops selected` in Manual mode, or cannot currently be forecast.
- `Automatic` mode does not expire when the balance runs out. The forecast says what the current balance funds; it does not claim that the mode itself runs until a date.
- The subscription balance pays only for subscription airdrops, used automatically in the phase the subscriber is eligible for. It cannot pay for a card minted manually on the minting page, and it is not refunded; About > Subscription Minting says this in the Fill Balance step.
- `mint capacity` is the raw floor of balance divided by the subscription mint price. `Forecast use` is the capacity allocated within the current intended drop horizon.
- Coverage uses fully funded intended drops, not raw card credits, because eligibility, all-editions settings, manual choices, and opt-outs can change consumption per drop.
- `Mode` is editable in Minting settings. Its original UTC last-update timestamp follows the saved value, without "since".
- Owners use the original shared `Mode` and `Edition Preference` switches, with the selected value below each label and a native keyboard-focus indicator. The original accessible names are Automatic subscription mode and All eligible editions. The authentication, save payloads, success/error feedback and refresh behavior remain unchanged. A failed or rejected update retains the saved value. `Edition Preference` shows `Eligibility xN` when card 4 or a later card is next. During the season opening it shows the remaining cards 1–3 using previous-season sets, alongside the estimate for card 4 onward. A dash marks the estimate while this season's first card and its holdings are still being indexed. The owner explanation remains in the info icon beside the selected edition (hover, focus or tap). The selected edition and eligibility share a line when space permits. Automatic is emerald with a dot. Manual and both edition values are neutral.
- `Top up`:
  - sends ETH to the configured subscriptions address on the configured chain
  - uses exact backend-provided ETH for recommended and minimum options, including partially funded next drops
  - refreshes coverage and the existing subscription data after confirmation
  - is available on web and Android
  - shows modal states for wallet confirm, pending confirmation, success, and error
  - can show `View Tx` while pending or after success
  - keeps wallet-confirm and pending states open while work is in progress; success and error states can be dismissed with the close control, backdrop, or Escape
  - keeps long transaction errors contained in a keyboard-focusable, scrollable status panel
- `Upcoming Drops`:
  - one amber `Funded through` boundary follows the supplied last funded drop; with no funded-through point, `Next unfunded` precedes the supplied next unfunded drop instead. There are no repeated row tags or additional Top up links; stale coverage does not mark rows
  - shows first 3 rows by default; `Show More` expands the list
  - desktop rows lead with the UTC date, retaining the abbreviated weekday and month plus the year, or `Minting Today` with its existing tooltip
  - below 768px, web and native rows show the name first, with a bordered month/day box and the weekday and season beneath the name. The column reveals the full date on hover, focus or tap. Minting Today retains its artwork, label and tooltip
  - every row shows its season beside the date or `Minting Today`, including rows revealed by `Show More`; the section heading has no season label
  - on desktop the Meme number remains smaller below the date
  - first row can show phase metadata (phase, position, airdrop address, subscribed count)
  - a subscribed first row shows `No subscription allocation` once distribution is published and the finalized subscription list has no record for that profile; a phase-less finalized record remains pending, and no message appears for unsubscribed rows, unpublished distribution, or failed lookups
  - phase and publication details refresh once per minute while the tab is visible
  - on the final mint day of a season, the list includes the next season. Until the closing card is indexed, cards 1–3 of the next season show an estimate based on your sets so far. Card 4 onward shows a dash. Minting settings keep a single eligibility count until card 1 is next
  - subscribed rows without a separate eligibility badge show selected quantity / current eligibility, such as `2 / 2`. During the season opening, cards 1–3 show the previous-season eligibility beside the card title. Later cards show `Estimated airdrop` beside the title and label the quantity `Requested`. If the saved request exceeds the estimate, the row explains how many of the requested editions the estimate covers
  - the estimate uses complete sets of the current season's released, indexed cards. It updates when holdings are refreshed and is pending until the first card's holdings are indexed. If card 4 is next and holdings for card 3 are still updating, you see an estimate until they are ready
  - the quantity selector offers values from 1 through current eligibility. During rollover, a higher card-specific estimate raises the limit and allows opt-in for that card. At a limit of zero, the quantity selector and opt-in are disabled
  - in Automatic mode, choosing `One edition` sets open automatic drops to one copy each. Switching back to `All eligible` updates those drops to match each card's eligibility as balances refresh. Both settings keep manual quantities, opt-outs and closed drops unchanged
  - choosing a quantity saves a manual override for that card, including later future cards; automatic eligibility updates never overwrite it
  - if you request 7 editions and eligibility falls to 5, you and visitors see `Requested 7 / 5` while the card is open. Rows with an eligibility badge show `Requested 7` beside the badge. Choose 5 to save a lower request. You can also choose 1 when that is the only eligible quantity. If you keep 7 and eligibility recovers before the cutoff, the request still covers 7 editions. On mint day the row shows your assigned quantity once you have a phase and position. Until then, the confirmed eligibility limit caps the quantity shown
  - the funding forecast uses each card's estimated eligibility. If you expect 10 editions of card 3 and 5 of card 4, a balance for 15 editions covers both. Until card 4 has an estimate, the forecast uses the next drop's eligibility
  - if the server rejects an edit because eligibility fell, the page refreshes the quantity options, funding forecast and suggested top-ups. Your saved request stays the same. If the refresh fails, select `Retry`. You can edit quantities again once the page reloads your settings and drop list
  - final quantities are capped by eligibility and available balance; refreshing upcoming quantities does not change historical finalized allocations
- `Subscription History`:
  - `Redeemed` (the list keeps its full `Redeemed Subscriptions` heading)
  - `Log History`
  - `Top Up History`
  - Redeemed rows keep the original entry text, quantity, shortened airdrop address, balance after redemption, date and transaction link. The quantity is a blue badge and rows have subtle dividers. Below 768px, Balance after redemption starts on its own row after the airdrop address; the date and circular Etherscan link share a separate footer with a faint divider. Wider screens place the date and link to the right. Log History keeps all original event text, additional information and dates, with neutral decorative dots, clearer text hierarchy and matching row dividers. Top Up History keeps the amount, ETH icon, full sender address, date and transaction link, with a green amount, the sender below and the same mobile footer. Etherscan links use the shared body-portal tooltip and standard tooltip styles on hover or keyboard focus, retaining the same transaction destination and new-tab behavior.
  - from 1024px, a separate heading and compact pills stay inline. Below that width, the Subscription History row at the bottom opens a shared bottom sheet
  - the selected history and each page number are preserved when the sheet closes and reopens, data refreshes, or the window resizes. Close, Escape or the backdrop dismisses the sheet and returns focus to its row
  - Redeemed Subscriptions loads first; Log History and Top Up History load when selected. Recently loaded pages are reused when switching histories, and each history keeps its own page number
  - after a confirmed transaction or balance refresh, the selected history refreshes immediately; other cached histories refresh when selected
  - pagination when a history has more than 10 rows
  - changing page returns to the history heading and focuses the active list after the requested page finishes loading, including cached pages. The selected history stays active. Background refreshes do not move the viewport; changing history tabs or profiles cancels a pending pagination scroll.

## Consolidation Changes

When wallet groups merge, their subscription balances are added, including any existing destination balance once. The merged mode is `Automatic` if any source or the destination had it enabled. `All eligible` is retained if any source or the destination selected it, including a preference saved in `Manual` mode; otherwise the preference is `One edition`.

For overlapping upcoming subscriptions to the same Meme Card:

- The merged group is subscribed if either active row was subscribed.
- A subscribed manual quantity takes precedence over automatic quantities, even when smaller. For example, manual 2 and automatic 8 merge to manual 2, even if the merged group uses `Automatic` / `All eligible`.
- If several subscribed manual requests conflict, the largest manual request is kept. With automatic requests only, the largest subscribed quantity is kept and remains eligible for automatic updates.
- The earliest priority timestamp among subscribed rows is kept. An unsubscribed row does not override an active request.

Distinct upcoming subscriptions, logs, and redeemed history move to the merged group. Finalized allocations remain separate: distinct allocations move with their existing delivery and allocation details; conflicting allocations for the same card stay under their old group for manual reconciliation. They are not automatically combined or discarded.

On a split, subscriptions follow the resulting group with the highest TDH; they are not divided between the resulting groups. This can differ from the group that [keeps the existing profile](../about/feature-primary-address-reference-table.md#profile-retention-when-a-consolidation-splits).

A failed subscription-group move rolls back that group's changes, preventing a partly moved group. These rules apply when affected consolidations are processed; they do not automatically recover rows stranded by earlier failures.

## Failure and Recovery

- Balance, airdrop-address, upcoming-drop, and history content use stable loading indicators until their requests finish; empty messages are not shown while those sections are still loading.
- If a subscription read fails, a warning identifies that some data could not be refreshed. Retry fetches the subscription data again. Missing balance, settings, airdrop-address and upcoming-drop data show Unavailable after a failed request, rather than a zero balance, an empty list or an indefinite loading label. A successfully loaded zero balance or empty list keeps its normal display.
- A failed coverage refresh keeps the last known forecast. Its status becomes grey Last known coverage, with Last updated followed by the calculation's full UTC date/time and May be out of date. Owners retain Refresh coverage. The stale snapshot does not trigger an urgent mint-day or expired-deadline warning; Top up stays quiet.
- If coverage cannot be calculated or fetched, the page states that settings have not changed and owners can retry. It does not guess a funded-through date or top-up deadline.
- If a next intended drop is unfunded but no authoritative cutoff is available, Next unfunded shows the Meme and full mint date. That date is not presented as a top-up deadline, and no extra sentence about a missing deadline is shown.
- Under `Minting settings`, choose `Change delivery address` next to `Delivery address`. If the profile has no address, choose `Set delivery address`.
- Check the connected wallet and the current delivery address. Under `Send my cards to`, enter the full Ethereum address where you want your cards. A hardware wallet can receive them without connecting to the site. Choose an end date, then select `Review change`. Check the address and fee before signing with the connected wallet.
- This change covers all Meme airdrops for your profile. The 6529 Network confirms it first. Wait for Subscriptions to show the new address before the next cutoff. Use `Check again` if it still shows the old one. Registering on Ethereum does not update your subscription. Cards past their cutoff still go to the address recorded at that cutoff.
- Auth rejection stops updates; no write call is submitted.
- Failed settings or upcoming-drop updates keep current values and show an error toast.
- Failed subscription-count updates reset the selector to the previous value.
- If you are signed in and your wallet is disconnected, select `Connect Wallet` in the Top up dialog. You can choose an amount before connecting. If you cancel or the wallet picker fails to open, your selection stays in place. Try `Connect Wallet` again.
- When no upcoming cards are available, `Upcoming Drops` shows `No upcoming drops found`.
- Empty history states:
  - `No Redeemed Subscriptions found`
  - `No logs found`
  - `No Top Ups found`

## Responsive Behavior

- The answer card, Minting settings, and Upcoming Drops keep a consistent layout at each width.
- Subscription settings wrap without clipping on narrow screens.
- Upcoming-drop titles and dates wrap beside bordered quantity pickers and toggles without horizontal scrolling. Top up becomes a bottom sheet on phones, with internally scrollable options and a full-width confirmation button.
- Top-up options and history rows wrap without horizontal page overflow.

## Edge Cases

- Subscription choices close at 00:00 UTC on mint day. You can still opt out on Sunday UTC for Monday's card. Make sure your top-up arrives by 00:00 UTC the day before the mint. Later top-ups count toward the next mint. A closed card keeps its saved choice. Changing Automatic mode or making a first top-up affects only later cards.
- On minting day, first-row upcoming controls are locked and show `Minting Today`.
- With a connected wallet, `Choose a top-up amount` stays disabled until you select a valid option. Review the amount and select `Top up` to request wallet confirmation. Connecting alone never sends ETH. If a suggested amount changes or expires while you connect, choose again.
- `Other` input uses integer parsing:
  - decimal input (for example `1.8`) sends as `1`
  - blank, non-numeric, `0`, and negative values are rejected with `Select a top-up option`
  - switching back to a preset clears `Other` input and top-up errors
- Upcoming rows include season/date labels and can extend into future seasons.
- Coverage is a projection based on the current balance, eligibility, settings, selections, and published schedule; changes to those inputs can change the runway.

## Limitations / Notes

- On phones, the year for a scheduled drop is available in the date column's tooltip and accessible name. Desktop rows show the full date directly.

### Localization fallback debt

- Route or component: `/{user}/subscriptions`, `components/user/subscriptions/*`, and the shared `components/common/OnchainTransactionModal.tsx` status surface.
- The coverage summary and some subscription controls use your browser language. The summary formats dates and numbers for that language. Missing translations appear in US English.
- On the staging website, `/{user}/subscriptions` shows the `SubscriptionOptions` comparison and `CommitmentTrial` panel in US English for all browser locales. The `subscriptions.trial.*` messages cover pricing labels, terms, consent, errors and recovery. Readers need English to review the proposal. Dates, counts and ETH amounts follow the browser locale. The frontend subscriptions team owns registration in 6529 Translate and review of all supported languages before any public release.
- Some controls and transaction messages appear in English, including accessible names in the shared transaction dialog.
- Owner or follow-up issue: frontend i18n backlog.
- Expected remediation path: move the complete subscriptions and on-chain transaction message families into the shared i18n dictionaries together so visible copy, empty/loading states, and accessible names stay aligned across supported locales.

## Related Pages

- [Profiles Index](../README.md)
- [Profiles Tabs Index](README.md)
- [Profile Routes and Tab Visibility](../navigation/feature-tabs.md)
- [Profile Navigation Flow](../navigation/flow-navigation.md)
- [Profile Troubleshooting](../troubleshooting/troubleshooting-routes-and-tabs.md)
- [Delegation Action Flows](../../delegation/feature-delegation-action-flows.md)
- [Memes Subscriptions Report](../../api-tool/feature-memes-subscriptions-report.md)
