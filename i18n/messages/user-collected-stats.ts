import {
  namespaceMessages,
  objectMessages,
} from "@/i18n/messages/message-groups";

const USER_COLLECTED_STATS_CORE_MESSAGES = namespaceMessages(
  "user.collected.stats",
  [
    ["metrics.nextGen", "NextGen"],
    ["metrics.memeSets", "Meme Sets"],
    ["metrics.memes", "Memes"],
    ["metrics.gradients", "Gradients"],
    ["metrics.boost", "Boost"],
    ["metrics.unique", "unique x{value}"],
    ["metric.value", "x{value}"],
    ["details.show", "Details"],
    ["details.hide", "Hide Details"],
    ["details.unavailable", "Stats are unavailable for this profile."],
    ["details.loading", "Loading collection details…"],
    ["seasons.title", "Seasons"],
    ["seasons.startedCount", "{started}/{total} started"],
    ["seasons.showLess", "Show less"],
    ["seasons.showMore", "+{count} more"],
    ["seasons.showMoreAriaLabel", "Show {count} more started seasons"],
    ["seasons.unseized", "Unseized"],
    ["seasonTile.sets.zero", "0 sets"],
    ["seasonTile.sets.one", "{count} set"],
    ["seasonTile.sets.many", "{count} sets"],
    ["seasonTile.label", "SZN{seasonNumber}"],
    ["seasonTile.toNextSet", "{held}/{total} to set {setNumber}"],
    ["seasonTile.setComplete", "Set {count} complete"],
  ] as const
);

const USER_COLLECTED_STATS_DETAILS_MESSAGES = objectMessages(
  "user.collected.stats.details",
  {
    "collected.title": "Collected",
    overview: "Overview",
    "tables.overviewCaption": "Collected holdings summary by collection",
    "tables.column.metric": "Metric",
    "tables.column.total": "Total",
    "tables.column.memes": "Memes",
    "tables.column.nextGen": "NextGen",
    "tables.column.gradient": "Gradient",
    "tables.column.memeLab": "Meme Lab",
    "tables.column.season": "Season",
    "rows.cards": "Cards",
    "rows.rank": "Rank",
    "rows.tdh": "TDH",
    "rows.noTdh": "* No TDH",
    memesBySeason: "Memes Breakdown By Season",
    "tables.memesBySeasonCaption": "Collected Memes breakdown by season",
    "tables.memesBySeasonEmpty": "No Meme holdings by season yet.",
    "tables.column.unique": "Unique",
    "tables.column.sets": "Sets",
    seasonLabel: "Season {seasonNumber}",
    uniqueProgress: "{held} / {total}",
    uniqueProgressPercent: "({percent})",
  } as const
);

const USER_COLLECTED_STATS_BOOST_MESSAGES = objectMessages(
  "user.collected.stats.boostBreakdown",
  {
    title: "Boost Breakdown",
    versionLink: "TDH Version: {version}",
    tableCaption: "TDH boost breakdown by source",
    "columns.type": "Type",
    "columns.potential": "Potential Boost",
    "columns.actual": "Actual Boost",
    "groups.memes": "Memes",
    "rows.fullCollectionSet": "Full Collection Set",
    "rows.genesisSet": "Genesis Set",
    "rows.nakamoto": "Nakamoto",
    "rows.gradients": "Gradients",
    "rows.total": "TOTAL BOOST",
    seasonLabel: "SZN{seasonNumber}",
    "info.totalPotential": "Total Potential Boost",
    "info.totalActual": "Total Actual Boost",
    "info.ariaLabel": "Show boost detail",
  } as const
);

const USER_COLLECTED_STATS_ACTIVITY_MESSAGES = objectMessages(
  "user.collected.stats.activityOverview",
  {
    title: "Activity Overview",
    overview: "Overview",
    memesBySeason: "Memes Breakdown By Season",
    "tables.overviewCaption": "Collected activity summary by collection",
    "tables.memesBySeasonCaption":
      "Collected Meme activity breakdown by season",
    "tables.memesBySeasonEmpty": "No Meme activity by season yet.",
    "rows.airdrops": "Airdrops",
    "rows.transfersIn": "Transfers In",
    "rows.mints": "Mints",
    "rows.mintsEth": "Mints (ETH)",
    "rows.purchases": "Purchases",
    "rows.purchasesEth": "Purchases (ETH)",
    "rows.transfersOut": "Transfers Out",
    "rows.burns": "Burns",
    "rows.sales": "Sales",
    "rows.salesEth": "Sales (ETH)",
    seasonLabel: "Season {seasonNumber}",
  } as const
);

const USER_COLLECTED_STATS_ACTIVITY_TABS_MESSAGES = objectMessages(
  "user.collected.stats.activityTabs",
  {
    listLabel: "Activity details sections",
    walletActivity: "Wallet Activity",
    distributions: "Distributions",
    tdhHistory: "TDH History",
  } as const
);

const USER_STATS_ROW_MESSAGES = objectMessages("user.statsRow", {
  "labels.tdh": "TDH",
  "labels.xtdh": "xTDH",
  "labels.nic": "NIC",
  "labels.rep": "Rep",
  "labels.followers.one": "Follower",
  "labels.followers.other": "Followers",
  "raters.one": "from {count} rater",
  "raters.other": "from {count} raters",
  rateOnDay: "+{rate} on {day}",
  "links.tdh": "View {handle}'s collected TDH: {value}",
  "links.tdhWithRate": "View {handle}'s collected TDH: {value}, +{rate}",
  "links.nic": "View {handle}'s NIC: {value}",
  "links.rep": "View {handle}'s Rep: {value}",
  "links.followers": "View {handle}'s followers: {value} {followersLabel}",
  "buttons.followers": "Open {handle}'s followers: {value} {followersLabel}",
} as const);

const USER_COLLECTED_STATS_WALLET_ACTIVITY_MESSAGES = objectMessages(
  "user.collected.stats.walletActivity",
  {
    title: "Wallet Activity",
    filterButtonLabel: "Wallet activity filter: {filter}",
    filterOptionsLabel: "Wallet activity filter options",
    optionAriaLabel: "Show {filter} wallet activity",
    tableCaption: "Wallet activity transactions",
    etherscanLinkLabel: "Go to Etherscan",
    gasLabel: "Gas",
    gasGweiLabel: "GWEI",
    gasInformationLabel: "Gas Information",
    gasPriceLabel: "Gas Price",
    royaltiesInformationLabel: "Royalties information",
    royaltiesValue: "Royalties: {amount}ETH ({percentage}%)",
    "filters.all": "All",
    "filters.airdrops": "Airdrops",
    "filters.mints": "Mints",
    "filters.sales": "Sales",
    "filters.purchases": "Purchases",
    "filters.transfers": "Transfers",
    "filters.burns": "Burns",
    "empty.all": "No transactions",
    "empty.airdrops": "No airdrops",
    "empty.mints": "No mints",
    "empty.sales": "No sales",
    "empty.purchases": "No purchases",
    "empty.transfers": "No transfers",
    "empty.burns": "No burns",
  } as const
);

const USER_COLLECTED_STATS_DISTRIBUTIONS_MESSAGES = objectMessages(
  "user.collected.stats.distributions",
  {
    title: "Distributions",
    empty: "No distributions found",
    loading: "Loading distributions",
    tableCaption: "Profile distribution claims",
    tokenLinkAriaLabel: "View {collection} token #{tokenId}",
    "columns.collection": "Collection",
    "columns.token": "Token",
    "columns.name": "Name",
    "columns.wallet": "Wallet",
    "columns.minted": "Minted",
    "columns.total": "Total",
    "collections.memes": "The Memes",
    "collections.gradients": "6529Gradient",
    "collections.memeLab": "Meme Lab",
    "phases.airdrop": "Airdrop",
  } as const
);

const USER_COLLECTED_STATS_TDH_HISTORY_MESSAGES = objectMessages(
  "user.collected.stats.tdhHistory",
  {
    title: "TDH History",
    empty: "No TDH history found",
    loading: "Loading TDH history",
    chartListLabel: "TDH history charts",
    chartAriaLabel: "{title} chart",
    "charts.totalTdh.title": "Total TDH",
    "charts.totalTdh.totalBoosted": "Total Boosted TDH",
    "charts.netDailyChange.title": "Net TDH Daily Change",
    "charts.netDailyChange.netBoosted": "Net Boosted TDH",
    "charts.createdDailyChange.title": "Created TDH Daily Change",
    "charts.createdDailyChange.createdBoosted": "Created Boosted TDH",
    "charts.destroyedDailyChange.title": "Destroyed TDH Daily Change",
    "charts.destroyedDailyChange.destroyedBoosted": "Destroyed Boosted TDH",
  } as const
);

/** Collected stats on a profile. */
export const USER_COLLECTED_STATS_MESSAGES = {
  ...USER_COLLECTED_STATS_CORE_MESSAGES,
  ...USER_COLLECTED_STATS_DETAILS_MESSAGES,
  ...USER_COLLECTED_STATS_BOOST_MESSAGES,
  ...USER_COLLECTED_STATS_ACTIVITY_MESSAGES,
  ...USER_COLLECTED_STATS_ACTIVITY_TABS_MESSAGES,
  ...USER_STATS_ROW_MESSAGES,
  ...USER_COLLECTED_STATS_WALLET_ACTIVITY_MESSAGES,
  ...USER_COLLECTED_STATS_DISTRIBUTIONS_MESSAGES,
  ...USER_COLLECTED_STATS_TDH_HISTORY_MESSAGES,
} as const;
