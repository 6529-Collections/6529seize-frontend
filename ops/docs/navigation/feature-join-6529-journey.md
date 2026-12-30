# Join 6529 Journey

## Summary

`/join-6529` is a product-native onboarding hub for new and returning users. It explains why someone would join 6529, gives a short path through wallet/profile setup and Waves, then keeps participation, collection, and subscription minting as later optional paths.

## User State

The page reads the active wallet, wallet authentication, and connected profile to choose a lightweight onboarding state.

- No active wallet: the current action connects a wallet.
- Active wallet without valid auth: the current action requests wallet auth.
- Authenticated wallet without profile: the current action opens profile setup.
- If you have a connected profile, the page directs you to public Waves at `/waves`.

The Join page does not add a separate progress API endpoint. For logged-in profiles, it reuses identity activity and collected stats to complete two optional steps:

- Participate is complete when the identity has at least one public Wave drop in the 365-day activity window.
- Collect is complete when the identity has a positive Memes, NextGen, or Gradients balance.

If either fact is unavailable, that optional step remains pending.

## Progress

The journey shows five visible steps:

1. Connect a wallet.
2. Set up your profile. To claim a handle, you need 1,000 TDH from wallets that have been part of your identity for at least 30 days. Wallets imported from 6529.io already meet the 30-day requirement.
3. Join a Wave.
4. Participate.
5. Collect.

The Collect step includes minting active drops, collecting on secondary markets, and setting up subscription minting for future Meme Cards. Logged-out visitors see the marketing timeline without progress chrome and the first step highlighted as the next action. Connected or logged-in users see progress state for the same timeline.

## Related Actions

The compact focus area links users to:

- The Memes Main Stage Wave at `/waves/b6128077-ea78-4dd9-b381-52c4eadb2077?divider=1167698`.
- Public Waves at `/waves`.
- Subscription minting through the current profile's `/{user}/subscriptions` route when a connected profile identity is available, with `/open-data/meme-subscriptions` as the wallet-only or logged-out information fallback.
- Delegation at `/safe-collecting`.
- Public Waves for asking `@help6529`.

## Notes

In the iOS app, the Collect step, subscription card, logged-in subscription action, and purchasing FAQs are omitted entirely. The wallet FAQ describes browsing, profiles, posting, and voting. Progress counts the four visible steps. You see no unavailable banner or empty card. The web and Android show all five steps.

The route is available at `/join-6529`; `/join` redirects there for compatibility.

Join 6529 uses the first supported browser language where translations are available. Missing labels and instructions appear in US English.
