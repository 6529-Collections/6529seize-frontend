const http = require("http");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const composerSandboxConstants = require("./composerSandboxConstants.json");
const competitionRuleDefaults = require("./competitionRuleDefaults.json");

require("dotenv").config();
require("dotenv").config({ path: ".env.test" });

const repoRoot = path.resolve(__dirname, "..", "..");
const frontendPort = Number(process.env.PORT || "3001");
const frontendHostname = "localhost";
const mockApiPort =
  Number(process.env.PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT) ||
  frontendPort + 1000;
const frontendBaseUrl = `http://localhost:${frontendPort}`;
const mockApiOrigin = `http://127.0.0.1:${mockApiPort}`;
const mockWsOrigin = `ws://127.0.0.1:${mockApiPort}`;
const nextBin = require.resolve("next/dist/bin/next", { paths: [repoRoot] });

const SANDBOX_WAVE_ID = "00000000-0000-4000-8000-000000000529";
const SANDBOX_DROP_ID = "00000000-0000-4000-8000-000000000530";
const SANDBOX_REACTION = ":+1:";
const SANDBOX_WALLET =
  process.env.DEV_MODE_WALLET_ADDRESS ||
  "0x0000000000000000000000000000000000000529";
const SANDBOX_HANDLE =
  process.env.PLAYWRIGHT_DEV_AUTH_PROFILE_HANDLE || "playwright";
const SANDBOX_PROFILE_ID = "00000000-0000-4000-8000-000000000531";
const SANDBOX_DM_WAVE_ID = "00000000-0000-4000-8000-000000000532";
const SANDBOX_DM_RECIPIENT_WALLET =
  "0x0000000000000000000000000000000000000532";
const SANDBOX_DM_RECIPIENT_HANDLE = "sandbox-recipient";
const SANDBOX_NOTIFICATION_WAVE_ID = "00000000-0000-4000-8000-000000000533";
const SANDBOX_NOTIFICATION_DROP_ID = "00000000-0000-4000-8000-000000000534";
const SANDBOX_NOTIFICATION_REACTION_DROP_ID =
  "00000000-0000-4000-8000-000000000535";
const SANDBOX_NOTIFICATION_ALL_DROPS_DROP_ID =
  "00000000-0000-4000-8000-000000000544";
const SANDBOX_CREATED_WAVE_ID = "00000000-0000-4000-8000-000000000536";
const SANDBOX_ADMIN_GROUP_ID = "00000000-0000-4000-8000-000000000537";
const SANDBOX_RULE_GROUP_ID_PREFIX = "00000000-0000-4000-8000-";
const SANDBOX_CREATED_WAVE_DROP_ID = "00000000-0000-4000-8000-000000000538";
const SANDBOX_SUBMITTED_CHAT_DROP_ID = "00000000-0000-4000-8000-000000000539";
const SANDBOX_SUBMITTED_POLL_ID = "00000000-0000-4000-8000-000000000545";
const SANDBOX_SIGNATURE_WAVE_ID = "00000000-0000-4000-8000-000000000540";
const SANDBOX_ACCESS_WAVE_ID = "00000000-0000-4000-8000-000000000566";
const SANDBOX_SIGNATURE_WAVE_DESCRIPTION_DROP_ID =
  "00000000-0000-4000-8000-000000000541";
const SANDBOX_CREATED_WAVE_NAME = "Sandbox Created Wave";
const SANDBOX_CREATED_WAVE_DESCRIPTION =
  "Local-only create-wave description for Playwright.";
const SANDBOX_PERPETUAL_WAVE_NAME = "Sandbox Perpetual Rank Wave";
const SANDBOX_PERPETUAL_WAVE_DESCRIPTION =
  "Local-only perpetual rank wave description for Playwright.";
const SANDBOX_SCHEDULED_WAVE_NAME = "Sandbox Scheduled Rank Wave";
const SANDBOX_SCHEDULED_WAVE_DESCRIPTION =
  "Local-only scheduled rank wave description for Playwright.";
const SANDBOX_SCHEDULED_OUTCOME_TITLE = "Sandbox manual outcome";
const SANDBOX_CHAT_DROP_CONTENT = "Local-only chat drop from Playwright.";
const SANDBOX_ALL_MENTION_CONTENT = "A wave announcement @all";
const SANDBOX_POLL_QUESTION = "Which sandbox option do you prefer?";
const SANDBOX_WAVE_GUIDELINES = Array.from(
  { length: 24 },
  (_, index) =>
    `${index + 1}. Keep discussions constructive and stay on topic in this local sandbox wave.`
).join("\n");
const SANDBOX_POLL_OPTIONS = [
  "A longer poll option that stays readable on a phone",
  "A second poll option",
];
const SANDBOX_STORM_FIRST_PART = "Calm storm opening.";
const SANDBOX_STORM_SECOND_PART = "Calm storm conclusion.";
const SANDBOX_SIGNATURE_WAVE_NAME = "Local Signature Sandbox Wave";
const SANDBOX_SIGNATURE_WAVE_DESCRIPTION =
  "Local-only signed drop sandbox wave for Playwright.";
const SANDBOX_SIGNATURE_TERMS =
  "Local-only signature sandbox terms. Unsigned drops must not be submitted.";
const CREATED_AT = 1713744000000;
const PREVIEW_URL = "https://example.com/6529-composer-preview";
const publicScope = { group: null };
const requests = [];
let publicWavePreviewReads = 0;
// Keep created groups for the lifetime of the local sandbox process so saved
// wave drafts remain resolvable after the request log is reset between tests.
let sandboxDropReaction = null;
let sandboxWaveGuidelinesEnabled = false;
let sandboxArtistActivityEnabled = false;
let sandboxValidatorSince = null;
let sandboxCollectedStatsEnabled = false;
let sandboxSharedPostSpacingMs = 0;
let sandboxSharedPostFeedEnabled = false;
let sandboxProfileRepRating = null;
let sandboxProfileRepPreviewRating = null;
let sandboxCreatedWaveType = "CHAT";
let sandboxRuleGroupSequence = 0;
const sandboxRuleGroups = new Map();
const sandboxRuleGroupWallets = new Map();
const MAX_REQUEST_BODY_BYTES = 16 * 1024;
// The Transactions pack: the page on, past the identity switch-on, with a
// chain gateway address nothing listens on; the spec answers it in the
// browser.
const isTransactionsSandbox =
  process.env.PLAYWRIGHT_TRANSACTIONS_SANDBOX === "1";
const TRANSACTIONS_GATEWAY = "http://localhost:4397";
// Multi-user end-to-end encrypted messages (D109) for the E2EE pack only.
const isE2eeSandbox = process.env.PLAYWRIGHT_E2EE_SANDBOX === "1";
// A chain gateway address for the in-block pack: nothing listens there; the
// spec answers its requests in the browser. The pack runs waves as moved to
// the 6529 Network, with the sandbox wave among the waves that move. It runs
// past the identity freeze and switch-on too, at the dates staging and
// production use. The chain identity flows stay off.
const isChainInBlockSandbox =
  process.env.PLAYWRIGHT_CHAIN_IN_BLOCK_SANDBOX === "1";
const CHAIN_IN_BLOCK_GATEWAY = "http://localhost:4398";
const CHAIN_IN_BLOCK_NETWORK_ID = `0x${"0".repeat(60)}6529`;
// The identity page pack: two made-up identities on the API, and a chain
// gateway address where nothing listens; the spec answers it in the browser.
// The identity move is done and chain identity is on. The page's switch
// (the Transactions shortcuts) is off, as it ships;
// PLAYWRIGHT_IDENTITY_PAGE_SWITCHES=on turns it on.
const isIdentityPageSandbox =
  process.env.PLAYWRIGHT_IDENTITY_PAGE_SANDBOX === "1";
const isSubscriptionsSandbox =
  process.env.PLAYWRIGHT_SUBSCRIPTIONS_SANDBOX === "1";
const identityPageSwitchesOn =
  process.env.PLAYWRIGHT_IDENTITY_PAGE_SWITCHES === "on";
const identityPageSandbox = isIdentityPageSandbox
  ? require("./identityPageSandbox.cjs")
  : null;
const identityPageFixture = require("./identityPageFixture.json");
const e2eeSandboxApi = isE2eeSandbox
  ? require("./e2ee/e2eeSandboxApi.cjs").createE2eeSandboxApi({ corsHeaders })
  : null;

function encodeJwtPart(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function buildSyntheticJwt() {
  return [
    encodeJwtPart({ alg: "none", typ: "JWT" }),
    encodeJwtPart({
      id: "local-composer-sandbox",
      sub: SANDBOX_WALLET.toLowerCase(),
      iat: 1760000000,
      exp: 2000000000,
      role: null,
    }),
    "",
  ].join(".");
}

const localIdentityOverview = {
  id: SANDBOX_PROFILE_ID,
  handle: SANDBOX_HANDLE,
  pfp: null,
  level: 0,
  classification: "BOT",
  primary_address: SANDBOX_WALLET,
  badges: { profile_wave_id: null },
  context_profile_context: { subscribed: false },
};

const localProfile = {
  id: SANDBOX_PROFILE_ID,
  query: SANDBOX_HANDLE,
  handle: SANDBOX_HANDLE,
  normalised_handle: SANDBOX_HANDLE,
  consolidation_key: isSubscriptionsSandbox ? SANDBOX_WALLET : "",
  display: SANDBOX_HANDLE,
  banner1: null,
  banner2: null,
  pfp: null,
  banner1_color: null,
  banner2_color: null,
  cic: 0,
  rep: 0,
  tdh: 0,
  tdh_rate: 0,
  xtdh: 0,
  xtdh_rate: 0,
  level: 0,
  classification: "BOT",
  sub_classification: null,
  primary_address: SANDBOX_WALLET,
  primary_wallet: SANDBOX_WALLET,
  wallets: [
    {
      wallet: SANDBOX_WALLET,
      display: SANDBOX_WALLET,
      tdh: 0,
      rep: 0,
      cic: 0,
    },
  ],
  subscribed_actions: [],
  archived: false,
  active_main_stage_submission_ids: [],
  winner_main_stage_drop_ids: [],
  artist_of_prevote_cards: [],
  profile_wave_id: null,
  is_wave_creator: false,
};

const sandboxAdminGroup = {
  id: SANDBOX_ADMIN_GROUP_ID,
  name: `Only ${SANDBOX_HANDLE}`,
  created_at: CREATED_AT,
  created_by: localIdentityOverview,
  visible: true,
  is_private: false,
  group: {
    tdh: {
      min: null,
      max: null,
      inclusion_strategy: "TDH",
    },
    rep: {
      min: null,
      max: null,
      direction: "RECEIVED",
      user_identity: null,
      category: null,
    },
    cic: {
      min: null,
      max: null,
      direction: "RECEIVED",
      user_identity: null,
    },
    level: { min: null, max: null },
    owns_nfts: [],
    identity_addresses: [SANDBOX_WALLET],
    excluded_identity_addresses: null,
  },
};

const sandboxPreviewGroup = {
  id: composerSandboxConstants.previewGroupId,
  name: "Active collectors",
  created_at: CREATED_AT,
  created_by: localIdentityOverview,
  visible: true,
  is_private: false,
  group: {
    tdh: { min: 100, max: null, inclusion_strategy: "TDH" },
    rep: {
      min: null,
      max: null,
      direction: "RECEIVED",
      user_identity: null,
      category: null,
    },
    cic: {
      min: null,
      max: null,
      direction: "RECEIVED",
      user_identity: null,
    },
    level: { min: 1, max: null },
    owns_nfts: [],
    identity_group_id: null,
    identity_group_identities_count: 0,
    excluded_identity_group_id: null,
    excluded_identity_group_identities_count: 0,
    is_beneficiary_of_grant_id: null,
    is_beneficiary_of_grant_match_mode: "ANY_TOKEN",
    is_beneficiary_of_grant: null,
  },
};

const sandboxSubmissionGroup = {
  ...sandboxPreviewGroup,
  id: "sandbox-submission-club",
  name: "Sandbox Submission Club",
};

const sandboxGroupMembers = Array.from({ length: 25 }, (_, index) => {
  const memberNumber = index + 1;
  const memberSuffix = String(memberNumber).padStart(2, "0");
  const walletSuffix = memberNumber.toString(16).padStart(40, "0");
  return {
    display: `collector-${memberSuffix}`,
    detail_view_key: `collector-${memberSuffix}`,
    level: (index % 7) + 1,
    tdh: 1500 + index * 125,
    tdh_rate: 0,
    xtdh: index * 20,
    xtdh_rate: 0,
    xtdh_outgoing: 0,
    xtdh_incoming: index * 20,
    combined_tdh: 1500 + index * 145,
    combined_tdh_rate: 0,
    rep: 50 + index * 4,
    cic: 10 + index,
    pfp: null,
    last_activity: CREATED_AT,
    wallet: `0x${walletSuffix}`,
  };
});

// Network Back coverage needs a real second page; group previews keep 25 members.
const sandboxNetworkMembers = Array.from({ length: 100 }, (_, index) => {
  const suffix = String(index + 1).padStart(2, "0");
  return {
    ...sandboxGroupMembers[index % sandboxGroupMembers.length],
    display: `collector-${suffix}`,
    detail_view_key: `collector-${suffix}`,
    wallet: `0x${(index + 1).toString(16).padStart(40, "0")}`,
  };
});

function getSandboxNetworkProfile(pathname) {
  const handle = pathname.split("/").at(-1);
  const member = sandboxNetworkMembers.find(
    (item) => item.detail_view_key === handle
  );
  if (!member) return null;
  const number = Number(handle.slice("collector-".length));
  return {
    ...localProfile,
    id: `00000000-0000-4000-8000-${String(1000 + number).padStart(12, "0")}`,
    query: handle,
    handle,
    normalised_handle: handle,
    display: member.display,
    level: member.level,
    tdh: member.tdh,
    xtdh: member.xtdh,
    rep: member.rep,
    cic: member.cic,
    primary_address: member.wallet,
    primary_wallet: member.wallet,
    wallets: [
      {
        ...localProfile.wallets[0],
        wallet: member.wallet,
        display: member.wallet,
      },
    ],
  };
}

function identityOverview({
  id,
  handle,
  wallet,
  classification = "PSEUDONYM",
}) {
  return {
    id,
    handle,
    pfp: null,
    level: 0,
    classification,
    primary_address: wallet,
    badges: { profile_wave_id: null },
    context_profile_context: { subscribed: false },
  };
}

const dmRecipientIdentity = {
  primary_wallet: SANDBOX_DM_RECIPIENT_WALLET,
  display: "sandbox-recipient.eth",
  handle: SANDBOX_DM_RECIPIENT_HANDLE,
  pfp: null,
  cic: 0,
  rep: 0,
  tdh: 1,
  level: 1,
  classification: "PSEUDONYM",
};

const localWaveMin = {
  id: SANDBOX_WAVE_ID,
  name: "Local Composer Sandbox Wave",
  picture: null,
  description_drop_id: "local-composer-sandbox-description-drop",
  last_drop_time: CREATED_AT,
  authenticated_user_eligible_to_vote: true,
  authenticated_user_eligible_to_participate: true,
  authenticated_user_eligible_to_chat: true,
  authenticated_user_admin: false,
  visibility_group_id: null,
  participation_group_id: null,
  chat_group_id: null,
  voting_group_id: null,
  admin_group_id: null,
  voting_period_start: null,
  voting_period_end: null,
  voting_credit_type: "REP",
  voting_credit_nfts: null,
  admin_drop_deletion_enabled: false,
  forbid_negative_votes: false,
  pinned: false,
  identity_wave: false,
  submission_type: null,
  links_disabled: false,
  wave_author_handle: SANDBOX_HANDLE,
  voting_credit_scope: "WAVE",
};

const localWaveOverview = {
  id: SANDBOX_WAVE_ID,
  name: localWaveMin.name,
  pfp: null,
  description_drop: {
    id: localWaveMin.description_drop_id,
    content: "Local-only composer sandbox wave for Playwright.",
  },
  author: localIdentityOverview,
  created_at: CREATED_AT,
  last_drop_time: CREATED_AT,
  total_drops_count: 1,
  is_private: false,
  is_dm_wave: false,
  has_competition: false,
  has_subwaves: false,
  parent_wave: null,
  links_disabled: false,
  forbid_negative_votes: false,
  context_profile_context: {
    can_chat: true,
    pinned: false,
    muted: false,
    subscribed: false,
    first_unread_drop_serial_no: null,
    unread_drops: 0,
  },
};

const localWave = {
  id: SANDBOX_WAVE_ID,
  ...(isChainInBlockSandbox ? { stays_on_site: false } : {}),
  serial_no: 6529,
  author: localProfile,
  name: localWaveMin.name,
  picture: null,
  created_at: CREATED_AT,
  last_drop_time: CREATED_AT,
  description_drop: {
    id: localWaveMin.description_drop_id,
    serial_no: 1,
    drop_type: "CHAT",
    rank: null,
    wave: localWaveMin,
    author: localProfile,
    created_at: CREATED_AT,
    updated_at: null,
    title: null,
    parts: [],
    parts_count: 1,
    referenced_nfts: [],
    mentioned_users: [],
    mentioned_groups: [],
    mentioned_waves: [],
    metadata: [],
    rating: 0,
    realtime_rating: 0,
    rating_prediction: 0,
    top_raters: [],
    raters_count: 0,
    context_profile_context: null,
    subscribed_actions: [],
    is_signed: false,
    reactions: [],
    boosts: 0,
    is_additional_action_promised: false,
    hide_link_preview: false,
    nft_links: [],
  },
  voting: {
    scope: publicScope,
    credit_type: "REP",
    credit_scope: "WAVE",
    credit_category: null,
    credit_nfts: null,
    creditor: null,
    period: { min: null, max: null },
    signature_required: false,
    authenticated_user_eligible: true,
    forbid_negative_votes: false,
  },
  visibility: { scope: publicScope },
  participation: {
    scope: publicScope,
    no_of_applications_allowed_per_participant: null,
    required_metadata: [],
    required_media: [],
    period: { min: null, max: null },
    signature_required: false,
    authenticated_user_eligible: true,
    terms: null,
    submission_strategy: null,
  },
  chat: {
    scope: publicScope,
    enabled: true,
    links_disabled: false,
    authenticated_user_eligible: true,
    slow_mode_cooldown_ms: null,
    next_drop_allowed: null,
  },
  wave: {
    type: "CHAT",
    winning_threshold: null,
    winning_threshold_min_duration_ms: null,
    max_winners: null,
    max_votes_per_identity_to_drop: null,
    time_lock_ms: null,
    admin_group: publicScope,
    authenticated_user_eligible_for_admin: true,
    decisions_strategy: null,
    next_decision_time: null,
    admin_drop_deletion_enabled: false,
    total_no_of_decisions: null,
    no_of_decisions_done: null,
    no_of_decisions_left: null,
  },
  contributors_overview: [],
  subscribed_actions: [],
  metrics: {
    drops_count: 1,
    latest_drop_timestamp: CREATED_AT,
    first_unread_drop_serial_no: null,
    your_unread_drops_count: 0,
    your_latest_read_timestamp: CREATED_AT,
    muted: false,
    your_participation_drops_count: 0,
  },
  pauses: [],
  pinned: false,
  identity_wave: false,
};

const localDrop = {
  id: SANDBOX_DROP_ID,
  serial_no: 1,
  drop_type: "CHAT",
  author: localIdentityOverview,
  created_at: CREATED_AT,
  updated_at: null,
  title: null,
  content: PREVIEW_URL,
  media: [],
  attachments: [],
  parts_count: 1,
  referenced_nfts: [],
  mentioned_users: [],
  mentioned_groups: [],
  mentioned_waves: [],
  priority_metadata: [],
  metadata: [],
  reactions: [],
  boosts: 0,
  is_signed: false,
  collapse_replies: false,
  hide_link_preview: false,
  moderation: {
    status: "VISIBLE",
    can_view: true,
  },
  context_profile_context: {
    reaction: null,
    boosted: false,
    bookmarked: false,
  },
  submission_context: null,
  reply_to_drop: null,
  nft_links: [],
};

const SANDBOX_EDITED_CHAT_DROP_CONTENT =
  "Local-only chat drop from Playwright. (edited)";

const submittedChatDrop = {
  id: SANDBOX_SUBMITTED_CHAT_DROP_ID,
  serial_no: 2,
  drop_type: "CHAT",
  rank: null,
  wave: localWaveMin,
  author: localProfile,
  created_at: CREATED_AT + 2000,
  updated_at: null,
  title: null,
  parts: [
    {
      part_id: 1,
      content: SANDBOX_CHAT_DROP_CONTENT,
      media: [],
      attachments: [],
      quoted_drop: null,
    },
  ],
  parts_count: 1,
  referenced_nfts: [],
  mentioned_users: [],
  mentioned_groups: [],
  mentioned_waves: [],
  metadata: [],
  rating: 0,
  realtime_rating: 0,
  rating_prediction: 0,
  top_raters: [],
  raters_count: 0,
  context_profile_context: {
    rating: 0,
    min_rating: 0,
    max_rating: 0,
    reaction: null,
    boosted: false,
    bookmarked: false,
    curatable: false,
    curated: false,
  },
  subscribed_actions: [],
  is_signed: false,
  reactions: [],
  boosts: 0,
  is_additional_action_promised: false,
  hide_link_preview: false,
  nft_links: [],
  moderation: {
    status: "VISIBLE",
    can_view: true,
  },
};

const submittedPollDrop = {
  ...submittedChatDrop,
  parts: [
    {
      ...submittedChatDrop.parts[0],
      content: null,
    },
  ],
  poll: {
    id: SANDBOX_SUBMITTED_POLL_ID,
    options: SANDBOX_POLL_OPTIONS.map((option, index) => ({
      option_no: index + 1,
      option_string: option,
      votes: 0,
    })),
    voted: [],
    multichoice: true,
    anonymous: true,
    only_droppers_can_respond: true,
    closing_time: Date.now() + 24 * 60 * 60 * 1000,
    is_open: true,
  },
};

function localProfileMin() {
  return {
    id: localProfile.id,
    handle: localProfile.handle,
    pfp: localProfile.pfp,
    banner1_color: localProfile.banner1_color,
    banner2_color: localProfile.banner2_color,
    cic: localProfile.cic,
    rep: localProfile.rep,
    tdh: localProfile.tdh,
    tdh_rate: localProfile.tdh_rate,
    xtdh: localProfile.xtdh,
    xtdh_rate: localProfile.xtdh_rate,
    level: localProfile.level,
    classification: localProfile.classification,
    sub_classification: localProfile.sub_classification,
    primary_address: localProfile.primary_address,
    subscribed_actions: localProfile.subscribed_actions,
    archived: localProfile.archived,
    active_main_stage_submission_ids:
      localProfile.active_main_stage_submission_ids,
    winner_main_stage_drop_ids: localProfile.winner_main_stage_drop_ids,
    artist_of_prevote_cards: localProfile.artist_of_prevote_cards,
    profile_wave_id: localProfile.profile_wave_id,
    is_wave_creator: localProfile.is_wave_creator,
  };
}

function reactedLocalDrop() {
  return {
    ...localDrop,
    reactions: [
      {
        reaction: SANDBOX_REACTION,
        count: 1,
        profiles: [localProfileMin()],
      },
    ],
    context_profile_context: {
      ...localDrop.context_profile_context,
      reaction: SANDBOX_REACTION,
    },
  };
}

function currentLocalDrop() {
  return sandboxDropReaction === SANDBOX_REACTION
    ? reactedLocalDrop()
    : localDrop;
}

function currentDirectMessageDrop() {
  return {
    ...currentLocalDrop(),
    content: "Synthetic local-only direct message body for Playwright.",
  };
}

const createdWaveMin = {
  ...localWaveMin,
  id: SANDBOX_CREATED_WAVE_ID,
  name: SANDBOX_CREATED_WAVE_NAME,
  description_drop_id: SANDBOX_CREATED_WAVE_DROP_ID,
  admin_group_id: SANDBOX_ADMIN_GROUP_ID,
};

const createdWaveOverview = {
  ...localWaveOverview,
  id: SANDBOX_CREATED_WAVE_ID,
  name: SANDBOX_CREATED_WAVE_NAME,
  description_drop: {
    id: SANDBOX_CREATED_WAVE_DROP_ID,
    content: SANDBOX_CREATED_WAVE_DESCRIPTION,
  },
};

const createdWaveDescriptionDrop = {
  ...localWave.description_drop,
  id: SANDBOX_CREATED_WAVE_DROP_ID,
  wave: createdWaveMin,
  content: SANDBOX_CREATED_WAVE_DESCRIPTION,
  parts: [
    {
      id: 1,
      content: SANDBOX_CREATED_WAVE_DESCRIPTION,
      media: [],
      quoted_drop: null,
    },
  ],
};

const createdWave = {
  ...localWave,
  id: SANDBOX_CREATED_WAVE_ID,
  name: SANDBOX_CREATED_WAVE_NAME,
  description_drop: createdWaveDescriptionDrop,
  wave: {
    ...localWave.wave,
    admin_group: { group: sandboxAdminGroup },
    authenticated_user_eligible_for_admin: true,
  },
};

function currentCreatedWave() {
  return {
    ...createdWave,
    wave: { ...createdWave.wave, type: sandboxCreatedWaveType },
  };
}

const createdWaveDrop = {
  ...localDrop,
  id: SANDBOX_CREATED_WAVE_DROP_ID,
  content: SANDBOX_CREATED_WAVE_DESCRIPTION,
  parts_count: 1,
};

const signatureWaveMin = {
  ...localWaveMin,
  id: SANDBOX_SIGNATURE_WAVE_ID,
  name: SANDBOX_SIGNATURE_WAVE_NAME,
  description_drop_id: SANDBOX_SIGNATURE_WAVE_DESCRIPTION_DROP_ID,
  submission_type: "DROP",
};

const signatureWaveOverview = {
  ...localWaveOverview,
  id: SANDBOX_SIGNATURE_WAVE_ID,
  name: SANDBOX_SIGNATURE_WAVE_NAME,
  description_drop: {
    id: SANDBOX_SIGNATURE_WAVE_DESCRIPTION_DROP_ID,
    content: SANDBOX_SIGNATURE_WAVE_DESCRIPTION,
  },
  total_drops_count: 0,
  has_competition: true,
};

const signatureWaveDescriptionDrop = {
  ...localWave.description_drop,
  id: SANDBOX_SIGNATURE_WAVE_DESCRIPTION_DROP_ID,
  wave: signatureWaveMin,
  content: SANDBOX_SIGNATURE_WAVE_DESCRIPTION,
  parts: [
    {
      id: 1,
      content: SANDBOX_SIGNATURE_WAVE_DESCRIPTION,
      media: [],
      quoted_drop: null,
    },
  ],
};

// This fixture intentionally inherits the local wave's open visibility,
// eligibility, and period gates, then overrides only the Rank+signature fields
// required to exercise the signed-drop branch without adding a write backdoor.
const signatureWave = {
  ...localWave,
  id: SANDBOX_SIGNATURE_WAVE_ID,
  name: SANDBOX_SIGNATURE_WAVE_NAME,
  description_drop: signatureWaveDescriptionDrop,
  participation: {
    ...localWave.participation,
    signature_required: true,
    terms: SANDBOX_SIGNATURE_TERMS,
  },
  wave: {
    ...localWave.wave,
    type: "RANK",
  },
  metrics: {
    ...localWave.metrics,
    drops_count: 0,
    your_participation_drops_count: 0,
  },
};

// Access fixture shared by SSR and client fetches. Only the existing notification
// read acknowledgement is allowed; attempts to post to this wave fail closed.
const accessWave = {
  ...localWave,
  id: SANDBOX_ACCESS_WAVE_ID,
  name: "Local Access Sandbox Wave",
  participation: {
    ...localWave.participation,
    authenticated_user_eligible: false,
    scope: {
      group: {
        id: sandboxSubmissionGroup.id,
        name: sandboxSubmissionGroup.name,
        is_hidden: false,
      },
    },
  },
  wave: { ...localWave.wave, type: "RANK" },
  metrics: { ...localWave.metrics, drops_count: 0 },
};
const accessWaveOverview = {
  ...localWaveOverview,
  id: SANDBOX_ACCESS_WAVE_ID,
  name: accessWave.name,
  total_drops_count: 0,
  has_competition: true,
};

const dmWaveOverview = {
  ...localWaveOverview,
  id: SANDBOX_DM_WAVE_ID,
  name: "Sandbox Direct Message",
  description_drop: {
    id: "local-dm-description-drop",
    content: "Synthetic local-only direct message for Playwright.",
  },
  total_drops_count: 1,
  is_private: true,
  is_dm_wave: true,
};

const notificationWaveOverview = {
  ...localWaveOverview,
  id: SANDBOX_NOTIFICATION_WAVE_ID,
  name: "Sandbox Notifications Wave",
  description_drop: {
    id: "local-notification-description-drop",
    content: "Synthetic local-only notification wave for Playwright.",
  },
  total_drops_count: 2,
};

const notificationWave = {
  ...localWave,
  id: SANDBOX_NOTIFICATION_WAVE_ID,
  name: notificationWaveOverview.name,
  description_drop: {
    ...localWave.description_drop,
    id: notificationWaveOverview.description_drop.id,
    content: notificationWaveOverview.description_drop.content,
  },
  metrics: {
    ...localWave.metrics,
    drops_count: notificationWaveOverview.total_drops_count,
  },
};

const dmWave = {
  ...localWave,
  id: SANDBOX_DM_WAVE_ID,
  name: dmWaveOverview.name,
  description_drop: {
    ...localWave.description_drop,
    id: dmWaveOverview.description_drop.id,
    content: dmWaveOverview.description_drop.content,
  },
  chat: {
    ...localWave.chat,
    scope: { group: { is_direct_message: true } },
  },
  metrics: {
    ...localWave.metrics,
    drops_count: dmWaveOverview.total_drops_count,
  },
};

function notificationDrop({
  id,
  serialNo,
  content,
  author = localIdentityOverview,
}) {
  return {
    ...localDrop,
    id,
    serial_no: serialNo,
    author,
    content,
    created_at: CREATED_AT + serialNo,
    wave: {
      ...localWaveMin,
      id: SANDBOX_NOTIFICATION_WAVE_ID,
      name: notificationWaveOverview.name,
      description_drop_id: notificationWaveOverview.description_drop.id,
    },
  };
}

const mentionDrop = notificationDrop({
  id: SANDBOX_NOTIFICATION_DROP_ID,
  serialNo: 2,
  content: "Mentioned @playwright inside the sandbox notification flow.",
});

// Keep the destination drop content stable while exercising compact title tokens.
mentionDrop.title = "@[playwright] and #[QUORUM]";

const reactionDrop = notificationDrop({
  id: SANDBOX_NOTIFICATION_REACTION_DROP_ID,
  serialNo: 3,
  content: "A sandbox drop with grouped reactions.",
});

const allDropsNotificationDrop = notificationDrop({
  id: SANDBOX_NOTIFICATION_ALL_DROPS_DROP_ID,
  serialNo: 4,
  content: "Sandbox following notification drop.",
});

function notificationIdentity(handle, idSuffix) {
  return identityOverview({
    id: `00000000-0000-4000-8000-000000000${idSuffix}`,
    handle,
    wallet: `0x0000000000000000000000000000000000000${idSuffix}`,
  });
}

const notificationActor = notificationIdentity("sandbox-alice", "541");
const notificationReactorOne = notificationIdentity("sandbox-bob", "542");
const notificationReactorTwo = notificationIdentity("sandbox-carol", "543");
const artworkNotificationDrop = notificationDrop({
  id: "00000000-0000-4000-8000-000000000560",
  serialNo: 5,
  content: "A study of light, motion and shared spaces.",
  author: notificationActor,
});
artworkNotificationDrop.title = "Sandbox artwork";
artworkNotificationDrop.drop_type = "SUBMISSION";
artworkNotificationDrop.wave = notificationWaveOverview;
artworkNotificationDrop.media = [
  {
    url: "https://6529.io/artwork-documentation/examples/an-alteration.png",
    mime_type: "image/png",
  },
];

const artworkCompetition = {
  id: "10000000-0000-4000-8000-000000000001",
  wave_id: SANDBOX_NOTIFICATION_WAVE_ID,
  title: "The Memes – Main Stage",
  description: "Local artwork notification preview.",
  type: "RANK",
  lifecycle: "PUBLISHED",
  computed_phase: "VOTING_OPEN",
  config_version: 1,
  ...structuredClone(competitionRuleDefaults),
  decisions: {
    strategy: null,
    next_decision_time: null,
    winning_min_threshold: null,
    winning_max_threshold: null,
    winning_threshold_min_duration_ms: 0,
    max_winners: null,
    time_lock_ms: null,
  },
  winners: {
    max_winners: null,
    winning_min_threshold: null,
    winning_max_threshold: null,
    winning_threshold_min_duration_ms: 0,
  },
  outcome_config: [],
  presentation: [],
  capabilities: ["MAIN_STAGE"],
  permissions: {
    view: true,
    submit: false,
    vote: false,
    administer: false,
    edit_rules_after_activity: false,
    edit_credit_rules: false,
  },
  created_at: CREATED_AT,
  updated_at: CREATED_AT,
  published_at: CREATED_AT,
  ended_at: null,
  cancelled_at: null,
  archived_at: null,
};
const artworkEntry = {
  id: "20000000-0000-4000-8000-000000000001",
  wave_id: SANDBOX_NOTIFICATION_WAVE_ID,
  competition_id: artworkCompetition.id,
  drop_id: artworkNotificationDrop.id,
  submitter: notificationActor,
  status: "ACTIVE",
  config_version: 1,
  submitted_at: CREATED_AT,
  rank: null,
  won_at: null,
  decision_id: null,
};
const artworkVoteSummary = {
  rating: 100,
  realtime_rating: 100,
  rating_prediction: 100,
  user_vote: 0,
  rank: 1,
  raters_count: 1,
  top_raters: [{ profile: notificationReactorOne, rating: 100 }],
  over_threshold_since_ms: null,
};
const artworkCompetitionPath = `/api/v3/waves/${SANDBOX_NOTIFICATION_WAVE_ID}/competitions/${artworkCompetition.id}`;
const artworkEntryContext = {
  entry: artworkEntry,
  vote_summary: artworkVoteSummary,
  awards: [],
  drop: artworkNotificationDrop,
  metadata: [],
};

const sandboxNotifications = [
  {
    id: 1005,
    cause: "ARTIST_ARTWORK_SUBMITTED",
    created_at: CREATED_AT + 1005,
    read_at: null,
    related_identity: notificationActor,
    related_drops: [artworkNotificationDrop],
    related_wave: notificationWaveOverview,
    additional_context: {
      artist_id: notificationActor.id,
      wave_id: SANDBOX_NOTIFICATION_WAVE_ID,
      drop_id: artworkNotificationDrop.id,
      competition_id: "10000000-0000-4000-8000-000000000001",
      entry_id: "20000000-0000-4000-8000-000000000001",
      competition_title: "The Memes – Main Stage",
      artwork_title: "Sandbox artwork",
      submitted_at: CREATED_AT + 1005,
    },
  },
  {
    id: 1000,
    cause: "ALL_DROPS",
    created_at: CREATED_AT + 1000,
    read_at: null,
    related_identity: notificationActor,
    related_drops: [allDropsNotificationDrop],
    related_wave: notificationWaveOverview,
    additional_context: {},
  },
  {
    id: 1001,
    cause: "IDENTITY_MENTIONED",
    created_at: CREATED_AT + 1001,
    read_at: null,
    related_identity: notificationActor,
    related_drops: [mentionDrop],
    related_wave: notificationWaveOverview,
    additional_context: {},
  },
  {
    id: 1002,
    cause: "DROP_REACTED",
    created_at: CREATED_AT + 1002,
    read_at: null,
    related_identity: notificationReactorOne,
    related_drops: [reactionDrop],
    related_wave: notificationWaveOverview,
    additional_context: { reaction: ":+1:" },
  },
  {
    id: 1003,
    cause: "DROP_REACTED",
    created_at: CREATED_AT + 1003,
    read_at: null,
    related_identity: notificationReactorTwo,
    related_drops: [reactionDrop],
    related_wave: notificationWaveOverview,
    additional_context: { reaction: ":+1:" },
  },
  {
    id: 1004,
    cause: "WAVE_CREATED",
    created_at: CREATED_AT + 1004,
    read_at: null,
    related_identity: notificationActor,
    related_drops: [],
    related_wave: notificationWaveOverview,
    additional_context: { wave_id: SANDBOX_NOTIFICATION_WAVE_ID },
  },
];
const sandboxNotificationIds = new Set(
  sandboxNotifications.map((notification) => String(notification.id))
);
const sandboxNotificationWaveIds = new Set([
  SANDBOX_WAVE_ID,
  SANDBOX_DM_WAVE_ID,
  SANDBOX_NOTIFICATION_WAVE_ID,
  SANDBOX_CREATED_WAVE_ID,
  SANDBOX_SIGNATURE_WAVE_ID,
  SANDBOX_ACCESS_WAVE_ID,
]);

function notificationResponse(searchParams) {
  const causeCsv = searchParams.get("cause");
  const causes = causeCsv
    ? new Set(
        causeCsv
          .split(",")
          .map((cause) => cause.trim())
          .filter(Boolean)
      )
    : null;
  const idLessThan = Number(searchParams.get("id_less_than") ?? NaN);
  const limit = Number(searchParams.get("limit") ?? "30");
  const notifications = (
    causes
      ? sandboxNotifications.filter((notification) =>
          causes.has(notification.cause)
        )
      : sandboxNotifications
  )
    .filter(
      (notification) => Number.isNaN(idLessThan) || notification.id < idLessThan
    )
    .sort((a, b) => b.id - a.id)
    .slice(0, Number.isFinite(limit) && limit > 0 ? limit : 30);

  return {
    unread_count: notifications.filter((notification) => !notification.read_at)
      .length,
    notifications,
  };
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": frontendBaseUrl,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Expose-Headers": "Retry-After",
    "Access-Control-Allow-Headers":
      "authorization, content-type, idempotency-key, x-6529-auth, x-api-key",
    "Access-Control-Allow-Methods":
      "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function writeJson(res, status, json) {
  const body = JSON.stringify(json);
  res.writeHead(status, {
    ...corsHeaders(),
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function writeEmpty(res, status) {
  res.writeHead(status, corsHeaders());
  res.end();
}

function emptyPage() {
  return { data: [], count: 0, page: 1, next: false };
}

function sandboxGroupMembersPage(searchParams, members = sandboxGroupMembers) {
  const query = (searchParams.get("param") ?? "").trim().toLowerCase();
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.max(
    1,
    Number(searchParams.get("page_size") ?? "20") || 20
  );
  const filteredMembers = query
    ? members.filter(
        (member) =>
          member.display.toLowerCase().includes(query) ||
          member.wallet.toLowerCase().includes(query)
      )
    : members;
  const pageStart = (page - 1) * pageSize;

  return {
    data: filteredMembers.slice(pageStart, pageStart + pageSize),
    count: filteredMembers.length,
    page,
    next: pageStart + pageSize < filteredMembers.length,
  };
}

function normalizedPath(url) {
  let pathname = url.pathname;
  while (pathname.length > 1 && pathname.endsWith("/")) {
    pathname = pathname.slice(0, -1);
  }
  return pathname || "/";
}

function isSafeReadMethod(method) {
  return method === "GET" || method === "HEAD";
}

function isDangerousComposerMutation(method, pathname) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    return false;
  }

  return (
    pathname === "/api/drops" ||
    pathname.startsWith("/api/drops/") ||
    pathname.startsWith("/api/drop-media") ||
    pathname.startsWith("/api/attachments")
  );
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEmptyRequestBody(body) {
  return (
    body === null ||
    body === undefined ||
    (isPlainObject(body) && Object.keys(body).length === 0)
  );
}

function isSameAddress(actual, expected) {
  return (
    typeof actual === "string" &&
    actual.toLowerCase() === expected.toLowerCase()
  );
}

function compareStrings(a, b) {
  return a.localeCompare(b);
}

function sortedStrings(values) {
  return [...values].sort(compareStrings);
}

function sortedKeys(value) {
  return Object.keys(value).sort(compareStrings);
}

function isExpectedDirectMessageBody(body) {
  if (!isPlainObject(body)) {
    return false;
  }

  const keys = Object.keys(body);
  return (
    keys.length === 1 &&
    keys[0] === "identity_addresses" &&
    Array.isArray(body.identity_addresses) &&
    body.identity_addresses.length === 1 &&
    isSameAddress(body.identity_addresses[0], SANDBOX_DM_RECIPIENT_WALLET)
  );
}

function isExpectedChatDropPart(part, expectedContent) {
  return (
    hasOnlyKeys(part, ["content", "media", "quoted_drop"]) &&
    part.content === expectedContent &&
    part.quoted_drop === null &&
    Array.isArray(part.media) &&
    part.media.length === 0
  );
}

function isExpectedChatDropParts(parts, hasPoll) {
  if (!Array.isArray(parts)) {
    return false;
  }

  if (hasPoll) {
    return (
      parts.length === 1 &&
      isExpectedChatDropPart(parts[0], SANDBOX_POLL_QUESTION)
    );
  }

  if (parts.length === 1) {
    return (
      isExpectedChatDropPart(parts[0], SANDBOX_CHAT_DROP_CONTENT) ||
      isExpectedChatDropPart(parts[0], SANDBOX_ALL_MENTION_CONTENT)
    );
  }

  return (
    parts.length === 2 &&
    isExpectedChatDropPart(parts[0], SANDBOX_STORM_FIRST_PART) &&
    isExpectedChatDropPart(parts[1], SANDBOX_STORM_SECOND_PART)
  );
}

function isExpectedPoll(poll) {
  return (
    hasOnlyKeys(poll, [
      "anonymous",
      "closing_time",
      "multichoice",
      "only_droppers_can_respond",
      "options",
    ]) &&
    Array.isArray(poll.options) &&
    poll.options.length === SANDBOX_POLL_OPTIONS.length &&
    poll.options.every(
      (option, index) => option === SANDBOX_POLL_OPTIONS[index]
    ) &&
    poll.multichoice === true &&
    poll.anonymous === true &&
    poll.only_droppers_can_respond === true &&
    Number.isFinite(poll.closing_time) &&
    poll.closing_time > Date.now() &&
    poll.closing_time < Date.now() + 48 * 60 * 60 * 1000
  );
}

function isExpectedChatDropSignerAddress(signerAddress) {
  return signerAddress === "" || isSameAddress(signerAddress, SANDBOX_WALLET);
}

// The web sends a plain lowercase UUID with every drop create (API #2318).
function isExpectedClientDropId(clientDropId) {
  return (
    typeof clientDropId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      clientDropId
    )
  );
}

function isExpectedChatDropBody(body) {
  const hasPoll = isPlainObject(body?.poll);
  if (
    !hasOnlyKeys(body, [
      "client_drop_id",
      "drop_type",
      "is_safe_signature",
      "mentioned_groups",
      "mentioned_users",
      "mentioned_waves",
      "metadata",
      "parts",
      ...(hasPoll ? ["poll"] : []),
      "referenced_nfts",
      "signature",
      "signer_address",
      "title",
      "wave_id",
    ])
  ) {
    return false;
  }

  return (
    body.wave_id === SANDBOX_WAVE_ID &&
    isExpectedClientDropId(body.client_drop_id) &&
    body.drop_type === "CHAT" &&
    body.title === null &&
    body.signature === null &&
    body.is_safe_signature === false &&
    isExpectedChatDropSignerAddress(body.signer_address) &&
    isExpectedChatDropParts(body.parts, hasPoll) &&
    (!hasPoll || isExpectedPoll(body.poll)) &&
    Array.isArray(body.referenced_nfts) &&
    body.referenced_nfts.length === 0 &&
    Array.isArray(body.mentioned_users) &&
    body.mentioned_users.length === 0 &&
    Array.isArray(body.mentioned_groups) &&
    (body.parts[0]?.content === SANDBOX_ALL_MENTION_CONTENT
      ? body.mentioned_groups.length === 1 && body.mentioned_groups[0] === "ALL"
      : body.mentioned_groups.length === 0) &&
    Array.isArray(body.mentioned_waves) &&
    body.mentioned_waves.length === 0 &&
    Array.isArray(body.metadata) &&
    body.metadata.length === 0
  );
}

function hasAcceptedDropSubmit() {
  // Every sandbox reset grants one shared /api/drops mutation budget, regardless
  // of which exact allowlisted drop shape consumes it.
  return requests.some(
    (request) =>
      request.method === "POST" &&
      request.path === "/api/drops" &&
      request.kind === "allowed-sandbox-mutation"
  );
}

function hasOnlyKeys(value, expectedKeys) {
  if (!isPlainObject(value)) {
    return false;
  }

  const keys = sortedKeys(value);
  const expected = sortedStrings(expectedKeys);
  return (
    keys.length === expected.length &&
    keys.every((key, index) => key === expected[index])
  );
}

function isExpectedCreateAdminGroupBody(body) {
  if (
    !hasOnlyKeys(body, ["name", "group"]) ||
    body.name !== `Only ${SANDBOX_HANDLE}` ||
    !hasOnlyKeys(body.group, [
      "cic",
      "excluded_identity_addresses",
      "identity_addresses",
      "level",
      "owns_nfts",
      "rep",
      "tdh",
    ])
  ) {
    return false;
  }

  const group = body.group;
  return (
    hasOnlyKeys(group.tdh, ["inclusion_strategy", "max", "min"]) &&
    hasOnlyKeys(group.rep, [
      "category",
      "direction",
      "max",
      "min",
      "user_identity",
    ]) &&
    hasOnlyKeys(group.cic, ["direction", "max", "min", "user_identity"]) &&
    hasOnlyKeys(group.level, ["max", "min"]) &&
    Array.isArray(group.owns_nfts) &&
    group.owns_nfts.length === 0 &&
    Array.isArray(group.identity_addresses) &&
    group.identity_addresses.length === 1 &&
    isSameAddress(group.identity_addresses[0], SANDBOX_WALLET) &&
    group.excluded_identity_addresses === null &&
    group.tdh?.min === null &&
    group.tdh?.max === null &&
    group.tdh?.inclusion_strategy === "TDH" &&
    group.rep?.min === null &&
    group.rep?.max === null &&
    group.rep?.direction === "RECEIVED" &&
    group.rep?.user_identity === null &&
    group.rep?.category === null &&
    group.cic?.min === null &&
    group.cic?.max === null &&
    group.cic?.direction === "RECEIVED" &&
    group.cic?.user_identity === null &&
    group.level?.min === null &&
    group.level?.max === null
  );
}

function isExpectedPublishAdminGroupBody(body) {
  return (
    hasOnlyKeys(body, ["visible", "old_version_id"]) &&
    body.visible === true &&
    body.old_version_id === null
  );
}

function hasOnlyAllowedKeys(value, requiredKeys, optionalKeys = []) {
  if (!isPlainObject(value)) {
    return false;
  }

  const keys = Object.keys(value);
  const allowedKeys = new Set([...requiredKeys, ...optionalKeys]);
  return (
    requiredKeys.every((key) => Object.hasOwn(value, key)) &&
    keys.every((key) => allowedKeys.has(key))
  );
}

function isNullableFiniteNumber(value) {
  return (
    value === null || (typeof value === "number" && Number.isFinite(value))
  );
}

function isNullableString(value) {
  return value === null || typeof value === "string";
}

function isWalletList(value, maximumLength) {
  return (
    value === null ||
    (Array.isArray(value) &&
      value.length <= maximumLength &&
      value.every(
        (address) =>
          typeof address === "string" && /^0x[0-9a-f]{40}$/i.test(address)
      ))
  );
}

function isExpectedNftOwnership(value) {
  return (
    hasOnlyAllowedKeys(value, ["name", "tokens"], ["match_mode"]) &&
    ["MEMES", "MEMELAB", "NEXTGEN", "GRADIENTS"].includes(value.name) &&
    Array.isArray(value.tokens) &&
    value.tokens.length <= 1000 &&
    value.tokens.every((token) => typeof token === "string") &&
    (value.match_mode === undefined ||
      ["ANY_TOKEN", "ALL_TOKENS"].includes(value.match_mode))
  );
}

function hasRuleGroupFilter(group) {
  return (
    (Array.isArray(group.identity_addresses) &&
      group.identity_addresses.length > 0) ||
    (Array.isArray(group.excluded_identity_addresses) &&
      group.excluded_identity_addresses.length > 0) ||
    group.level.min !== null ||
    group.level.max !== null ||
    group.tdh.min !== null ||
    group.tdh.max !== null ||
    group.rep.min !== null ||
    group.rep.max !== null ||
    group.rep.user_identity !== null ||
    group.rep.category !== null ||
    group.cic.min !== null ||
    group.cic.max !== null ||
    group.cic.user_identity !== null ||
    group.owns_nfts.length > 0 ||
    (typeof group.is_beneficiary_of_grant_id === "string" &&
      group.is_beneficiary_of_grant_id.trim().length > 0)
  );
}

function isExpectedCreateRuleGroupBody(body) {
  if (
    !hasOnlyAllowedKeys(body, ["name", "group"], ["is_private"]) ||
    typeof body.name !== "string" ||
    body.name.length === 0 ||
    body.name.length > 250 ||
    !/(?:Visibility|Who can access this wave|Who can view|Who can drop|Who can vote|Who can rate|Who can chat|Admin|Admins)$/.test(
      body.name
    ) ||
    (body.is_private !== undefined && body.is_private !== false) ||
    !hasOnlyAllowedKeys(
      body.group,
      [
        "cic",
        "excluded_identity_addresses",
        "identity_addresses",
        "level",
        "owns_nfts",
        "rep",
        "tdh",
      ],
      ["is_beneficiary_of_grant_id", "is_beneficiary_of_grant_match_mode"]
    )
  ) {
    return false;
  }

  const group = body.group;
  const validTdh =
    hasOnlyKeys(group.tdh, ["inclusion_strategy", "max", "min"]) &&
    isNullableFiniteNumber(group.tdh.min) &&
    isNullableFiniteNumber(group.tdh.max) &&
    ["TDH", "XTDH", "BOTH"].includes(group.tdh.inclusion_strategy);
  const validRep =
    hasOnlyKeys(group.rep, [
      "category",
      "direction",
      "max",
      "min",
      "user_identity",
    ]) &&
    isNullableFiniteNumber(group.rep.min) &&
    isNullableFiniteNumber(group.rep.max) &&
    ["RECEIVED", "SENT"].includes(group.rep.direction) &&
    isNullableString(group.rep.user_identity) &&
    isNullableString(group.rep.category);
  const validCic =
    hasOnlyKeys(group.cic, ["direction", "max", "min", "user_identity"]) &&
    isNullableFiniteNumber(group.cic.min) &&
    isNullableFiniteNumber(group.cic.max) &&
    ["RECEIVED", "SENT"].includes(group.cic.direction) &&
    isNullableString(group.cic.user_identity);
  const validLevel =
    hasOnlyKeys(group.level, ["max", "min"]) &&
    isNullableFiniteNumber(group.level.min) &&
    isNullableFiniteNumber(group.level.max);
  const validGrant =
    (group.is_beneficiary_of_grant_id === undefined ||
      isNullableString(group.is_beneficiary_of_grant_id)) &&
    (group.is_beneficiary_of_grant_match_mode === undefined ||
      ["ANY_TOKEN", "ALL_TOKENS"].includes(
        group.is_beneficiary_of_grant_match_mode
      ));

  return (
    validTdh &&
    validRep &&
    validCic &&
    validLevel &&
    Array.isArray(group.owns_nfts) &&
    group.owns_nfts.length <= 100 &&
    group.owns_nfts.every(isExpectedNftOwnership) &&
    isWalletList(group.identity_addresses, 200) &&
    isWalletList(group.excluded_identity_addresses, 200) &&
    validGrant &&
    hasRuleGroupFilter(group)
  );
}

function createSandboxRuleGroup(body) {
  sandboxRuleGroupSequence += 1;
  const id = `${SANDBOX_RULE_GROUP_ID_PREFIX}${String(
    600 + sandboxRuleGroupSequence
  ).padStart(12, "0")}`;
  const identityCount = body.group.identity_addresses?.length ?? 0;
  const excludedIdentityCount =
    body.group.excluded_identity_addresses?.length ?? 0;
  const group = {
    id,
    name: body.name,
    created_at: CREATED_AT,
    created_by: localIdentityOverview,
    visible: false,
    is_private: false,
    group: {
      tdh: { ...body.group.tdh },
      rep: { ...body.group.rep },
      cic: { ...body.group.cic },
      level: { ...body.group.level },
      owns_nfts: body.group.owns_nfts.map((nft) => ({ ...nft })),
      identity_group_id: identityCount > 0 ? `${id}-included` : null,
      identity_group_identities_count: identityCount,
      excluded_identity_group_id:
        excludedIdentityCount > 0 ? `${id}-excluded` : null,
      excluded_identity_group_identities_count: excludedIdentityCount,
      is_beneficiary_of_grant_id: body.group.is_beneficiary_of_grant_id ?? null,
      is_beneficiary_of_grant_match_mode:
        body.group.is_beneficiary_of_grant_match_mode ?? "ANY_TOKEN",
      is_beneficiary_of_grant: null,
    },
  };

  sandboxRuleGroups.set(id, group);
  sandboxRuleGroupWallets.set(id, {
    included: [...(body.group.identity_addresses ?? [])],
    excluded: [...(body.group.excluded_identity_addresses ?? [])],
  });
  return group;
}

function isGeneratedSandboxRuleGroupId(value) {
  if (
    typeof value !== "string" ||
    !value.startsWith(SANDBOX_RULE_GROUP_ID_PREFIX)
  ) {
    return false;
  }

  const suffix = value.slice(SANDBOX_RULE_GROUP_ID_PREFIX.length);
  return /^\d{12}$/.test(suffix) && Number(suffix) >= 601;
}

function isPersistedPlatformGroupId(value) {
  return (
    typeof value === "string" &&
    value.length <= 128 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*-[A-Za-z0-9_-]{16,32}$/.test(value)
  );
}

function isRecoverableSandboxRuleGroupId(value) {
  // Browser drafts can outlive the sandbox process that created their group.
  // Rebuild a harmless visible placeholder so those local-only drafts remain
  // testable without granting the recovered group any criteria.
  return (
    isGeneratedSandboxRuleGroupId(value) || isPersistedPlatformGroupId(value)
  );
}

function recoverSandboxRuleGroup(id) {
  const recoveredGroup = {
    id,
    name: "Recovered sandbox group",
    created_at: CREATED_AT,
    created_by: localIdentityOverview,
    visible: true,
    is_private: false,
    group: {
      tdh: { min: null, max: null, inclusion_strategy: "TDH" },
      rep: {
        min: null,
        max: null,
        direction: "RECEIVED",
        user_identity: null,
        category: null,
      },
      cic: {
        min: null,
        max: null,
        direction: "RECEIVED",
        user_identity: null,
      },
      level: { min: null, max: null },
      owns_nfts: [],
      identity_group_id: null,
      identity_group_identities_count: 0,
      excluded_identity_group_id: null,
      excluded_identity_group_identities_count: 0,
      is_beneficiary_of_grant_id: null,
      is_beneficiary_of_grant_match_mode: "ANY_TOKEN",
      is_beneficiary_of_grant: null,
    },
  };

  sandboxRuleGroups.set(id, recoveredGroup);
  return recoveredGroup;
}

function getSandboxRuleGroup(id) {
  const existingGroup = sandboxRuleGroups.get(id);
  if (existingGroup) {
    return existingGroup;
  }

  return isRecoverableSandboxRuleGroupId(id)
    ? recoverSandboxRuleGroup(id)
    : null;
}

function ruleGroupIdFromVisibilityPath(pathname) {
  const groupId = pathname.match(/^\/api\/groups\/([^/]+)\/visible$/)?.[1];
  return groupId && sandboxRuleGroups.has(groupId) ? groupId : null;
}

function isKnownSandboxGroupId(value) {
  return (
    value === null ||
    value === SANDBOX_ADMIN_GROUP_ID ||
    value === sandboxPreviewGroup.id ||
    sandboxRuleGroups.has(value) ||
    isRecoverableSandboxRuleGroupId(value)
  );
}

function isExpectedWaveGroupValidationBody(body) {
  const optionalGroupKeys = [
    "admin_group_id",
    "chat_group_id",
    "participation_group_id",
    "voting_group_id",
  ];
  if (
    !hasOnlyAllowedKeys(
      body,
      ["visibility_group_id"],
      [...optionalGroupKeys, "include_authenticated_user_as_admin"]
    ) ||
    !isKnownSandboxGroupId(body.visibility_group_id) ||
    (body.include_authenticated_user_as_admin !== undefined &&
      typeof body.include_authenticated_user_as_admin !== "boolean")
  ) {
    return false;
  }

  return optionalGroupKeys.every(
    (key) => !Object.hasOwn(body, key) || isKnownSandboxGroupId(body[key])
  );
}

function hasNullGroupScope(value) {
  return (
    hasOnlyKeys(value, ["scope"]) &&
    hasOnlyKeys(value.scope, ["group_id"]) &&
    value.scope.group_id === null
  );
}

function hasKnownSandboxGroupScope(value) {
  return (
    isPlainObject(value) &&
    isPlainObject(value.scope) &&
    hasOnlyKeys(value.scope, ["group_id"]) &&
    isKnownSandboxGroupId(value.scope.group_id)
  );
}

function isExpectedOpenEndedPeriod(period) {
  // Chat waves and perpetual rank waves have a start but no end date.
  return (
    hasOnlyKeys(period, ["max", "min"]) &&
    typeof period.min === "number" &&
    Number.isFinite(period.min) &&
    period.min > 0 &&
    period.max === null
  );
}

function isExpectedDescriptionDrop(
  drop,
  expectedContent = SANDBOX_CREATED_WAVE_DESCRIPTION
) {
  if (
    !hasOnlyKeys(drop, [
      "mentioned_users",
      "metadata",
      "parts",
      "referenced_nfts",
      "signature",
      "title",
    ]) ||
    !Array.isArray(drop.parts)
  ) {
    return false;
  }

  return (
    drop.parts.length === 1 &&
    hasOnlyKeys(drop.parts[0], ["content", "media", "quoted_drop"]) &&
    drop.parts[0]?.content === expectedContent &&
    Array.isArray(drop.parts[0]?.media) &&
    drop.parts[0].media.length === 0 &&
    drop.parts[0]?.quoted_drop === null &&
    Array.isArray(drop.referenced_nfts) &&
    drop.referenced_nfts.length === 0 &&
    Array.isArray(drop.mentioned_users) &&
    drop.mentioned_users.length === 0 &&
    Array.isArray(drop.metadata) &&
    drop.metadata.length === 0 &&
    drop.title === null &&
    drop.signature === null
  );
}

function isExpectedBoundedPeriodEndingAt(period, expectedMax) {
  // Scheduled rank waves end when their final winners announcement fires, so
  // the voting/participation periods must close at exactly that timestamp.
  return (
    hasOnlyKeys(period, ["max", "min"]) &&
    typeof period.min === "number" &&
    Number.isFinite(period.min) &&
    period.min > 0 &&
    period.max === expectedMax
  );
}

function isExpectedCreateWaveVotingConfig(
  voting,
  periodCheck = isExpectedOpenEndedPeriod
) {
  return (
    hasOnlyKeys(voting, [
      "credit_category",
      "credit_scope",
      "credit_type",
      "creditor_id",
      "forbid_negative_votes",
      "period",
      "scope",
      "signature_required",
    ]) &&
    hasKnownSandboxGroupScope(voting) &&
    voting.credit_type === "TDH" &&
    voting.credit_scope === "WAVE" &&
    voting.credit_category === null &&
    voting.creditor_id === null &&
    voting.signature_required === false &&
    periodCheck(voting.period) &&
    voting.forbid_negative_votes === false
  );
}

function isExpectedCreateWaveParticipationConfig(
  participation,
  periodCheck = isExpectedOpenEndedPeriod
) {
  return (
    hasOnlyKeys(participation, [
      "no_of_applications_allowed_per_participant",
      "period",
      "required_media",
      "required_metadata",
      "scope",
      "signature_required",
      "terms",
    ]) &&
    hasKnownSandboxGroupScope(participation) &&
    participation.no_of_applications_allowed_per_participant === null &&
    Array.isArray(participation.required_media) &&
    participation.required_media.length === 0 &&
    Array.isArray(participation.required_metadata) &&
    participation.required_metadata.length === 0 &&
    participation.signature_required === false &&
    periodCheck(participation.period) &&
    participation.terms === null
  );
}

function isExpectedCreateWaveChatConfig(chat) {
  return (
    hasOnlyKeys(chat, ["enabled", "links_disabled", "scope"]) &&
    hasKnownSandboxGroupScope(chat) &&
    chat.enabled === true &&
    chat.links_disabled === false
  );
}

function isExpectedCreateWaveConfig(wave) {
  return (
    hasOnlyKeys(wave, [
      "admin_drop_deletion_enabled",
      "admin_group",
      "decisions_strategy",
      "max_votes_per_identity_to_drop",
      "max_winners",
      "time_lock_ms",
      "type",
      "winning_threshold",
      "winning_threshold_min_duration_ms",
    ]) &&
    hasOnlyKeys(wave.admin_group, ["group_id"]) &&
    typeof wave.admin_group.group_id === "string" &&
    isKnownSandboxGroupId(wave.admin_group.group_id) &&
    wave.type === "CHAT" &&
    wave.admin_drop_deletion_enabled === true &&
    wave.winning_threshold === null &&
    wave.winning_threshold_min_duration_ms === null &&
    wave.max_winners === null &&
    wave.max_votes_per_identity_to_drop === null &&
    wave.time_lock_ms === null &&
    wave.decisions_strategy === null
  );
}

function isExpectedCreateWaveHubBody(body) {
  if (
    !isPlainObject(body) ||
    !hasOnlyAllowedKeys(
      body,
      [
        "idempotency_key",
        "name",
        "picture",
        "description_drop",
        "visibility",
        "chat",
        "admin_group",
        "admin_drop_deletion_enabled",
      ],
      ["parent_wave_id"]
    )
  )
    return false;
  const description = body.description_drop?.parts?.[0]?.content;
  return (
    typeof body.idempotency_key === "string" &&
    /^[0-9a-f-]{36}$/i.test(body.idempotency_key) &&
    typeof body.name === "string" &&
    body.name.startsWith("Sandbox ") &&
    body.name.length <= 250 &&
    body.picture === null &&
    typeof description === "string" &&
    description.length <= 100000 &&
    isExpectedDescriptionDrop(body.description_drop, description) &&
    hasKnownSandboxGroupScope(body.visibility) &&
    isExpectedCreateWaveChatConfig(body.chat) &&
    hasOnlyKeys(body.admin_group, ["group_id"]) &&
    isKnownSandboxGroupId(body.admin_group.group_id) &&
    typeof body.admin_drop_deletion_enabled === "boolean" &&
    (body.parent_wave_id === undefined ||
      body.parent_wave_id === SANDBOX_WAVE_ID)
  );
}

function isExpectedResumedDraftChatWaveBody(body) {
  if (
    !hasOnlyKeys(body, [
      "chat",
      "description_drop",
      "outcomes",
      "participation",
      "picture",
      "visibility",
      "voting",
      "wave",
      "name",
    ]) ||
    typeof body.name !== "string" ||
    !body.name.startsWith("Sandbox ") ||
    body.name.length > 255
  ) {
    return false;
  }

  const descriptionContent = body.description_drop?.parts?.[0]?.content;
  return (
    typeof descriptionContent === "string" &&
    descriptionContent.length <= 100_000 &&
    body.picture === null &&
    isExpectedDescriptionDrop(body.description_drop, descriptionContent) &&
    hasOnlyKeys(body.visibility, ["scope"]) &&
    hasKnownSandboxGroupScope(body.visibility) &&
    isExpectedCreateWaveParticipationConfig(body.participation) &&
    isExpectedCreateWaveVotingConfig(body.voting) &&
    isExpectedCreateWaveChatConfig(body.chat) &&
    isExpectedCreateWaveConfig(body.wave) &&
    Array.isArray(body.outcomes) &&
    body.outcomes.length === 0
  );
}

function isExpectedCreateWaveBody(body) {
  if (
    !hasOnlyKeys(body, [
      "chat",
      "description_drop",
      "outcomes",
      "participation",
      "picture",
      "visibility",
      "voting",
      "wave",
      "name",
    ])
  ) {
    return false;
  }

  return (
    body.name === SANDBOX_CREATED_WAVE_NAME &&
    body.picture === null &&
    isExpectedDescriptionDrop(body.description_drop) &&
    hasNullGroupScope(body.visibility) &&
    isExpectedCreateWaveParticipationConfig(body.participation) &&
    isExpectedCreateWaveVotingConfig(body.voting) &&
    isExpectedCreateWaveChatConfig(body.chat) &&
    isExpectedCreateWaveConfig(body.wave) &&
    Array.isArray(body.outcomes) &&
    body.outcomes.length === 0
  );
}

function isExpectedPerpetualRankWaveConfig(wave) {
  // A perpetual rank wave must never carry a decision schedule, an end, or
  // outcome thresholds; anything else is an unsafe mutation.
  return (
    hasOnlyKeys(wave, [
      "admin_drop_deletion_enabled",
      "admin_group",
      "decisions_strategy",
      "max_votes_per_identity_to_drop",
      "max_winners",
      "time_lock_ms",
      "type",
      "winning_threshold",
      "winning_threshold_min_duration_ms",
    ]) &&
    hasOnlyKeys(wave.admin_group, ["group_id"]) &&
    wave.admin_group.group_id === SANDBOX_ADMIN_GROUP_ID &&
    wave.type === "RANK" &&
    wave.admin_drop_deletion_enabled === true &&
    wave.winning_threshold === null &&
    wave.winning_threshold_min_duration_ms === null &&
    wave.max_winners === null &&
    wave.max_votes_per_identity_to_drop === null &&
    wave.time_lock_ms === null &&
    wave.decisions_strategy === null
  );
}

function isExpectedCreatePerpetualRankWaveBody(body) {
  if (
    !hasOnlyKeys(body, [
      "chat",
      "description_drop",
      "outcomes",
      "participation",
      "picture",
      "visibility",
      "voting",
      "wave",
      "name",
    ])
  ) {
    return false;
  }

  return (
    body.name === SANDBOX_PERPETUAL_WAVE_NAME &&
    body.picture === null &&
    isExpectedDescriptionDrop(
      body.description_drop,
      SANDBOX_PERPETUAL_WAVE_DESCRIPTION
    ) &&
    hasNullGroupScope(body.visibility) &&
    isExpectedCreateWaveParticipationConfig(body.participation) &&
    isExpectedCreateWaveVotingConfig(body.voting) &&
    isExpectedCreateWaveChatConfig(body.chat) &&
    isExpectedPerpetualRankWaveConfig(body.wave) &&
    Array.isArray(body.outcomes) &&
    body.outcomes.length === 0
  );
}

function isExpectedScheduledRankWaveConfig(wave) {
  // A scheduled rank wave must carry exactly one non-rolling decision point
  // (the Schedule step's default first announcement) and nothing else.
  return (
    hasOnlyKeys(wave, [
      "admin_drop_deletion_enabled",
      "admin_group",
      "decisions_strategy",
      "max_votes_per_identity_to_drop",
      "max_winners",
      "time_lock_ms",
      "type",
      "winning_threshold",
      "winning_threshold_min_duration_ms",
    ]) &&
    hasOnlyKeys(wave.admin_group, ["group_id"]) &&
    wave.admin_group.group_id === SANDBOX_ADMIN_GROUP_ID &&
    wave.type === "RANK" &&
    wave.admin_drop_deletion_enabled === true &&
    wave.winning_threshold === null &&
    wave.winning_threshold_min_duration_ms === null &&
    wave.max_winners === null &&
    wave.max_votes_per_identity_to_drop === null &&
    wave.time_lock_ms === null &&
    hasOnlyKeys(wave.decisions_strategy, [
      "first_decision_time",
      "is_rolling",
      "subsequent_decisions",
    ]) &&
    typeof wave.decisions_strategy.first_decision_time === "number" &&
    Number.isFinite(wave.decisions_strategy.first_decision_time) &&
    wave.decisions_strategy.first_decision_time > 0 &&
    Array.isArray(wave.decisions_strategy.subsequent_decisions) &&
    wave.decisions_strategy.subsequent_decisions.length === 0 &&
    wave.decisions_strategy.is_rolling === false
  );
}

function isExpectedScheduledRankOutcome(outcome) {
  // The spec configures one manual outcome awarding position 1 only.
  return (
    hasOnlyKeys(outcome, ["description", "distribution", "type"]) &&
    outcome.type === "MANUAL" &&
    outcome.description === SANDBOX_SCHEDULED_OUTCOME_TITLE &&
    Array.isArray(outcome.distribution) &&
    outcome.distribution.length === 1 &&
    hasOnlyKeys(outcome.distribution[0], ["amount", "description"]) &&
    outcome.distribution[0].amount === 1 &&
    outcome.distribution[0].description === SANDBOX_SCHEDULED_OUTCOME_TITLE
  );
}

function isExpectedCreateScheduledRankWaveBody(body) {
  if (
    !hasOnlyKeys(body, [
      "chat",
      "description_drop",
      "outcomes",
      "participation",
      "picture",
      "visibility",
      "voting",
      "wave",
      "name",
    ])
  ) {
    return false;
  }

  if (!isExpectedScheduledRankWaveConfig(body.wave)) {
    return false;
  }

  // The wave closes at its single announcement, so both periods must end at
  // exactly the first (and only) decision time.
  const endsAtDecision = (period) =>
    isExpectedBoundedPeriodEndingAt(
      period,
      body.wave.decisions_strategy.first_decision_time
    );

  return (
    body.name === SANDBOX_SCHEDULED_WAVE_NAME &&
    body.picture === null &&
    isExpectedDescriptionDrop(
      body.description_drop,
      SANDBOX_SCHEDULED_WAVE_DESCRIPTION
    ) &&
    hasNullGroupScope(body.visibility) &&
    isExpectedCreateWaveParticipationConfig(
      body.participation,
      endsAtDecision
    ) &&
    isExpectedCreateWaveVotingConfig(body.voting, endsAtDecision) &&
    isExpectedCreateWaveChatConfig(body.chat) &&
    Array.isArray(body.outcomes) &&
    body.outcomes.length === 1 &&
    isExpectedScheduledRankOutcome(body.outcomes[0])
  );
}

function notificationIdFromPath(pathname) {
  return pathname.match(/^\/api\/notifications\/(\d+)\/read$/)?.[1] ?? null;
}

function notificationWaveIdFromPath(pathname) {
  return (
    pathname.match(/^\/api\/notifications\/wave\/([^/]+)\/read$/)?.[1] ?? null
  );
}

function isExpectedNotificationWaveReadBody(body) {
  if (isEmptyRequestBody(body)) {
    return true;
  }
  if (!isPlainObject(body) || body.request_dm_unread_state !== true) {
    return false;
  }

  const expectedKeys =
    body.read_through_serial_no === undefined
      ? ["request_dm_unread_state"]
      : ["read_through_serial_no", "request_dm_unread_state"];
  return (
    hasOnlyKeys(body, expectedKeys) &&
    (body.read_through_serial_no === undefined ||
      (Number.isInteger(body.read_through_serial_no) &&
        body.read_through_serial_no >= 0))
  );
}

function isSandboxReactionPath(pathname) {
  return pathname === `/api/drops/${SANDBOX_DROP_ID}/reaction`;
}

function isExpectedReactionBody(body) {
  return hasOnlyKeys(body, ["reaction"]) && body.reaction === SANDBOX_REACTION;
}

function isExpectedReactionMutation(method, pathname, body) {
  if (!isSandboxReactionPath(pathname)) {
    return false;
  }

  if (method === "POST") {
    return isExpectedReactionBody(body);
  }

  return method === "DELETE" && isEmptyRequestBody(body);
}

function isExpectedChatDropEditBody(body) {
  if (
    !hasOnlyKeys(body, [
      "parts",
      "title",
      "metadata",
      "referenced_nfts",
      "mentioned_users",
      "mentioned_waves",
      "signature",
    ])
  ) {
    return false;
  }

  if (!Array.isArray(body.parts) || body.parts.length !== 1) {
    return false;
  }

  const part = body.parts[0];
  return (
    isPlainObject(part) &&
    hasOnlyKeys(part, ["content", "quoted_drop", "media"]) &&
    part.content === SANDBOX_EDITED_CHAT_DROP_CONTENT &&
    part.quoted_drop === null &&
    Array.isArray(part.media) &&
    part.media.length === 0 &&
    body.title === null &&
    Array.isArray(body.metadata) &&
    body.metadata.length === 0 &&
    Array.isArray(body.referenced_nfts) &&
    body.referenced_nfts.length === 0 &&
    Array.isArray(body.mentioned_users) &&
    body.mentioned_users.length === 0 &&
    Array.isArray(body.mentioned_waves) &&
    body.mentioned_waves.length === 0 &&
    body.signature === null
  );
}

function isExpectedSessionRefreshBody(body) {
  return (
    hasOnlyKeys(body, ["client_address", "client_type"]) &&
    body.client_type === "web" &&
    typeof body.client_address === "string" &&
    body.client_address.toLowerCase() === SANDBOX_WALLET.toLowerCase()
  );
}

function hasEmptySearchParams(searchParams) {
  return searchParams.toString() === "";
}

function isKnownSandboxMutation(method, pathname, searchParams, body) {
  if (!hasEmptySearchParams(searchParams)) {
    return false;
  }

  if (isExpectedReactionMutation(method, pathname, body)) {
    return true;
  }

  if (method !== "POST") {
    return false;
  }

  if (pathname === "/api/notifications/read") {
    return isEmptyRequestBody(body);
  }

  if (pathname === "/api/auth/session-refresh") {
    return isExpectedSessionRefreshBody(body);
  }

  if (pathname === "/api/auth/session-logout") {
    return (
      hasOnlyKeys(body, ["all_sessions", "client_address", "client_type"]) &&
      body.client_type === "web" &&
      (body.client_address === null ||
        (typeof body.client_address === "string" &&
          /^0x[0-9a-f]{40}$/i.test(body.client_address))) &&
      typeof body.all_sessions === "boolean"
    );
  }

  if (pathname === "/api/drops") {
    // The diagnostics reset bounds this synthetic chat submit to one accepted request.
    return isExpectedChatDropBody(body) && !hasAcceptedDropSubmit();
  }

  if (pathname === `/api/drops/${SANDBOX_SUBMITTED_CHAT_DROP_ID}`) {
    return isExpectedChatDropEditBody(body);
  }

  if (pathname === "/api/groups") {
    return (
      isExpectedCreateAdminGroupBody(body) ||
      isExpectedCreateRuleGroupBody(body)
    );
  }

  if (pathname === `/api/groups/${SANDBOX_ADMIN_GROUP_ID}/visible`) {
    return isExpectedPublishAdminGroupBody(body);
  }

  if (ruleGroupIdFromVisibilityPath(pathname)) {
    return isExpectedPublishAdminGroupBody(body);
  }

  if (pathname === "/api/v3/waves") return isExpectedCreateWaveHubBody(body);

  if (pathname === "/api/waves") {
    return (
      isExpectedCreateWaveBody(body) ||
      isExpectedResumedDraftChatWaveBody(body) ||
      isExpectedCreatePerpetualRankWaveBody(body) ||
      isExpectedCreateScheduledRankWaveBody(body)
    );
  }

  if (pathname === `/api/v2/waves/${SANDBOX_CREATED_WAVE_ID}/metadata`) {
    // A perpetual rank wave submits its outcomes tab as hidden and persists
    // the default proposal-card recipe right after creation. Nothing else is
    // allowed to write wave metadata here.
    return (
      isPlainObject(body) &&
      hasOnlyKeys(body, ["data_key", "data_value"]) &&
      ((body.data_key === "wave_display.outcomes.visible" &&
        body.data_value === "false") ||
        (body.data_key === "wave_display.proposals.card_recipe" &&
          body.data_value ===
            '{"version":1,"layout":"summary","excerpt_max_characters":360,"show_media_thumbnail":true}'))
    );
  }

  const notificationId = notificationIdFromPath(pathname);
  if (notificationId) {
    return (
      sandboxNotificationIds.has(notificationId) && isEmptyRequestBody(body)
    );
  }

  if (pathname === "/api/waves/direct-message/new") {
    return isExpectedDirectMessageBody(body);
  }

  const notificationWaveId = notificationWaveIdFromPath(pathname);
  if (notificationWaveId) {
    return (
      sandboxNotificationWaveIds.has(notificationWaveId) &&
      isExpectedNotificationWaveReadBody(body)
    );
  }

  return false;
}

function classifyRequest(method, pathname, searchParams, body) {
  if (
    method === "POST" &&
    ((pathname === "/api/groups/preview-members" &&
      isPlainObject(body) &&
      isPlainObject(body.group)) ||
      (pathname === "/api/wave-group-validation" &&
        isExpectedWaveGroupValidationBody(body)))
  ) {
    return "api-read";
  }

  // The sandbox allowlist intentionally wins over the broad drop-write guard,
  // but only after exact path, empty-query, and body checks pass.
  if (isKnownSandboxMutation(method, pathname, searchParams, body)) {
    return "allowed-sandbox-mutation";
  }
  if (isDangerousComposerMutation(method, pathname)) {
    return "dangerous-composer-mutation";
  }
  if (!isSafeReadMethod(method)) {
    return "unhandled-mutation";
  }
  if (pathname.startsWith("/api/")) {
    return "api-read";
  }
  return "diagnostic";
}

function loggedRequestBody(pathname, body) {
  if (!isPlainObject(body)) {
    return undefined;
  }

  if (isSandboxReactionPath(pathname)) {
    return {
      reaction: body.reaction,
    };
  }

  if (pathname === "/api/waves/direct-message/new") {
    return {
      identity_addresses: Array.isArray(body.identity_addresses)
        ? body.identity_addresses
        : [],
    };
  }

  if (pathname === "/api/groups") {
    return {
      name: typeof body.name === "string" ? body.name : null,
      identity_addresses: Array.isArray(body.group?.identity_addresses)
        ? body.group.identity_addresses
        : [],
    };
  }

  if (
    pathname === `/api/groups/${SANDBOX_ADMIN_GROUP_ID}/visible` ||
    ruleGroupIdFromVisibilityPath(pathname)
  ) {
    return {
      visible: body.visible,
      old_version_id: body.old_version_id,
    };
  }

  if (pathname === `/api/v2/waves/${SANDBOX_CREATED_WAVE_ID}/metadata`) {
    return {
      data_key: typeof body.data_key === "string" ? body.data_key : null,
      data_value: typeof body.data_value === "string" ? body.data_value : null,
      keys: sortedKeys(body),
    };
  }

  if (pathname === `/api/drops/${SANDBOX_SUBMITTED_CHAT_DROP_ID}`) {
    const firstPart = Array.isArray(body.parts) ? body.parts[0] : null;
    return {
      content: isPlainObject(firstPart) ? firstPart.content : null,
      part_count: Array.isArray(body.parts) ? body.parts.length : 0,
      mentioned_users_count: Array.isArray(body.mentioned_users)
        ? body.mentioned_users.length
        : 0,
      keys: sortedKeys(body),
    };
  }

  if (pathname === "/api/drops") {
    const firstPart = Array.isArray(body.parts) ? body.parts[0] : null;
    return {
      wave_id: typeof body.wave_id === "string" ? body.wave_id : null,
      client_drop_id:
        typeof body.client_drop_id === "string" ? body.client_drop_id : null,
      drop_type: typeof body.drop_type === "string" ? body.drop_type : null,
      content: isPlainObject(firstPart) ? firstPart.content : null,
      poll: isPlainObject(body.poll)
        ? {
            options: body.poll.options,
            multichoice: body.poll.multichoice,
            anonymous: body.poll.anonymous,
            only_droppers_can_respond: body.poll.only_droppers_can_respond,
            closing_time: body.poll.closing_time,
          }
        : null,
      part_count: Array.isArray(body.parts) ? body.parts.length : 0,
      part_contents: Array.isArray(body.parts)
        ? body.parts.map((part) => (isPlainObject(part) ? part.content : null))
        : [],
      part_keys: isPlainObject(firstPart) ? sortedKeys(firstPart) : [],
      media_count: Array.isArray(firstPart?.media) ? firstPart.media.length : 0,
      has_attachments:
        isPlainObject(firstPart) && Object.hasOwn(firstPart, "attachments"),
      referenced_nfts_count: Array.isArray(body.referenced_nfts)
        ? body.referenced_nfts.length
        : 0,
      mentioned_users_count: Array.isArray(body.mentioned_users)
        ? body.mentioned_users.length
        : 0,
      mentioned_groups_count: Array.isArray(body.mentioned_groups)
        ? body.mentioned_groups.length
        : 0,
      mentioned_waves_count: Array.isArray(body.mentioned_waves)
        ? body.mentioned_waves.length
        : 0,
      metadata_count: Array.isArray(body.metadata) ? body.metadata.length : 0,
      metadata_keys: Array.isArray(body.metadata)
        ? body.metadata.map((item) =>
            isPlainObject(item) ? item.data_key : null
          )
        : [],
      signature: body.signature,
      is_safe_signature: body.is_safe_signature,
      signer_address: body.signer_address,
      hide_link_preview: body.hide_link_preview,
      keys: sortedKeys(body),
    };
  }

  if (pathname === "/api/waves" || pathname === "/api/v3/waves") {
    const nativeHub = pathname === "/api/v3/waves";
    const firstPart = Array.isArray(body.description_drop?.parts)
      ? body.description_drop.parts[0]
      : null;
    return {
      name: typeof body.name === "string" ? body.name : null,
      admin_group_id:
        body.admin_group?.group_id ?? body.wave?.admin_group?.group_id ?? null,
      description: isPlainObject(firstPart) ? firstPart.content : null,
      wave_type: nativeHub ? "CHAT" : (body.wave?.type ?? null),
      decisions_strategy: body.wave?.decisions_strategy ?? null,
      voting_period_max: body.voting?.period?.max ?? null,
      participation_period_max: body.participation?.period?.max ?? null,
      outcomes_count: Array.isArray(body.outcomes)
        ? body.outcomes.length
        : null,
      outcomes: Array.isArray(body.outcomes) ? body.outcomes : null,
      keys: sortedKeys(body),
      description_drop_keys: isPlainObject(body.description_drop)
        ? sortedKeys(body.description_drop)
        : [],
      description_part_keys: isPlainObject(firstPart)
        ? sortedKeys(firstPart)
        : [],
      participation_keys: isPlainObject(body.participation)
        ? sortedKeys(body.participation)
        : [],
      voting_keys: isPlainObject(body.voting) ? sortedKeys(body.voting) : [],
      chat_keys: isPlainObject(body.chat) ? sortedKeys(body.chat) : [],
      wave_keys: isPlainObject(body.wave) ? sortedKeys(body.wave) : [],
    };
  }

  return undefined;
}

function recordRequest(method, url, body, headers) {
  const pathname = normalizedPath(url);
  // Count standalone previews and anonymous server reads shared with the
  // chat seed. Browser pagination and signed-in chat reads are separate.
  const limit = url.searchParams.get("limit");
  if (
    method === "GET" &&
    pathname === `/api/v2/waves/${SANDBOX_WAVE_ID}/drops` &&
    (limit === "11" ||
      (limit === "51" && !headers.authorization && !headers["sec-fetch-dest"]))
  ) {
    publicWavePreviewReads += 1;
  }
  if (pathname.startsWith("/__composer-sandbox")) {
    return undefined;
  }
  if (method === "OPTIONS") {
    return undefined;
  }
  const loggedBody = loggedRequestBody(pathname, body);
  const kind = classifyRequest(method, pathname, url.searchParams, body);
  requests.push({
    method,
    path: pathname,
    kind,
    ...(loggedBody === undefined ? {} : { body: loggedBody }),
  });
  return kind;
}

function requestLog() {
  return requests.map((request) => ({ ...request }));
}

function handleDiagnostics(method, pathname, url, res) {
  if (
    pathname === "/__composer-sandbox/collected-stats" &&
    (method === "POST" || method === "DELETE")
  ) {
    sandboxCollectedStatsEnabled = method === "POST";
    return writeJsonResponse(res, { ok: true });
  }

  if (pathname === "/__composer-sandbox/shared-posts" && method === "POST") {
    sandboxSharedPostSpacingMs =
      url.searchParams.get("spacingMs") === "3600000" ? 3600000 : 60000;
    return writeJsonResponse(res, { ok: true });
  }
  if (
    method === "POST" &&
    [
      "/__composer-sandbox/profile-rep",
      "/__composer-sandbox/profile-rep-preview",
    ].includes(pathname)
  ) {
    const rating = Number(url.searchParams.get("rating") ?? Number.NaN);
    if (!Number.isSafeInteger(rating)) {
      writeJson(res, 400, { error: "Expected an integer REP rating." });
      return true;
    }
    if (pathname.endsWith("-preview")) {
      // Keep the interactive preview independent of per-test fixture resets.
      sandboxProfileRepPreviewRating = rating;
    } else {
      sandboxProfileRepRating = rating;
    }
    return writeJsonResponse(res, { ok: true });
  }

  if (
    pathname === "/__composer-sandbox/artist-activity" &&
    (method === "POST" || method === "DELETE")
  ) {
    sandboxArtistActivityEnabled = method === "POST";
    writeJson(res, 200, { ok: true });
    return true;
  }
  if (pathname === "/__composer-sandbox/validator-since") {
    if (method === "DELETE") {
      sandboxValidatorSince = null;
      writeJson(res, 200, { ok: true });
      return true;
    }
    if (method === "POST") {
      const value = Number(url.searchParams.get("value"));
      sandboxValidatorSince = Number.isFinite(value) ? value : null;
      writeJson(res, 200, { ok: true });
      return true;
    }
  }
  if (
    pathname === "/__composer-sandbox/public-preview" &&
    isSafeReadMethod(method)
  ) {
    writeJson(res, 200, { reads: publicWavePreviewReads });
    return true;
  }
  if (pathname === "/__composer-sandbox/requests" && isSafeReadMethod(method)) {
    writeJson(res, 200, { requests: requestLog() });
    return true;
  }
  if (
    pathname === "/__composer-sandbox/shared-post-feed" &&
    method === "POST"
  ) {
    sandboxSharedPostFeedEnabled = true;
    writeJson(res, 200, { ok: true });
    return true;
  }
  if (pathname === "/__composer-sandbox/reset" && method === "POST") {
    requests.length = 0;
    publicWavePreviewReads = 0;
    sandboxDropReaction = null;
    sandboxWaveGuidelinesEnabled = false;
    sandboxArtistActivityEnabled = false;
    sandboxValidatorSince = null;
    sandboxCollectedStatsEnabled = false;
    sandboxSharedPostSpacingMs = 0;
    sandboxSharedPostFeedEnabled = false;
    sandboxProfileRepRating = null;
    sandboxCreatedWaveType = "CHAT";
    for (const notification of sandboxNotifications) {
      notification.read_at = null;
    }
    writeJson(res, 200, { ok: true });
    return true;
  }
  if (pathname === "/__composer-sandbox/guidelines" && method === "POST") {
    sandboxWaveGuidelinesEnabled = true;
    writeJson(res, 200, { ok: true });
    return true;
  }
  return false;
}

function writeJsonResponse(res, payload) {
  writeJson(res, 200, payload);
  return true;
}

function writeEmptyResponse(res, status) {
  writeEmpty(res, status);
  return true;
}

const mockApiExactReadRoutes = new Map([
  [
    `/api/v3/waves/${SANDBOX_NOTIFICATION_WAVE_ID}`,
    () => ({
      id: SANDBOX_NOTIFICATION_WAVE_ID,
      name: notificationWave.name,
      picture: null,
      legacy_primary_competition_id: artworkCompetition.id,
      permissions: { view: true, administer: false, create_competition: false },
    }),
  ],
  [artworkCompetitionPath, () => artworkCompetition],
  [
    `${artworkCompetitionPath}/pauses`,
    () => ({ data: [], has_more: false, next_cursor: null }),
  ],
  [
    `${artworkCompetitionPath}/leaderboard`,
    () => ({
      data: [
        {
          competition_id: artworkCompetition.id,
          entry_id: artworkEntry.id,
          drop_id: artworkNotificationDrop.id,
          rating: 100,
          real_time_rating: 100,
          rank: 1,
          submitted_at: CREATED_AT,
        },
      ],
      cards: [artworkEntryContext],
      has_more: false,
      next_cursor: null,
    }),
  ],
  [`${artworkCompetitionPath}/entries/${artworkEntry.id}`, () => artworkEntry],
  [
    `${artworkCompetitionPath}/entry-contexts`,
    () => ({ competition: artworkCompetition, data: [artworkEntryContext] }),
  ],
  [
    `/api/v3/waves/${SANDBOX_NOTIFICATION_WAVE_ID}/drops/${artworkNotificationDrop.id}/competition-context`,
    () => ({
      competition: artworkCompetition,
      entry: artworkEntry,
      vote_summary: artworkVoteSummary,
    }),
  ],
  [
    `/api/v2/drops/${artworkNotificationDrop.id}`,
    () => ({ drop: artworkNotificationDrop, wave: notificationWaveOverview }),
  ],
  [
    `/api/v2/drops/${artworkNotificationDrop.id}/vote-summary`,
    () => ({
      vote_distribution: {
        positive_total: 100,
        negative_total: 0,
        positive_votes: [{ voter: notificationReactorOne, vote: 100 }],
        negative_votes: [],
      },
    }),
  ],
  [
    "/api/groups",
    () => [
      sandboxPreviewGroup,
      ...Array.from(sandboxRuleGroups.values()).filter(
        (group) => group.visible
      ),
    ],
  ],
  [
    "/api/v2/waves",
    () => ({ data: [localWaveOverview], page: 1, next: false }),
  ],
  ["/api/v2/waves/pinned", () => []],
  ["/api/v2/official-waves", () => [localWaveOverview]],
  [
    "/api/v2/waves/all",
    () => ({
      data: [localWaveOverview],
      next_cursor: null,
      snapshot_expires_at: Date.now() + 900000,
    }),
  ],
  [
    "/api/v2/waves/joined",
    () => ({
      data: [],
      next_cursor: null,
      snapshot_expires_at: Date.now() + 900000,
    }),
  ],
  [
    `/api/v2/waves/${SANDBOX_WAVE_ID}/metadata`,
    () =>
      sandboxWaveGuidelinesEnabled
        ? [
            {
              id: 1,
              data_key: "wave_display.rules.custom",
              data_value: SANDBOX_WAVE_GUIDELINES,
            },
          ]
        : [],
  ],
  [
    `/api/waves/${SANDBOX_DM_WAVE_ID}`,
    () => e2eeSandboxApi?.decorateDirectMessageWave(dmWave) ?? dmWave,
  ],
  [`/api/waves/${SANDBOX_ACCESS_WAVE_ID}`, () => accessWave],
  [
    `/api/v2/waves/${SANDBOX_ACCESS_WAVE_ID}/drops`,
    () => ({ wave: accessWaveOverview, drops: [] }),
  ],
  [
    `/api/v2/waves/${SANDBOX_DM_WAVE_ID}/drops`,
    () => ({ wave: dmWaveOverview, drops: [currentDirectMessageDrop()] }),
  ],
  [`/api/waves/${SANDBOX_NOTIFICATION_WAVE_ID}`, () => notificationWave],
  [
    `/api/v2/waves/${SANDBOX_NOTIFICATION_WAVE_ID}/drops`,
    () => ({
      wave: notificationWaveOverview,
      drops: [mentionDrop, reactionDrop, allDropsNotificationDrop],
    }),
  ],
  [`/api/waves/${SANDBOX_CREATED_WAVE_ID}`, currentCreatedWave],
  [
    `/api/v2/waves/${SANDBOX_CREATED_WAVE_ID}/drops`,
    () => ({ wave: createdWaveOverview, drops: [createdWaveDrop] }),
  ],
  [`/api/waves/${SANDBOX_SIGNATURE_WAVE_ID}`, () => signatureWave],
  [
    `/api/v2/waves/${SANDBOX_SIGNATURE_WAVE_ID}/drops`,
    () => ({ wave: signatureWaveOverview, drops: [] }),
  ],
  [
    `/api/v2/waves/${SANDBOX_SIGNATURE_WAVE_ID}/leaderboard`,
    () => ({
      wave: signatureWaveMin,
      drops: [],
      count: 0,
      page: 1,
      next: false,
    }),
  ],
  ["/api/v2/boosted-drops", () => emptyPage()],
  ["/api/v2/drops", () => emptyPage()],
  ["/api/profile-logs", () => ({ ...emptyPage(), next_cursor: null })],
  ["/api/mention-aliases", () => []],
  ["/api/content-moderation/blocked-profiles", () => []],
  ["/api/feed", () => []],
]);

if (isSubscriptionsSandbox) {
  // Keep the published Website action alongside the owner's other controls.
  const homepage = require("../../ops/workstreams/profile-native-cms-roadmap/phase-1/fixtures/valid/minimal-profile-homepage.package.json");
  const site = JSON.parse(
    JSON.stringify(homepage).replaceAll("punk6529", SANDBOX_HANDLE)
  );
  mockApiExactReadRoutes.set(
    `/api/profile-cms/${SANDBOX_HANDLE}/primary`,
    () => site
  );
}

if (isTransactionsSandbox) {
  // A visitor's Proxy tab must resolve to the same recipient on SSR and in the browser.
  const recipient = "proxyguest";
  const recipientWallet = "0x" + "0a".repeat(20);
  mockApiExactReadRoutes.set("/api/identities/proxyguest", () => ({
    ...localProfile,
    id: "00000000-0000-4000-8000-000000001222",
    query: recipient,
    handle: recipient,
    normalised_handle: recipient,
    display: recipient,
    consolidation_key: recipientWallet,
    primary_wallet: recipientWallet,
    primary_address: recipientWallet,
    wallets: [
      {
        ...localProfile.wallets[0],
        wallet: recipientWallet,
        display: recipientWallet,
      },
    ],
  }));
  // The server read must agree with the signed-in wallet's site handle.
  // Otherwise the profile route redirects to the default sandbox handle.
  const handle = "northlight";
  mockApiExactReadRoutes.set(`/api/identities/${handle}`, () => ({
    ...localProfile,
    query: handle,
    handle,
    normalised_handle: handle,
    display: handle,
  }));
}

function localWaveWithId(waveId) {
  if (waveId === localWave.id) return localWave;
  return {
    ...localWave,
    id: waveId,
    description_drop: {
      ...localWave.description_drop,
      wave: { ...localWave.description_drop.wave, id: waveId },
    },
  };
}

const mockApiPatternReadRoutes = [
  // Empty, deterministic holdings keep owner/visitor Collected QA local.
  {
    pattern: /^\/api\/collected-stats\/[^/]+$/,
    response: () =>
      sandboxCollectedStatsEnabled
        ? {
            boost: 1.76,
            nextgen_balance: 62,
            gradients_balance: 3,
            memes_balance: 5764,
            unique_memes: 578,
            seasons: [
              {
                season: "Season 1",
                total_cards_in_season: 47,
                sets_held: 2,
                partial_set_unique_cards_held: 12,
                total_cards_held: 106,
              },
              {
                season: "Season 2",
                total_cards_in_season: 39,
                sets_held: 1,
                partial_set_unique_cards_held: 5,
                total_cards_held: 44,
              },
            ],
          }
        : {
            boost: 1,
            nextgen_balance: 0,
            gradients_balance: 0,
            memes_balance: 0,
            unique_memes: 0,
            seasons: [],
          },
  },
  {
    pattern: /^\/api\/profiles\/[^/]+\/collected$/,
    response: emptyPage,
  },
  {
    pattern: /^\/api\/new_memes_seasons$/,
    response: () => [
      {
        id: 1,
        start_index: 1,
        end_index: 47,
        count: 47,
        name: "Season 1",
        display: "SZN1",
        boost: 1,
      },
    ],
  },
  {
    pattern: /^\/api\/collect\/catalog$/,
    response: () => ({
      version: "collected-actions",
      chain_id: 1,
      seasons: [
        {
          id: 1,
          name: "Season 1",
          asset_keys: Array.from(
            { length: 47 },
            (_, index) =>
              `1:0x33fd426905f149f8376e227d0c9d3340aad17af1:${index + 1}`
          ),
          current: false,
        },
      ],
      artists: [],
      pebbles_traits: [],
      tdh_snapshot: null,
    }),
  },
  {
    pattern: /^\/api\/collect\/capabilities$/,
    response: () => ({
      version: "collected-actions",
      chain_id: 1,
      profile_scope: "confirmed_consolidation",
      families: ["memes"],
      actions: [],
      provider: "sandbox",
      creator_fees: "SIGNED_ORDER_TERMS",
      platform_fee_bps: 0,
    }),
  },
  {
    pattern: /^\/api\/market\/me\/operations$/,
    response: () => ({ operations: [], next: null }),
  },
  {
    pattern: /^\/api\/collect\/rules$/,
    response: () => ({ rules: [], complete: true }),
  },
  // Current sandbox artworks have no managed collaboration record.
  {
    pattern: /^\/api\/drops\/[^/]+\/collaborations$/,
    response: () => ({
      managed: false,
      closed: false,
      artwork_hash: "",
      terms_version: "",
      acceptance_copy: "",
      terms: null,
      collaborators: [],
      invitations: [],
    }),
  },
  {
    pattern: /^\/api\/profiles\/[^/]+\/(rep|cic)\/overview$/,
    response: () => ({
      total_rep: 0,
      total_cic: 0,
      authenticated_user_contribution: null,
      contributor_count: 0,
      contributors: emptyPage(),
    }),
  },
  { pattern: /^\/api\/profiles\/[^/]+\/cic\/statements$/, response: () => [] },
  {
    pattern: /^\/api\/identities\/following-artist-0$/,
    response: () => ({
      ...localProfile,
      id: "following-0",
      handle: "following-artist-0",
      normalised_handle: "following-artist-0",
      query: "following-artist-0",
      artist_of_prevote_cards: sandboxArtistActivityEnabled ? [1] : [],
      ...(sandboxValidatorSince === null
        ? {}
        : { validator_since: sandboxValidatorSince }),
      wallets: [],
      primary_wallet: "0x0000000000000000000000000000000000000001",
      primary_address: "0x0000000000000000000000000000000000000001",
    }),
  },
  {
    pattern: /^\/api\/waves\/[^/]+$/,
    // Answer with the requested id, as the API does: the wave page
    // redirects when the loaded wave's id differs from the one in the URL.
    response: (pathname) =>
      localWaveWithId(decodeURIComponent(pathname.slice("/api/waves/".length))),
  },
  {
    pattern: /^\/api\/v2\/waves\/[^/]+\/drops$/,
    response: () => ({ wave: localWaveOverview, drops: [currentLocalDrop()] }),
  },
  {
    pattern: /^\/api\/v2\/waves\/[^/]+\/search$/,
    response: () => ({ data: [], page: 1, next: false }),
  },
  {
    pattern: /^\/api\/v2\/waves\/[^/]+\/leaderboard$/,
    response: () => ({
      wave: localWaveMin,
      drops: [],
      count: 0,
      page: 1,
      next: false,
    }),
  },
  { pattern: /^\/api\/v2\/waves\/[^/]+\/polls$/, response: () => emptyPage() },
  { pattern: /^\/api\/waves\/[^/]+\/subwaves$/, response: () => emptyPage() },
  { pattern: /^\/api\/v2\/waves\/[^/]+\/metadata$/, response: () => [] },
  { pattern: /^\/api\/v2\/drops\/[^/]+\/metadata$/, response: () => [] },
  { pattern: /^\/api\/v2\/drops\/[^/]+\/reactions$/, response: () => [] },
  {
    pattern: /^\/api\/identities\/profile-picture$/,
    response: () => ({
      ...localProfile,
      query: "profile-picture",
      handle: "profile-picture",
      normalised_handle: "profile-picture",
      pfp: "https://media.6529.io/ipfs/QmRT2Ur5E1GooeiCWxqToiQXnnok6drPYxuK8J3RLnaMg8",
    }),
  },
  {
    pattern: /^\/api\/identities\/collector-\d+$/,
    response: getSandboxNetworkProfile,
  },
  {
    pattern: /^\/api\/+identities\/[^/]+\/subscriptions$/,
    response: () => ({ actions: [] }),
  },
  { pattern: /^\/api\/identities\/[^/]+$/, response: () => localProfile },
  { pattern: /^\/api\/profiles\/[^/]+\/proxies$/, response: () => [] },
  {
    pattern: /^\/api\/drops\/[^/]+\/curations$/,
    response: () =>
      process.env.PLAYWRIGHT_DROP_MENU_PREVIEW === "1"
        ? [
            {
              id: "00000000-0000-4000-8000-000000000590",
              name: "Demo curation",
              wave_id: SANDBOX_WAVE_ID,
              group_id: SANDBOX_ADMIN_GROUP_ID,
              created_at: CREATED_AT,
              updated_at: CREATED_AT,
              priority_order: 0,
              drop_included: false,
              authenticated_user_can_curate: true,
            },
          ]
        : [],
  },
  { pattern: /^\/api\/waves\/[^/]+\/curations$/, response: () => [] },
];

function handleIdentitySearchRead(pathname, url, res) {
  if (pathname !== "/api/identities") {
    return false;
  }

  const query = url.searchParams.get("search") ?? "";
  const identities = query.trim().length >= 3 ? [dmRecipientIdentity] : [];
  return writeJsonResponse(res, identities);
}

function handleTopCommunityMembersRead(pathname, url, res) {
  if (pathname !== "/api/community-members/top") {
    return false;
  }

  return writeJsonResponse(
    res,
    sandboxGroupMembersPage(
      url.searchParams,
      url.searchParams.has("group_id")
        ? sandboxGroupMembers
        : sandboxNetworkMembers
    )
  );
}

function handleGroupIdentityWalletsRead(pathname, res) {
  const match = pathname.match(
    /^\/api\/groups\/([^/]+)\/identity_groups\/([^/]+)$/
  );
  if (!match) {
    return false;
  }

  const [, groupId, identityGroupId] = match;
  const group = getSandboxRuleGroup(groupId);
  const wallets = sandboxRuleGroupWallets.get(groupId);
  if (!group || !wallets) {
    writeJson(res, 404, { error: "Sandbox identity group not found." });
    return true;
  }

  if (group.group.identity_group_id === identityGroupId) {
    return writeJsonResponse(res, wallets.included);
  }
  if (group.group.excluded_identity_group_id === identityGroupId) {
    return writeJsonResponse(res, wallets.excluded);
  }

  writeJson(res, 404, { error: "Sandbox identity group not found." });
  return true;
}

function handleGroupRead(pathname, res) {
  const groupId = pathname.match(/^\/api\/groups\/([^/]+)$/)?.[1] ?? null;
  if (!groupId) {
    return false;
  }

  let group = getSandboxRuleGroup(groupId);
  if (groupId === SANDBOX_ADMIN_GROUP_ID) {
    group = sandboxAdminGroup;
  } else if (groupId === sandboxPreviewGroup.id) {
    group = sandboxPreviewGroup;
  } else if (groupId === sandboxSubmissionGroup.id) {
    group = sandboxSubmissionGroup;
  }
  if (group) {
    return writeJsonResponse(res, group);
  }

  writeJson(res, 404, { error: "Sandbox group not found." });
  return true;
}

function handleNotificationRead(pathname, url, res) {
  if (pathname === "/api/v2/drops" && url.searchParams.has("ids")) {
    const ids = url.searchParams.get("ids").split(",");
    return writeJsonResponse(res, {
      ...emptyPage(),
      data: ids.includes(artworkNotificationDrop.id)
        ? [artworkNotificationDrop]
        : [],
    });
  }
  if (pathname === "/api/v2/notifications/unread-count") {
    return writeJsonResponse(res, {
      unread_count: sandboxNotifications.filter(
        (notification) => !notification.read_at
      ).length,
    });
  }
  if (pathname !== "/api/v2/notifications") {
    return false;
  }

  return writeJsonResponse(res, notificationResponse(url.searchParams));
}

function handleExactMockApiRead(pathname, res) {
  const response = mockApiExactReadRoutes.get(pathname);
  if (!response) {
    return false;
  }

  return writeJsonResponse(res, response());
}

function handlePatternMockApiRead(pathname, res) {
  // The server render of a new native Wave has no site data to hydrate.
  if (
    isChainInBlockSandbox &&
    pathname === `/api/waves/${composerSandboxConstants.unlistedWaveId}`
  ) {
    writeJson(res, 404, { error: "Wave not listed." });
    return true;
  }
  const route = mockApiPatternReadRoutes.find(({ pattern }) =>
    pattern.test(pathname)
  );
  if (!route) {
    return false;
  }

  return writeJsonResponse(res, route.response(pathname));
}

function handleSharedPostFeedFixture(pathname, url, res) {
  if (
    !sandboxSharedPostFeedEnabled ||
    pathname !== `/api/v2/waves/${SANDBOX_WAVE_ID}/drops`
  ) {
    return false;
  }
  const limit = Math.min(Number(url.searchParams.get("limit")) || 50, 150);
  return writeJsonResponse(res, {
    wave: localWaveOverview,
    drops: Array.from({ length: limit }, (_, index) => {
      const serial = 151 - index;
      return {
        ...currentLocalDrop(),
        id: `00000000-0000-4000-8000-${String(serial + 9000).padStart(12, "0")}`,
        serial_no: serial,
        created_at: 1714000000000 + serial * 60000,
        content: `Shared link fixture post ${serial}`,
      };
    }),
  });
}

// The profile document and the browser can read the same saved fixture.
function handleProfileRepFixture(pathname, res) {
  const currentRating =
    sandboxProfileRepRating ?? sandboxProfileRepPreviewRating;
  if (currentRating === null) return false;
  if (pathname === "/api/profiles/following-artist-0/rep/ratings/received") {
    return writeJsonResponse(res, {
      rep_rates_left_for_rater: 80,
      rating_stats: [
        {
          category: "Artist",
          rating: currentRating,
          contributor_count: 1,
          rater_contribution: currentRating,
        },
      ],
    });
  }
  const rating = {
    total_rep: currentRating,
    contributor_count: 1,
    authenticated_user_contribution: currentRating,
  };
  if (pathname === "/api/profiles/following-artist-0/rep/overview") {
    return writeJsonResponse(res, { ...rating, contributors: emptyPage() });
  }
  if (pathname === "/api/profiles/following-artist-0/rep/categories") {
    return writeJsonResponse(res, {
      ...emptyPage(),
      data: [{ category: "Artist", ...rating, top_contributors: [] }],
      count: 1,
    });
  }
  return false;
}

function handleSharedPostFeedRead(pathname, url, res) {
  if (
    !sandboxSharedPostSpacingMs ||
    pathname !== `/api/v2/waves/${SANDBOX_WAVE_ID}/drops`
  ) {
    return false;
  }
  // Server rendering must see the same history as the shared-link browser
  // fixture, rather than seeding its unrelated default post into that history.
  const template = currentLocalDrop();
  const drops = Array.from({ length: 150 }, (_, index) => {
    const serial = index + 2;
    return {
      ...template,
      id: `00000000-0000-4000-8000-${String(serial + 9000).padStart(12, "0")}`,
      serial_no: serial,
      created_at: 1714000000000 + serial * sandboxSharedPostSpacingMs,
      content: `Shared link fixture post ${serial}`,
    };
  }).reverse();
  return writeJsonResponse(res, {
    wave: localWaveOverview,
    drops: drops.slice(0, Number(url.searchParams.get("limit")) || 50),
  });
}

function handleMockApiRead(method, pathname, url, res) {
  if (!isSafeReadMethod(method)) {
    return false;
  }

  if (
    pathname === "/api/v2/waves" &&
    url.searchParams.get("direct_message") === "true"
  ) {
    return writeJsonResponse(res, {
      data: [dmWaveOverview],
      page: 1,
      next: false,
    });
  }

  if (isTransactionsSandbox) {
    const principal = "0x" + "d7".repeat(32);
    const path = `/api/identities/${principal}`;
    if (pathname === path) {
      writeJson(res, 404, { error: "No site mapping" });
      return true;
    }
    if (pathname === path + "/completed") {
      return writeJsonResponse(res, {
        chain_id: principal,
        network: identityPageFixture.networkId,
        height: 101,
        root: "0x" + "ae".repeat(32),
        created_height: 101,
        finalized_height: 100,
        rep: 112,
        cic: 31,
        level: null,
      });
    }
  }

  if (
    identityPageSandbox?.handleIdentityPageRead(
      pathname,
      url,
      res,
      writeJsonResponse
    )
  ) {
    return true;
  }

  return (
    handleSharedPostFeedRead(pathname, url, res) ||
    handleIdentitySearchRead(pathname, url, res) ||
    handleTopCommunityMembersRead(pathname, url, res) ||
    handleGroupIdentityWalletsRead(pathname, res) ||
    handleGroupRead(pathname, res) ||
    handleNotificationRead(pathname, url, res) ||
    handleProfileRepFixture(pathname, res) ||
    handleSharedPostFeedFixture(pathname, url, res) ||
    handleExactMockApiRead(pathname, res) ||
    handlePatternMockApiRead(pathname, res)
  );
}

function isNotificationMutationPath(pathname) {
  return (
    pathname === "/api/notifications/read" ||
    Boolean(notificationIdFromPath(pathname))
  );
}

const mockApiKnownPostRoutes = [
  {
    matches: (pathname) => pathname === "/api/groups",
    respond: (res, body) =>
      writeJsonResponse(
        res,
        isExpectedCreateAdminGroupBody(body)
          ? { ...sandboxAdminGroup, visible: false }
          : createSandboxRuleGroup(body)
      ),
  },
  {
    matches: (pathname) =>
      pathname === `/api/groups/${SANDBOX_ADMIN_GROUP_ID}/visible`,
    respond: (res) => writeJsonResponse(res, sandboxAdminGroup),
  },
  {
    matches: (pathname) => Boolean(ruleGroupIdFromVisibilityPath(pathname)),
    respond: (res, _body, pathname) => {
      const groupId = ruleGroupIdFromVisibilityPath(pathname);
      const group = sandboxRuleGroups.get(groupId);
      const publishedGroup = { ...group, visible: true };
      sandboxRuleGroups.set(groupId, publishedGroup);
      return writeJsonResponse(res, publishedGroup);
    },
  },
  {
    matches: (pathname) => pathname === "/api/v3/waves",
    respond: (res, body) => {
      sandboxCreatedWaveType = "CHAT";
      return writeJsonResponse(res, {
        id: SANDBOX_CREATED_WAVE_ID,
        name: body.name,
        picture: body.picture,
        legacy_primary_competition_id: null,
        permissions: { view: true, administer: true, create_competition: true },
      });
    },
  },
  {
    matches: (pathname) => pathname === "/api/waves",
    respond: (res, body) => {
      sandboxCreatedWaveType = body.wave.type;
      return writeJsonResponse(res, currentCreatedWave());
    },
  },
  {
    matches: (pathname) =>
      pathname === `/api/v2/waves/${SANDBOX_CREATED_WAVE_ID}/metadata`,
    respond: (res, body) =>
      writeJsonResponse(res, {
        id: 1,
        data_key: body.data_key,
        data_value: body.data_value,
      }),
  },
  {
    matches: (pathname) => Boolean(notificationWaveIdFromPath(pathname)),
    respond: (res, body) =>
      isEmptyRequestBody(body)
        ? writeEmptyResponse(res, 204)
        : writeJsonResponse(res, { dm_unread_state: null }),
  },
  {
    matches: isNotificationMutationPath,
    respond: (res, _body, pathname) => {
      const notificationId = notificationIdFromPath(pathname);
      for (const notification of sandboxNotifications) {
        if (!notificationId || String(notification.id) === notificationId) {
          notification.read_at = Date.now();
        }
      }
      return writeEmptyResponse(res, 204);
    },
  },
  {
    matches: (pathname) => pathname === "/api/auth/session-logout",
    respond: (res) => writeEmptyResponse(res, 204),
  },
  {
    matches: (pathname) => pathname === "/api/auth/session-refresh",
    respond: (res) =>
      writeJsonResponse(res, {
        address: SANDBOX_WALLET,
        role: null,
        access_token: buildSyntheticJwt(),
        access_token_expires_at: new Date(
          Date.now() + 60 * 60 * 1000
        ).toISOString(),
        client_type: "web",
      }),
  },
  {
    matches: (pathname) => pathname === "/api/waves/direct-message/new",
    respond: (res) => writeJsonResponse(res, dmWave),
  },
];

function handleAllowedChatDropPost(method, pathname, body, requestKind, res) {
  if (method !== "POST" || pathname !== "/api/drops") {
    return false;
  }

  if (requestKind !== "allowed-sandbox-mutation") {
    return false;
  }

  if (isPlainObject(body.poll)) {
    return writeJsonResponse(res, submittedPollDrop);
  }

  submittedChatDrop.created_at = Date.now();

  const parts = body.parts.map((part, index) => ({
    part_id: index + 1,
    content: part.content,
    media: [],
    attachments: [],
    quoted_drop: null,
  }));

  return writeJsonResponse(res, {
    ...submittedChatDrop,
    parts,
    parts_count: parts.length,
  });
}

function handleAllowedChatDropEditPost(method, pathname, requestKind, res) {
  if (
    method !== "POST" ||
    pathname !== `/api/drops/${SANDBOX_SUBMITTED_CHAT_DROP_ID}`
  ) {
    return false;
  }

  if (requestKind !== "allowed-sandbox-mutation") {
    return false;
  }

  return writeJsonResponse(res, {
    ...submittedChatDrop,
    updated_at: Date.now(),
    parts: [
      {
        ...submittedChatDrop.parts[0],
        content: SANDBOX_EDITED_CHAT_DROP_CONTENT,
      },
    ],
  });
}

function handleAllowedReactionMutation(method, pathname, url, body, res) {
  if (
    !isSandboxReactionPath(pathname) ||
    !isKnownSandboxMutation(method, pathname, url.searchParams, body)
  ) {
    return false;
  }

  if (method === "POST") {
    sandboxDropReaction = SANDBOX_REACTION;
    return writeJsonResponse(res, reactedLocalDrop());
  }

  if (method === "DELETE") {
    sandboxDropReaction = null;
    return writeEmptyResponse(res, 204);
  }

  return false;
}

function handleKnownSandboxPost(method, pathname, url, body, res) {
  if (method !== "POST") {
    return false;
  }

  if (!isKnownSandboxMutation(method, pathname, url.searchParams, body)) {
    return false;
  }

  const route = mockApiKnownPostRoutes.find(({ matches }) => matches(pathname));
  if (!route) {
    return false;
  }

  return route.respond(res, body, pathname);
}

function handleGroupMembersPreview(method, pathname, url, body, res) {
  if (
    method !== "POST" ||
    pathname !== "/api/groups/preview-members" ||
    !isPlainObject(body) ||
    !isPlainObject(body.group)
  ) {
    return false;
  }

  return writeJsonResponse(res, sandboxGroupMembersPage(url.searchParams));
}

function handleWaveGroupValidation(method, pathname, body, res) {
  if (
    method !== "POST" ||
    pathname !== "/api/wave-group-validation" ||
    !isExpectedWaveGroupValidationBody(body)
  ) {
    return false;
  }

  return writeJsonResponse(res, { valid: true, invalid_roles: [] });
}

function handleMockApi(method, pathname, url, body, res, requestKind) {
  return (
    handleMockApiRead(method, pathname, url, res) ||
    handleGroupMembersPreview(method, pathname, url, body, res) ||
    handleWaveGroupValidation(method, pathname, body, res) ||
    handleAllowedChatDropPost(method, pathname, body, requestKind, res) ||
    handleAllowedChatDropEditPost(method, pathname, requestKind, res) ||
    handleAllowedReactionMutation(method, pathname, url, body, res) ||
    handleKnownSandboxPost(method, pathname, url, body, res)
  );
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_REQUEST_BODY_BYTES) {
        reject(
          new Error("Sandbox request body exceeded the local size limit.")
        );
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
  });
}

async function parseRequestBody(method, req) {
  if (isSafeReadMethod(method)) {
    return undefined;
  }

  const rawBody = await readRequestBody(req);
  if (rawBody.trim().length === 0) {
    return null;
  }

  try {
    return JSON.parse(rawBody);
  } catch {
    return { __unparsed_json: true };
  }
}

async function handleRequest(req, res) {
  const method = (req.method || "GET").toUpperCase();
  const url = new URL(req.url || "/", mockApiOrigin);
  const pathname = normalizedPath(url);

  if (method === "OPTIONS") {
    writeEmpty(res, 204);
    return;
  }

  // E2EE bodies exceed the composer body cap, so this layer reads its own.
  if (await e2eeSandboxApi?.handle(req, res, { method, url, pathname })) {
    return;
  }

  if (handleDiagnostics(method, pathname, url, res)) {
    return;
  }

  let requestBody;
  try {
    requestBody = await parseRequestBody(method, req);
  } catch {
    recordRequest(method, url, { __body_read_error: true }, req.headers);
    writeJson(res, 413, {
      error: "Sandbox request body exceeded the local size limit.",
    });
    return;
  }
  const requestKind = recordRequest(method, url, requestBody, req.headers);

  if (handleMockApi(method, pathname, url, requestBody, res, requestKind)) {
    return;
  }

  if (isDangerousComposerMutation(method, pathname)) {
    writeJson(res, 409, {
      error: "Composer sandbox blocked an unsafe write path.",
    });
    return;
  }

  if (!isSafeReadMethod(method)) {
    writeJson(res, 405, {
      error: "Unhandled mutation in composer sandbox.",
    });
    return;
  }

  writeJson(res, 200, emptyPage());
}

function buildPublicRuntime() {
  const useDevAuth = process.env.USE_DEV_AUTH !== "false";
  return {
    ALLOWLIST_API_ENDPOINT: mockApiOrigin,
    API_ENDPOINT: mockApiOrigin,
    BASE_ENDPOINT: frontendBaseUrl,
    IPFS_GATEWAY_ENDPOINT:
      process.env.IPFS_GATEWAY_ENDPOINT || "https://ipfs.6529.io/ipfs/",
    MEDIA_RESOLVER_ENDPOINT:
      process.env.MEDIA_RESOLVER_ENDPOINT || "https://media.6529.io",
    // Signed posts on too, so device setup offers the combined grant
    // ("Sign to enable both") that the E2EE pack signs in through.
    // Read-state sync between one user's devices (D175) is on too; set the
    // variable to "false" to run the pack without it.
    ...(isTransactionsSandbox
      ? {
          NEXT_PUBLIC_CHAIN_GATEWAY_URL: TRANSACTIONS_GATEWAY,
          NEXT_PUBLIC_CHAIN_NETWORK_ID: `0x${"0".repeat(60)}6529`,
          NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
          NEXT_PUBLIC_FEATURE_TRANSACTIONS_PAGE: "true",
          NEXT_PUBLIC_IDENTITY_FREEZE_AT: "2026-11-29T00:00:00Z",
          NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT: "2026-11-30T02:00:00Z",
        }
      : {}),
    ...(isE2eeSandbox
      ? {
          NEXT_PUBLIC_E2EE_DM_ENABLED: "true",
          NEXT_PUBLIC_E2EE_POLLS_ENABLED: "true",
          NEXT_PUBLIC_FEATURE_SIGNED_MESSAGES: "true",
          NEXT_PUBLIC_E2EE_READ_SYNC:
            process.env.NEXT_PUBLIC_E2EE_READ_SYNC === "false"
              ? "false"
              : "true",
          GIPHY_API_KEY: "e2ee-sandbox-fixture",
        }
      : {}),
    ...(isChainInBlockSandbox
      ? {
          NEXT_PUBLIC_CHAIN_GATEWAY_URL: CHAIN_IN_BLOCK_GATEWAY,
          NEXT_PUBLIC_CHAIN_NETWORK_ID: CHAIN_IN_BLOCK_NETWORK_ID,
          NEXT_PUBLIC_FEATURE_CHAIN_WAVES: "true",
          NEXT_PUBLIC_FEATURE_CHAIN_POLLS: "true",
          NEXT_PUBLIC_WAVES_FREEZE_AT: "2026-01-01T00:00:00Z",
          NEXT_PUBLIC_WAVES_SWITCH_ON_AT: "2026-01-02T00:00:00Z",
          NEXT_PUBLIC_IDENTITY_FREEZE_AT: "2026-11-29T00:00:00Z",
          NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT: "2026-11-30T02:00:00Z",
        }
      : {}),
    ...(isSubscriptionsSandbox
      ? {
          PROFILE_CMS_RUNTIME_ENABLED: "true",
          PROFILE_CMS_RUNTIME_FIXTURE_PRIMARY: "true",
        }
      : {}),
    ...(isIdentityPageSandbox || isSubscriptionsSandbox
      ? {
          // A run may set its own gateway address, which its spec answers.
          NEXT_PUBLIC_CHAIN_GATEWAY_URL:
            process.env.PLAYWRIGHT_IDENTITY_PAGE_GATEWAY_URL?.trim() ||
            identityPageFixture.gateway,
          NEXT_PUBLIC_CHAIN_NETWORK_ID: identityPageFixture.networkId,
          NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
          // Subscription forecasts run on fixed clocks starting in October.
          // The move must already be complete on those clocks, too.
          NEXT_PUBLIC_IDENTITY_FREEZE_AT: isSubscriptionsSandbox
            ? "2026-01-01T00:00:00Z"
            : "2026-11-29T00:00:00Z",
          NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT: isSubscriptionsSandbox
            ? "2026-01-02T00:00:00Z"
            : "2026-11-30T02:00:00Z",
          ...(identityPageSwitchesOn
            ? {
                NEXT_PUBLIC_FEATURE_TRANSACTIONS_PAGE: "true",
              }
            : {}),
        }
      : {}),
    // Sandbox packs run the staging chat configuration (gap-only sync and
    // batched reads); set the variable to "false" to run the production one.
    NEXT_PUBLIC_FEATURE_CHAT_GAP_SYNC:
      process.env.NEXT_PUBLIC_FEATURE_CHAT_GAP_SYNC === "false"
        ? "false"
        : "true",
    NODE_ENV: "development",
    PORT: String(frontendPort),
    WS_ENDPOINT: mockWsOrigin,
    USE_DEV_AUTH: useDevAuth ? "true" : "false",
    DEV_MODE_MEMES_WAVE_ID: composerSandboxConstants.linkedDropMemesWaveId,
    ...(useDevAuth
      ? {
          DEV_MODE_WALLET_ADDRESS: SANDBOX_WALLET,
          DEV_MODE_AUTH_JWT: buildSyntheticJwt(),
        }
      : {}),
  };
}

function startNextDev() {
  const envSchemaBuild = spawnSync(
    process.execPath,
    ["scripts/build-env-schema.cjs"],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
        SEIZE_6529_COMMAND: "1",
      },
      stdio: "inherit",
    }
  );

  if (envSchemaBuild.status !== 0) {
    throw new Error("Failed to build runtime environment schema.");
  }

  const useTurbo = process.env.USE_TURBO !== "false";
  const args = useTurbo
    ? [nextBin, "dev", "-p", String(frontendPort), "-H", frontendHostname]
    : [
        nextBin,
        "dev",
        "--webpack",
        "-p",
        String(frontendPort),
        "-H",
        frontendHostname,
      ];
  const publicRuntime = buildPublicRuntime();
  const env = {
    ...process.env,
    ...publicRuntime,
    __NEXT_EXPERIMENTAL_MCP_SERVER: "true",
    PUBLIC_RUNTIME: JSON.stringify(publicRuntime),
    SEIZE_6529_COMMAND: "1",
    PORT: String(frontendPort),
  };

  return spawn(process.execPath, args, {
    cwd: repoRoot,
    env,
    stdio: "inherit",
  });
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error(`Composer sandbox request failed: ${error.message}`);
    if (res.headersSent) {
      res.destroy();
      return;
    }
    writeJson(res, 500, { error: "Composer sandbox request failed." });
  });
});
let nextChild = null;

server.on("error", (error) => {
  console.error(`Composer sandbox mock API failed: ${error.message}`);
  process.exit(1);
});

server.listen(mockApiPort, "127.0.0.1", () => {
  console.log(`Composer sandbox mock API listening on ${mockApiOrigin}`);
  // Production-built browser acceptance supplies its own Next.js server.
  if (process.env.PLAYWRIGHT_COMPOSER_SANDBOX_API_ONLY === "1") return;
  nextChild = startNextDev();
  nextChild.on("exit", (code) => {
    server.close(() => process.exit(code || 0));
  });
  nextChild.on("error", (error) => {
    console.error(`Failed to start Next.js dev server: ${error.message}`);
    server.close(() => process.exit(1));
  });
});

function shutdown() {
  if (nextChild && !nextChild.killed) {
    nextChild.kill();
  }
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
