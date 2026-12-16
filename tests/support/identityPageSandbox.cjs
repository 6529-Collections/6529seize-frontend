// The identity page sandbox's 6529.io API answers: two made-up identities,
// "northlight" (three wallets, two validators) and "quietharbor" (two
// wallets, two validators on one of them). Every handle, wallet and id is invented and
// belongs to no one; see identityPageFixture.json.
const fixture = require("./identityPageFixture.json");

const north = fixture.northlight;
const quiet = fixture.quietharbor;

function wallet(address, tdh) {
  return { wallet: address, display: address, tdh, rep: 0, cic: 0 };
}

function identity(fields) {
  return {
    query: fields.handle,
    normalised_handle: fields.handle,
    display: fields.handle,
    banner1: null,
    banner2: null,
    pfp: null,
    banner1_color: null,
    banner2_color: null,
    xtdh: 0,
    xtdh_rate: 0,
    classification: "PSEUDONYM",
    sub_classification: null,
    subscribed_actions: [],
    archived: false,
    active_main_stage_submission_ids: [],
    winner_main_stage_drop_ids: [],
    artist_of_prevote_cards: [],
    profile_wave_id: null,
    is_wave_creator: false,
    ...fields,
    primary_address: fields.primary_wallet,
    consolidation_key: fields.wallets.map((row) => row.wallet).join("-"),
  };
}

// The signed document's two banner colors, the same as the validator page's.
const northlight = identity({
  id: north.profileId,
  chain_id: north.principalId,
  handle: north.handle,
  banner1: "#1f3a8a",
  banner2: "#0f766e",
  cic: 2818500,
  rep: 4952507,
  tdh: 91204330,
  tdh_rate: 61420,
  level: 134,
  // It runs validators: 6529.io's header says since when, as the API does,
  // from the first day the chain named one of its keys.
  validator_since: Date.UTC(2026, 10, 20),
  primary_wallet: north.primary,
  wallets: [
    wallet(north.primary, 88004330),
    wallet(north.validatorWallet, 3200000),
    wallet(north.madeWallet, 0),
  ],
});

const quietharbor = identity({
  id: quiet.profileId,
  chain_id: quiet.principalId,
  handle: quiet.handle,
  banner1: "#7c2d12",
  banner2: "#a16207",
  cic: 142000,
  rep: 318400,
  tdh: 1211820,
  tdh_rate: 2104,
  level: 61,
  // The day the chain named its first key, as for northlight.
  validator_since: Date.UTC(2026, 10, 18),
  primary_wallet: quiet.wallets[0],
  wallets: quiet.wallets.map((address, index) =>
    wallet(address, index === 0 ? 1211820 : 0)
  ),
});

const IDENTITIES = [northlight, quietharbor];

function findIdentity(key) {
  const lower = decodeURIComponent(key).toLowerCase();
  return (
    IDENTITIES.find(
      (row) =>
        row.handle === lower ||
        row.id === lower ||
        row.wallets.some((entry) => entry.wallet === lower)
    ) ?? null
  );
}

function statement(profile, type, group, value, index) {
  return {
    id: `${profile.id}-statement-${index}`,
    profile_id: profile.id,
    statement_group: group,
    statement_type: type,
    statement_comment: null,
    statement_value: value,
    crated_at: "2024-05-02T10:00:00.000Z",
  };
}

const STATEMENTS = {
  [north.handle]: [
    statement(
      northlight,
      "BIO",
      "GENERAL",
      "Collecting since 2021. Mostly Memes, some generative art.",
      1
    ),
    statement(
      northlight,
      "WEBSITE",
      "CONTACT",
      "https://northlight.example",
      2
    ),
    statement(northlight, "DISCORD", "SOCIAL_MEDIA_ACCOUNT", "northlight", 3),
  ],
  [quiet.handle]: [],
};

const CREATED_AT = {
  [north.handle]: "2023-01-09T15:20:00.000Z",
  [quiet.handle]: "2024-06-18T08:05:00.000Z",
};

function log(profile, index, type, createdAt, contents, target = null) {
  return {
    id: `${profile.id}-log-${index}`,
    profile_id: profile.id,
    target_id: target ? target.id : null,
    created_at: createdAt,
    profile_handle: profile.handle,
    target_profile_handle: target ? target.handle : null,
    proxy_handle: null,
    proxy_id: null,
    type,
    contents,
  };
}

function rating(matter, category, oldRating, newRating) {
  return {
    rating_matter: matter,
    rating_category: category,
    old_rating: oldRating,
    new_rating: newRating,
    change_reason: "USER_EDIT",
  };
}

function activity(profile) {
  const other = profile === northlight ? quietharbor : northlight;
  return [
    log(
      profile,
      1,
      "RATING_EDIT",
      "2026-12-09T18:42:00.000Z",
      rating("REP", "Collector", 0, 2500),
      other
    ),
    log(
      profile,
      2,
      "RATING_EDIT",
      "2026-12-04T11:15:00.000Z",
      rating("NIC", "", 100, 400),
      other
    ),
    log(
      profile,
      5,
      "RATING_EDIT",
      "2026-11-30T12:00:00.000Z",
      rating("REP", "GenerativeArtCommunityContributions", 1250000, 1249999),
      { ...other, handle: "generative_art_collector_6529" }
    ),
    log(profile, 3, "BANNER_1_EDIT", "2026-11-21T09:02:00.000Z", {
      old_value: "#1f2937",
      new_value: "#0f766e",
    }),
    log(profile, 4, "CLASSIFICATION_EDIT", "2026-11-16T16:40:00.000Z", {
      old_value: "COLLECTION",
      new_value: "PSEUDONYM",
    }),
  ];
}

function profileLogs(url) {
  const handle = (url.searchParams.get("profile") ?? "").toLowerCase();
  const profile = findIdentity(handle);
  if (!profile) {
    return null;
  }
  if (url.searchParams.get("log_type") === "PROFILE_CREATED") {
    return {
      data: [
        log(profile, 0, "PROFILE_CREATED", CREATED_AT[profile.handle], {}),
      ],
      page: 1,
      next: false,
    };
  }
  const matter = url.searchParams.get("rating_matter");
  const rows = activity(profile).filter(
    (row) => !matter || row.contents.rating_matter === matter
  );
  return { data: rows, page: 1, next: false };
}

/** Memes subscriptions: northlight is covered for the next drops. */
function subscriptionCoverage(key) {
  const profile = IDENTITIES.find((row) => row.consolidation_key === key);
  if (!profile) {
    return null;
  }
  const covered = profile === northlight;
  return {
    consolidation_key: key,
    calculated_at: "2026-12-11T00:00:00.000Z",
    status: covered ? "COVERED" : "NOT_SET_UP",
    mode: covered ? "AUTOMATIC" : null,
    subscribe_all_editions: covered ? false : null,
    eligibility_count: covered ? 1 : null,
    balance_eth: covered ? "0.392" : "0",
    mint_price_eth: "0.06529",
    mint_capacity: covered ? 6 : 0,
    allocated_mints: 0,
    fully_funded_drops: covered ? 6 : 0,
    funded_through: covered
      ? { token_id: 512, mint_at: "2026-12-28T15:40:00.000Z" }
      : null,
    next_unfunded: null,
    minimum_top_up: null,
    recommended_top_up: null,
    forecast: {
      eligibility_basis: "CURRENT",
      schedule_basis: "PUBLISHED",
      deadline_basis: "PUBLISHED",
      forecast_truncated: false,
      horizon_start_token_id: null,
      horizon_end_token_id: null,
      horizon_drop_count: 0,
      calculation_version: 1,
      forecast_fingerprint: "made-up",
      unknown_reason: null,
    },
  };
}

/** A made-up contract for the subscription fixtures. */
const MEMES_CONTRACT = "0x4d454d4553000000000000000000000000006529";

function subscriptionRead(pathname) {
  const match =
    /^\/api\/subscriptions\/consolidation\/(details\/([^/]+)|([^/]+)\/airdrop-address|upcoming-memes\/([^/?]+))$/.exec(
      pathname
    );
  if (!match) {
    return null;
  }
  const key = decodeURIComponent(match[2] ?? match[3] ?? match[4] ?? "");
  const profile = IDENTITIES.find((row) => row.consolidation_key === key);
  if (!profile) {
    return null;
  }
  const covered = profile === northlight;
  if (match[2]) {
    return {
      consolidation_key: key,
      last_update: 1796025600000,
      balance: covered ? 0.392 : 0,
      automatic: covered,
      subscribe_all_editions: false,
      subscription_eligibility_count: covered ? 1 : 0,
    };
  }
  if (match[3]) {
    return {
      tdh_wallet: { address: profile.primary_wallet, ens: "" },
      airdrop_address: null,
    };
  }
  return [0, 1, 2].map((offset) => ({
    consolidation_key: key,
    contract: MEMES_CONTRACT,
    token_id: 513 + offset,
    subscribed: covered,
    subscribed_count: covered ? 1 : 0,
  }));
}

/**
 * Rep categories that add up to each identity's Rep in the header, the
 * same as the validator page's.
 */
const REP_CATEGORIES = {
  northlight: [
    ["Builder", 1_820_400, 212],
    ["Artist", 1_104_900, 151],
    ["Collector", 806_250, 98],
    ["Community", 512_000, 77],
    ["Educator", 300_100, 41],
    ["Memes", 208_857, 30],
    ["Curation", 120_000, 22],
    ["Coding", 80_000, 15],
  ],
  quietharbor: [
    ["Artist", 201_000, 40],
    ["Community", 81_400, 18],
    ["Memes", 36_000, 9],
  ],
};

/** How many identities rate each one, for Rep and for NIC. */
const RATERS = {
  northlight: { rep: 497, nic: 141 },
  quietharbor: { rep: 64, nic: 23 },
};

/**
 * The Identity tab's Rep and NIC: totals that match the header's figures,
 * and Rep's categories. Given (outgoing) ratings are none.
 */
function ratingsRead(pathname, url) {
  const match =
    /^\/api\/profiles\/([^/]+)\/(rep|cic)\/(overview|categories)$/.exec(
      pathname
    );
  const found = match ? findIdentity(decodeURIComponent(match[1])) : null;
  if (!match || !found) {
    return null;
  }
  const given = url.searchParams.get("direction") === "outgoing";
  const none = { data: [], page: 1, next: false };
  const categories = given ? [] : (REP_CATEGORIES[found.handle] ?? []);
  if (match[3] === "categories") {
    return {
      ...none,
      data: categories.map(([category, total, raters]) => ({
        category,
        total_rep: total,
        contributor_count: raters,
        authenticated_user_contribution: null,
        top_contributors: [],
      })),
    };
  }
  const raters = RATERS[found.handle] ?? { rep: 0, nic: 0 };
  return match[2] === "rep"
    ? {
        total_rep: given ? 0 : found.rep,
        authenticated_user_contribution: null,
        contributor_count: given ? 0 : raters.rep,
        contributors: none,
      }
    : {
        total_cic: given ? 0 : found.cic,
        authenticated_user_contribution: null,
        contributor_count: given ? 0 : raters.nic,
        contributors: none,
      };
}

/** Followers of each identity, and how many northlight follows. */
const FOLLOWERS = { northlight: 1284, quietharbor: 236 };
const NORTHLIGHT_FOLLOWING = 312;

function followRead(pathname) {
  const incoming =
    /^\/api\/identity-subscriptions\/incoming\/IDENTITY\/([^/]+)$/.exec(
      pathname
    );
  if (incoming) {
    const found = findIdentity(incoming[1]);
    return found
      ? { data: [], count: FOLLOWERS[found.handle] ?? 0, page: 1, next: false }
      : null;
  }
  if (pathname === "/api/identity-subscriptions/outgoing/IDENTITY") {
    // The signed-in identity is northlight's own; the list itself stays
    // closed in the renders, so only the count matters.
    return { data: [], count: NORTHLIGHT_FOLLOWING, page: 1, next: false };
  }
  return null;
}

/**
 * northlight's wallets are consolidated with each other on 6529.io, so its
 * wallet card shows Safe Collecting.
 */
function consolidationsRead(pathname) {
  const match = /^\/api\/consolidations\/(0x[0-9a-f]{40})$/.exec(pathname);
  const found = match ? findIdentity(match[1]) : null;
  if (!found || found !== northlight) {
    return null;
  }
  const wallets = northlight.wallets.map((row) => row.wallet);
  const pairs = wallets
    .slice(1)
    .map((other, index) => ({
      created_at: "2024-05-02T10:00:00.000Z",
      block: 19_780_000 + index,
      wallet1: wallets[0],
      wallet2: other,
      confirmed: true,
      wallet1_registered_at: 1714644000,
      wallet2_registered_at: 1714644600,
      wallet1_display: null,
      wallet2_display: null,
    }))
    .filter((row) => row.wallet1 === match[1] || row.wallet2 === match[1]);
  return { data: pairs, count: pairs.length, page: 1, next: false };
}

/** A made-up card picture: two colors and the card's number. */
function cardImage(id, from, to) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="200" cy="170" r="88" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="10"/><text x="200" y="350" font-family="Arial, sans-serif" font-size="44" font-weight="700" fill="#ffffff" fill-opacity="0.85" text-anchor="middle">#${id}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** northlight's collected cards: made-up names and pictures. */
const NORTHLIGHT_CARDS = [
  [4, "Harbor Lights", "SZN1", "#1f3a8a", "#0f766e", 3, 48_210, 112],
  [17, "Paper Moons", "SZN1", "#7c2d12", "#db2777", 1, 31_904, 405],
  [33, "Long Run", "SZN2", "#065f46", "#a3e635", 2, 27_150, 288],
  [58, "Open Field", "SZN3", "#312e81", "#38bdf8", 1, 19_633, 760],
  [92, "Night Signal", "SZN4", "#111827", "#f59e0b", 4, 16_880, 95],
  [141, "Salt and Iron", "SZN6", "#3f3f46", "#e11d48", 1, 9_412, 1_204],
  [203, "Slow Weather", "SZN8", "#0c4a6e", "#e0f2fe", 2, 6_027, 644],
  [267, "Common Ground", "SZN9", "#14532d", "#fde047", 1, 3_118, 1_890],
].map(([id, name, szn, from, to, seized, tdh, rank]) => ({
  collection: "MEMES",
  token_id: id,
  token_name: name,
  img: cardImage(id, from, to),
  tdh,
  rank,
  seized_count: seized,
  szn,
}));

/** The Collected tab's figures for northlight's cards above. */
function collectedStats() {
  const bySeason = new Map();
  for (const card of NORTHLIGHT_CARDS) {
    const season = `Season ${card.szn.slice(3)}`;
    const row = bySeason.get(season) ?? { unique: 0, held: 0 };
    bySeason.set(season, {
      unique: row.unique + 1,
      held: row.held + card.seized_count,
    });
  }
  return {
    boost: 1.12,
    nextgen_balance: 0,
    gradients_balance: 0,
    memes_balance: NORTHLIGHT_CARDS.reduce(
      (sum, card) => sum + card.seized_count,
      0
    ),
    unique_memes: NORTHLIGHT_CARDS.length,
    seasons: [...bySeason].map(([season, row]) => ({
      season,
      total_cards_in_season: 47,
      sets_held: 0,
      partial_set_unique_cards_held: row.unique,
      total_cards_held: row.held,
    })),
  };
}

function collectedRead(pathname) {
  const stats = /^\/api\/collected-stats\/([^/]+)$/.exec(pathname);
  if (stats) {
    return findIdentity(stats[1]) === northlight ? collectedStats() : null;
  }
  const match = /^\/api\/profiles\/([^/]+)\/collected$/.exec(pathname);
  const found = match ? findIdentity(match[1]) : null;
  if (!found) {
    return null;
  }
  const cards = found === northlight ? NORTHLIGHT_CARDS : [];
  return { count: cards.length, page: 1, next: false, data: cards };
}

/**
 * Answers the identity page's API reads for the two made-up identities;
 * returns false for everything else, so the sandbox's own answers apply.
 */
function handleIdentityPageRead(pathname, url, res, writeJsonResponse) {
  if (pathname === "/api/identity-content/capabilities") {
    return writeJsonResponse(res, { images: true, documents: true });
  }
  const identityMatch = /^\/api\/identities\/([^/]+)$/.exec(pathname);
  if (identityMatch) {
    const found = findIdentity(identityMatch[1]);
    return found ? writeJsonResponse(res, found) : false;
  }
  const statementsMatch = /^\/api\/profiles\/([^/]+)\/cic\/statements$/.exec(
    pathname
  );
  if (statementsMatch) {
    const found = findIdentity(statementsMatch[1]);
    return found
      ? writeJsonResponse(res, STATEMENTS[found.handle] ?? [])
      : false;
  }
  const coverageMatch =
    /^\/api\/subscriptions\/consolidation\/coverage\/([^/]+)$/.exec(pathname);
  if (coverageMatch) {
    const coverage = subscriptionCoverage(decodeURIComponent(coverageMatch[1]));
    return coverage ? writeJsonResponse(res, coverage) : false;
  }
  const subscription = subscriptionRead(pathname);
  if (subscription) {
    return writeJsonResponse(res, subscription);
  }
  const ratings = ratingsRead(pathname, url);
  if (ratings) {
    return writeJsonResponse(res, ratings);
  }
  const answer =
    followRead(pathname) ??
    consolidationsRead(pathname) ??
    collectedRead(pathname);
  if (answer) {
    return writeJsonResponse(res, answer);
  }
  // Their drops and waves (Brain, Curation): none yet. Some reads ask for
  // "/api//drops".
  const listPath = pathname.replace(/\/{2,}/g, "/");
  if (
    (listPath === "/api/drops" || listPath === "/api/waves") &&
    findIdentity(url.searchParams.get("author") ?? "")
  ) {
    return writeJsonResponse(res, []);
  }
  if (pathname === "/api/profile-logs") {
    const page = profileLogs(url);
    return page ? writeJsonResponse(res, page) : false;
  }
  return false;
}

module.exports = { handleIdentityPageRead, northlight, quietharbor };
