# Health dashboard

`/network/health` shows the latest mints and counts of network activity for the
last 24 hours and the last 7 days.

- `Mint Stats` for the latest mint and recent mint/subscription volume.
- Event cards with `Last 24h` and `Last 7 Days` comparisons.
- Cumulative cards with `Total`, `24h` change, and `7d` change.

## Open the dashboard

- Open `Network -> Metrics -> Health` in the sidebar.
- On `/` (home), use the red heart button in the header area.
- Open `/network/health` directly.

## Read the dashboard

1. Open the Health dashboard.
2. Wait for the skeleton cards to clear.
3. Check `Mint Stats`:
   - `Latest Mint` shows card number, mint count, and subscription count.
   - `Last N Mints` chart shows up to `50` mints, oldest to newest.
4. Compare event cards: `Posters`, `Posts`, `Submissions`, `Voters`,
   `Vote Volume`, `Active Identities`, and `Consolidations Formed`.
5. Compare cumulative cards: `Active Votes`, `Network TDH`,
   `TDH Utilization %`, and `Identities`.
6. Hover the main value on a card to see the full number with commas.
7. Hover a trend bar to see its compact value and date label. Trend bars appear
   only once the 31-day series has loaded.
8. Open the `Network TDH` card to go to [Network Stats](feature-network-stats.md).

## Common tasks

- Check if activity is up or down across the last day and week.
- Compare `Posters` with `Posts` to see how many of the posts came from distinct
  posters. `Posters` counts the identities that posted at least once in the
  window.
- Check the mint and subscription counts for the latest card, and the split
  between mints and subscriptions across recent mints.
- Read `Network TDH` for total TDH and its `24h` and `7d` change.
- Open the `Network TDH` card for the TDH history charts on
  [Network Stats](feature-network-stats.md).

## Edge cases

- If the previous window is `0` and the current window has value, the change
  badge shows `+100%`.
- If both current and previous windows are `0`, the change badge shows `N/A`.
- The dashboard sets invalid, negative or non-numeric values in the daily and
  weekly metrics responses to `0` before it renders the cards.
- Trend bars come from a separate call for a 31-day series. While that call
  loads, cards render without trend bars.
- Card text compacts large values with `K`, `M` and `B`. Tooltips on card values
  show the full count, and tooltips on trend bars stay compact.
- If no mint data is returned, the Mint Stats card shows `No mint data available`.
- When 10 or fewer mints are returned, card IDs appear under the bars. With more
  than 10, hover a bar to see its card ID.

## URL and links

- `/network/health` has no query params for filters, sort state, or pagination.
- A shared link to `/network/health` opens the same dashboard for every reader.
- The `Network TDH` card always links directly to
  `/network/health/network-tdh` with no attached route state.

## Failures

- The dashboard makes up to 4 attempts at each of the daily, weekly and mint
  calls: the first request and 3 retries, with backoff.
- If any of those calls still fails, the page shows
  `Failed to load metrics. Please try again later.` For causes and fixes, see
  [Network Routes and Health Troubleshooting](troubleshooting-network-routes-and-health.md).
- If only the 31-day series call fails, cards render without trend bars.
- Reload the page to fetch all the data again.

## Limits

- Time windows are fixed to `Last 24h` and `Last 7 Days`; there is no period
  selector.
- Mint Stats always requests the latest `50` mints (or fewer if unavailable).
- The page has no retry button, filter controls or sort controls.

## How it is tested

- A read-only end-to-end test opens `/network/health` against the live API. It
  checks the page title, the `Health` heading, the `Network TDH`,
  `Active Identities` and `Consolidations Formed` cards, and that no
  `xTDH Granted` card appears.
- A unit test covers the trend bars: their order, their date tooltips and the
  empty state.
- No test covers the change badges, the retries or the failure message.
