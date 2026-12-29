# Documentation

## Overview

Use this index to find user-facing docs for routes, actions, loading states,
empty states, failures, and recovery steps.

Route coverage in this index was verified against `app/**/page.tsx` on
March 19, 2026.

## Quick Start

1. Know the user goal: start in **Start by Goal**.
2. Know the route family: start in **Area Index**.
3. Inside an area, read in order: `feature-*`, then `flow-*`, then
   `troubleshooting-*`.

## Start by Goal

- Open `/` and home sections: [Home](home/README.md)
- Browse wave and message lists or threads:
  [Waves](waves/README.md),
  [Waves Discovery](waves/discovery/README.md),
  [Waves Chat](waves/chat/README.md)
- Create a wave or direct message: [Waves Create](waves/create/README.md)
- Use end-to-end encrypted direct messages and groups (staging only):
  [Encrypted Messages](encrypted-messages.md)
- Write or edit a drop: [Waves Composer](waves/composer/README.md)
- Vote, react, curate, or share a drop:
  [Waves Drop Actions](waves/drop-actions/README.md)
- Open profile routes and tabs:
  [Profiles](profiles/README.md),
  [Profile Troubleshooting](profiles/troubleshooting/README.md)
- Browse artwork, trade and complete profile sets: [Collect](media/collecting.md),
  [Media](media/README.md)
- Prepare, read or review an artwork's record:
  [Artwork Documentation](artwork-documentation.md)
- Run Drop Forge craft and launch claim operations: [Drop Forge](drop-forge/README.md)
- Check app notifications and push behavior:
  [Notifications](notifications/README.md)
- Flag, hide, or reveal a post; block a profile; understand posting checks or
  suspension; or review reported content: [Content Moderation](content-moderation.md)
- Follow live NFT activity and socket behavior: [Realtime](realtime/README.md)
- Read how 6529 works and how to check it: [6529 Explained](explained/README.md)
- Check metrics, scores, and TDH/xTDH behavior: [Network](network/README.md)
- Create groups inline and manage scoped network views:
  [Wave Creation Groups Step](waves/create/feature-groups-step.md),
  [Network Group Scope Flow](network/flow-network-group-scope.md)
- Run delegation actions and wallet checks: [Delegation](delegation/README.md)
- Run EMMA plan operations: [EMMA](emma/README.md)
- Open NextGen collection, token, mint, and admin routes:
  [NextGen](nextgen/README.md)
- Download datasets and exports: [Open Data](open-data/README.md)
- Read a provenance registry, or deploy one for a museum, a collection or an
  artist catalogue: [6529 Provenance](provenance/README.md)
- Check app shell navigation and mobile handoff:
  [Navigation](navigation/README.md)
- Use direct utility routes under `/tools/*`, including the secondary `/tools`
  index and private 6529bot operator tools: [API Tool](api-tool/README.md)
- Debug shared cross-route behavior: [Shared](shared/README.md)
- Stage, promote, or recover an exact release:
  [Developer Operations](developer/README.md)

## Area Index

- [6529 Desktop (Core)](desktop/README.md): local workers, RPC, TDH recovery, wallets, and IPFS

- [Home](home/README.md): `/`
- [Waves](waves/README.md): `/discover`, `/waves`, `/waves/{waveId}`,
  `/waves/create`, `/messages`, `/messages/new`
- [Profiles](profiles/README.md): `/{user}`, tab routes under `/{user}/*`, and
  `/about/primary-address`
- [Media](media/README.md): `/the-memes`, `/the-memes/{param*}`,
  `/6529-gradient`, `/6529-gradient/{param*}`, `/meme-lab`,
  `/meme-lab/{param*}`, `/rememes`, `/rememes/{param*}`, `/meme-calendar`
- [Drop Forge](drop-forge/README.md): `/drop-forge`, `/drop-forge/craft`,
  `/drop-forge/craft/{id}`, `/drop-forge/launch`, `/drop-forge/launch/{id}`
- [Notifications](notifications/README.md): `/notifications`
- [Content Moderation](content-moderation.md): `/preferences`,
  `/content-preferences`, and authorized `/content-moderation`
- [Encrypted Messages](encrypted-messages.md): staging-only
  `/messages`, `/messages/new`,
  `/messages/encrypted/{chat}`; `/messages/encrypted/devices` redirects to
  `/preferences?tab=security`
- [Realtime](realtime/README.md): `/nft-activity`
- [Validator Download Page](validator-download-page.md): password-protected
  `/validator`, `/validator/guide`, `/validator/known-issues`,
  `/validator/releases`; public `/validator/releases.json` and
  `/validator/releases.json.sig`
- [6529 Explained](explained/README.md): `/explained`
- [6529 AI Download Page](ai-download-page.md): unlinked `/ai`, `/ai/guide`,
  `/ai/known-issues`; public `/ai/releases.json` and `/ai/releases.json.sig`
- [6529 Desktop Download Page](desktop-download-page.md): unlinked
  `/desktop`, `/desktop/guide`, `/desktop/known-issues`, `/desktop/releases`;
  public `/desktop/releases.json` and `/desktop/releases.json.sig`
- [Network](network/README.md): `/network/*`
- [Safe Collecting](delegation/README.md): `/safe-collecting` and `/safe-collecting/{param+}`
- [NextGen](nextgen/README.md): `/nextgen` and `/nextgen/{param*}`
- [API Tool](api-tool/README.md): `/tools`, `/tools/api`, `/tools/block-finder`,
  `/tools/time-zones`, `/tools/subscriptions-report`, `/tools/app-wallets`,
  `/tools/app-wallets/import-wallet`, `/tools/app-wallets/{appWalletAddress}`
  and `/tools/6529bot/admin`
- [EMMA](emma/README.md): `/emma`, `/emma/plans`, `/emma/plans/{planId}`
- [Open Data](open-data/README.md): `/open-data`, `/open-data/6529bot`,
  `/open-data/meme-subscriptions`, `/open-data/network-metrics`,
  `/open-data/rememes`, `/open-data/royalties`, `/open-data/team`, and the
  xTDH grants file links `/open-data/xtdh-grants.csv` and
  `/open-data/xtdh-grants/{day}.csv`
- [Network Museum](museum/README.md): `/museum/network` and
  `/museum/network/{param*}`
- [Education](education/README.md): `/education`, its Tweetstorms and Podcasts
  archives, and the collaboration contact
- [Navigation](navigation/README.md): app shell controls, `/open-mobile`, and
  `/about/6529-apps`
- [Shared](shared/README.md): behavior reused by multiple areas
- [Developer Operations](developer/README.md): release, QA, and repository
  operations

## Route Coverage

Route patterns use normalized placeholders: `{param}` for one segment,
`{param+}` for one-or-more segments, and `{param*}` for zero-or-more segments.

### In Scope

- Home and waves:
  `/`, `/discover`, `/waves`, `/waves/{waveId}`, `/waves/create`,
  `/messages`, `/messages/new` (thread can also be selected with
  `wave={waveId}` query param on `/messages`)
- Profiles:
  `/{user}`, `/{user}/brain`, `/{user}/collected`, `/{user}/followers`,
  `/{user}/groups`, `/{user}/identity`, `/{user}/proxy`,
  `/{user}/subscriptions`, `/{user}/waves`, `/{user}/xtdh` (redirects to
  `/{user}`),
  `/{user}/cms/builder` for the website studio when enabled, custom published
  pages such as `/{user}/studio`,
  `/about/primary-address`
- Media:
  `/the-memes`, `/the-memes/mint`, `/the-memes/{id}`,
  `/the-memes/{id}/distribution`, `/6529-gradient`, `/6529-gradient/{id}`,
  `/meme-lab`, `/meme-lab/collection/{collection}`, `/meme-lab/{id}`,
  `/meme-lab/{id}/distribution`, `/rememes`, `/rememes/add`,
  `/rememes/{contract}/{id}`, `/meme-calendar`
- 6529 Stream on Sepolia: `/stream`, `/stream/works`, `/stream/editions`, `/stream/about`, `/stream/developers`. Former `/reviews/6529-stream` links redirect to `/stream`. At `/stream/developers/tools/me`, withdraw credits separately for each auction. The date beside a credit is the earliest time someone can send its oldest part to the network under the current rules. On r13 the network can reduce the original 180 days to 30 days, including for credits you already have. A withdrawal pays your wallet. Under **Your 1/1 bids**, each restart of an Independent auction has its own bid history. Earlier rounds show your highest bid for that round. Only the current round can show a top bid or a win. If the auction and its history disagree, check again shortly. The available amount is your current credit across 1/1 auctions. Earlier bids can include credits you already withdrew or that expired. For each edition bid, enter a whole number from 1 to the sale limit or 10,000, whichever is lower. Reduce an oversized quantity to see a quote and enable **Bid**. Under **Your edition bids**, each claim receipt shows a direct refund to the selected address or a credit to the bidder. The credit shown in bid history can include amounts already withdrawn or expired. See `/stream/about` for how settlement and delivery differ, and what happens if an Independent Stream work gets no bids. Stream opens on r13 unless you chose an older instance in this browser. If a work link offers **See it on r12**, use that button to open the work in the developer tools. Choose **Back to r13** to return. In an r13 edition sale with a zero margin, the edition count that raises the most ETH wins. The largest count wins a tie. To create a test work, open `/stream/developers/tools/create`. For PNG, JPEG, GIF or WebP, choose **On IPFS** or **On chain**. SVG uses on-chain storage. Sign in with a 6529 profile to pin an image. The site removes hidden details such as photo locations and checks the published file before you sign. Review the remaining signatures and transactions in your wallet. Sales can start together. After the token IDs are confirmed, your wallet can ask for a separate transaction to finish records or open edition sales. If the page loses track of a transaction, open your wallet activity, even if there is no transaction link. **Check progress** looks for the result on Sepolia without asking you to sign or send anything. **Continue** can ask you to sign or submit the remaining steps. Use the same account, Stream instance and browser profile. This site saves transaction references in the browser to block a repeat while a result is uncertain. Changing devices or clearing site data loses that protection. **Do not submit the same step twice.** Stream cannot verify a failure more than 64 blocks old, even if your wallet shows it failed. For a manual check, provide the Stream instance, the step, your public wallet address, the approximate time and time zone, and the Sepolia transaction hash if available. Never share a recovery phrase, private key or signature. A manual check does not allow another submission. After the sale starts, use **Link the art** to record its IPFS address. If someone else starts the sale, open the work with the artist wallet to finish linking the art. If the gateway cannot read the file yet, use **Try again** to check the same address without uploading the image again. You can link the art once the size and hash match.
- Encrypted messages, on builds with the encrypted-messages flag (on in
  staging and production): `/messages`, `/messages/new`,
  `/messages/encrypted/{chat}`; `/messages/encrypted/devices` redirects to
  `/preferences?tab=security`
- Drop Forge:
  `/drop-forge`, `/drop-forge/craft`, `/drop-forge/craft/{id}`,
  `/drop-forge/launch`, `/drop-forge/launch/{id}`
- Notifications, preferences, moderation, and realtime:
  `/notifications`, `/preferences`, `/content-preferences`,
  `/content-moderation`, `/nft-activity`
- Network:
  `/network`, `/network/activity`, `/network/approvals`,
  `/network/definitions`,
  `/network/health`, `/network/health/network-tdh`, `/network/levels`,
  `/network/nerd/{param*}`, `/network/tdh`,
  `/network/tdh/historic-boosts`
- Safe Collecting:
  `/safe-collecting` and `/safe-collecting/{param+}`
- NextGen:
  `/nextgen/{param*}`, including `/nextgen/manager`,
  `/nextgen/collection/{collection}/{param*}`, and
  `/nextgen/token/{token}/{param*}`
- EMMA:
  `/emma`, `/emma/plans`, `/emma/plans/{planId}`
- Tools and open data:
  `/tools`, `/tools/api`, `/tools/block-finder`, `/tools/time-zones`,
  `/tools/subscriptions-report`, `/tools/app-wallets`, `/tools/app-wallets/import-wallet`,
  `/tools/app-wallets/{appWalletAddress}`, `/tools/6529bot/admin`,
  `/open-data`,
  `/open-data/6529bot`, `/open-data/meme-subscriptions`,
  `/open-data/network-metrics`, `/open-data/rememes`,
  `/open-data/royalties`, `/open-data/team`,
  `/open-data/xtdh-grants.csv`, `/open-data/xtdh-grants/{day}.csv`
- Shared app-shell behavior:
  [Navigation](navigation/README.md) and [Shared](shared/README.md),
  including `/open-mobile` and `/about/6529-apps`
- Network Museum:
  `/museum/network`, including Collection, work, artist, organization, series,
  acquisition, decision, policy, essay, About and search routes, computed from
  the 6529 Provenance registry; the retired Museum's addresses return 404.
- Education:
  `/education`, `/education/tweetstorms`, `/education/podcasts`, and
  `/education/education-collaboration-form`
- 6529 Explained:
  `/explained`

### Out of Scope

- Content, editorial, and legal routes:
  `/about/*` (except `/about/primary-address` and `/about/6529-apps`),
  legacy gallery routes under `/museum` and `/museum/*` outside
  `/museum/network`,
  `/blog/*`, `/news/*`, `/city/*`, `/om`, `/om/*`, `/capital`, `/capital/*`,
  `/author/*`, `/category/*`,
  `/buidl`, `/casabatllo`
- Standalone utility routes:
  `/access`, `/restricted`, `/dispute-resolution`,
  `/accept-connection-sharing`, `/email-signatures`,
  `/consolidation-mapping-tool`, `/delegation-mapping-tool`,
  `/meme-accounting`, `/meme-gas`
- Legacy and diagnostics routes:
  `/slide-page/*`, `/element_category/*`, `/gm-or-die-small-mp4`,
  `/cdn-cgi/l/email-protection`, `/error`

## Subarea Indexes

- Waves: [Discovery](waves/discovery/README.md),
  [Create](waves/create/README.md), [Chat](waves/chat/README.md),
  [Composer](waves/composer/README.md),
  [Drop Actions](waves/drop-actions/README.md),
  [Header](waves/header/README.md), [Sidebars](waves/sidebars/README.md),
  [Link Previews](waves/link-previews/README.md),
  [Leaderboard](waves/leaderboard/README.md),
  [Memes](waves/memes/README.md)
- Profiles: [Navigation](profiles/navigation/README.md),
  [Tabs](profiles/tabs/README.md), [About](profiles/about/README.md),
  [Troubleshooting](profiles/troubleshooting/README.md)
- Media: [Memes](media/memes/README.md),
  [Collections](media/collections/README.md), [NFT](media/nft/README.md),
  [Rendering](media/rendering/README.md)
- Network Museum: [Museum documentation](museum/README.md)

## Troubleshooting Entry Point

- Start here when a route is blocked, data is missing, or an action fails.
- [Home Route and Section Visibility](home/troubleshooting-home-route-and-section-visibility.md)
- [Navigation and Shell Controls](navigation/troubleshooting-navigation-and-shell-controls.md)
- [Wave Navigation and Posting](waves/troubleshooting-wave-navigation-and-posting.md)
- [Profile Routes and Tabs](profiles/troubleshooting/troubleshooting-routes-and-tabs.md)
- [Notifications Feed](notifications/troubleshooting-notifications-feed.md)
- [Content Moderation](content-moderation.md)
- [Realtime Connectivity](realtime/troubleshooting-realtime-connectivity.md)
- [Network Routes and Health](network/troubleshooting-network-routes-and-health.md)
- [Delegation Routes and Actions](delegation/troubleshooting-delegation-routes-and-actions.md)
- [EMMA Access and Plan Operations](emma/troubleshooting-emma-access-and-plan-operations.md)
- [Media Routes and Minting](media/troubleshooting-media-routes-and-minting.md)
- [Drop Forge Access and Claim Operations](drop-forge/troubleshooting-drop-forge-access-and-claims.md)
- [NextGen Routes, Mint, and Admin](nextgen/troubleshooting-nextgen-routes-mint-and-admin.md)
- [NextGen Slideshow and Token Media](nextgen/troubleshooting-nextgen-slideshow-and-token-media.md)
- [Open Data Routes and Download States](open-data/troubleshooting-open-data-routes-and-downloads.md)
- [API Tool Route and Feature Entry](api-tool/README.md)
- [Route Error and Not Found](shared/feature-route-error-and-not-found.md)
- [Legacy Route Redirects](shared/feature-legacy-route-redirects.md)
- [Legacy Exact-Path Redirect Map](shared/feature-legacy-route-exact-path-map.md)
