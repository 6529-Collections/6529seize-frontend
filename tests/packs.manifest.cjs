// E2E pack manifest: the source of truth for Playwright package scripts,
// deployed-environment pack selection, and generated pack documentation.
//
// Keep this file dependency-free so Node can load it in local tooling and CI
// without a build step or experimental runtime flags. After editing it, run:
//
//   seize run e2e-manifest:sync
//
// Array order is the execution order for manifest-resolved pack groups.

const DESKTOP = "web-desktop-chromium";
const MOBILE = "web-mobile-chromium";
const SIMULATION_PROJECTS = [
  "capacitor-ios-sim",
  "capacitor-android-sim",
  "electron-shell-sim",
];
const SMOKE_SPECS = [
  "tests/home/home.spec.ts",
  "tests/pages/about.spec.ts",
  "tests/pages/the-memes.spec.ts",
];

const LOCAL_SMOKE_SPECS = [
  ...SMOKE_SPECS,
  "tests/home/home-drop-fallback.spec.ts",
];

const STAGING_READONLY_ENV = {
  PLAYWRIGHT_BASE_URL: "https://staging.6529.io",
  PLAYWRIGHT_SKIP_WEB_SERVER: "1",
  PLAYWRIGHT_ENV: "staging",
  PLAYWRIGHT_READONLY: "1",
};

const PRODUCTION_READONLY_ENV = {
  PLAYWRIGHT_BASE_URL: "https://6529.io",
  PLAYWRIGHT_SKIP_WEB_SERVER: "1",
  PLAYWRIGHT_ENV: "production",
  PLAYWRIGHT_READONLY: "1",
};

// Writes throwaway QA data to staging, so the read-only guard is off.
const STAGING_STATEFUL_ENV = {
  PLAYWRIGHT_BASE_URL: "https://staging.6529.io",
  PLAYWRIGHT_SKIP_WEB_SERVER: "1",
  PLAYWRIGHT_ENV: "staging",
  PLAYWRIGHT_READONLY: "0",
};

const COMPOSER_SANDBOX_ENV = {
  PLAYWRIGHT_ENV: "local",
  PLAYWRIGHT_COMPOSER_SANDBOX: "1",
  PLAYWRIGHT_FORCE_WEB_SERVER: "1",
  USE_DEV_AUTH: "true",
  DEV_MODE_WALLET_ADDRESS: "0x0000000000000000000000000000000000000529",
  PLAYWRIGHT_DEV_AUTH_PROFILE_HANDLE: "playwright",
  PLAYWRIGHT_WEB_SERVER_COMMAND: "node tests/support/composerSandboxServer.cjs",
};

const AUTH_SANDBOX_ENV = {
  PLAYWRIGHT_ENV: "local",
  PLAYWRIGHT_AUTH_SANDBOX: "1",
  ...COMPOSER_SANDBOX_ENV,
};

// End-to-end encrypted DMs and groups (D109): several local browsers, each
// a different dev-auth user, against the fake E2EE delivery service mounted
// in the composer sandbox mock API.
const E2EE_SANDBOX_ENV = {
  ...COMPOSER_SANDBOX_ENV,
  PLAYWRIGHT_E2EE_SANDBOX: "1",
  PLAYWRIGHT_BASE_URL: "http://localhost:3299",
  PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3299",
  PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4299",
  NEXT_DEV_DIST_DIR: ".next-playwright-e2ee",
};

const READONLY_SPECS = {
  bookmarks: ["tests/social/bookmarks-readonly.spec.ts"],
  social: ["tests/social/waves-profile-readonly.spec.ts"],
  inputDetection: ["tests/input/win8-touch-latch-readonly.spec.ts"],
  media: [
    "tests/media/media-mint-detail-readonly.spec.ts",
    "tests/artwork-sharing.spec.ts",
  ],
  delegation: ["tests/delegation/delegation-readonly.spec.ts"],
  networkOpenData: [
    "tests/network-open-data/network-open-data-api-readonly.spec.ts",
  ],
  collections: ["tests/collections/nextgen-collections-readonly.spec.ts"],
  publicGroupsTools: [
    "tests/public-groups-tools/public-groups-tools-readonly.spec.ts",
    "tests/public-groups-tools/world-time-zones-readonly.spec.ts",
  ],
  adminGuards: ["tests/admin/admin-destructive-guards-readonly.spec.ts"],
  publicContent: ["tests/content/public-content-readonly.spec.ts"],
  apiDocs: ["tests/api-docs/api-docs-readonly.spec.ts"],
  profileDeepLinks: ["tests/social/profile-deep-links-readonly.spec.ts"],
  // Post-deploy only: it needs a backend that accepts chain ids.
  chainIdRedirects: ["tests/social/chain-id-redirects-readonly.spec.ts"],
  searchWaves: ["tests/social/search-waves-readonly.spec.ts"],
  museumInstitutionalPractice: [
    "tests/museum/institutional-practice-readonly.spec.ts",
  ],
  museumNetworkIa: ["tests/museum/network-ia-readonly.spec.ts"],
  museumAbout: ["tests/museum/about-readonly.spec.ts"],
  museumInsideSystem: ["tests/museum/inside-system-readonly.spec.ts"],
  museumDataArchitecture: ["tests/museum/data-architecture-readonly.spec.ts"],
  museumRights: ["tests/museum/rights-readonly.spec.ts"],
  provenanceGovernance: ["tests/provenance/governance-readonly.spec.ts"],
  museumOnchainPreview: [
    "tests/museum-onchain/onchain-preview-readonly.spec.ts",
  ],
};

function localPack(scriptKey, description, specs, tweaks = {}) {
  return {
    scriptKey,
    description,
    safety: "local",
    environments: ["local"],
    triggers: ["pr-ci", "manual"],
    ...(specs ? { specs } : {}),
    ...tweaks,
    projects: tweaks.projects ?? [DESKTOP, MOBILE],
    workers: tweaks.workers ?? 1,
    timeoutMinutes: tweaks.timeoutMinutes ?? 15,
  };
}

function localReadonlyPack(scriptKey, description, specs, tweaks = {}) {
  return {
    ...localPack(scriptKey, description, specs, tweaks),
    safety: "readonly",
    env: {
      PLAYWRIGHT_READONLY: "1",
      ...tweaks.env,
    },
  };
}

function sandboxPack(scriptKey, description, specs, env, projects = [DESKTOP]) {
  return {
    scriptKey,
    description,
    safety: "sandbox",
    environments: ["local"],
    triggers: ["manual"],
    env,
    specs,
    projects,
    workers: 1,
    traceOff: true,
    timeoutMinutes: 15,
  };
}

function stagingPack(alias, suffix, description, specs, tweaks = {}) {
  return {
    scriptKey: `test:e2e:staging${suffix ? ":" + suffix : ""}`,
    alias,
    description,
    safety: "readonly",
    environments: ["staging"],
    triggers: ["post-deploy", "manual"],
    env: STAGING_READONLY_ENV,
    specs,
    ...tweaks,
    projects: tweaks.projects ?? [DESKTOP, MOBILE],
    workers: tweaks.workers ?? 1,
    timeoutMinutes: tweaks.timeoutMinutes ?? 15,
  };
}

function productionPack(
  suffix,
  description,
  specs,
  triggers = ["cron", "manual", "post-deploy"],
  timeoutMinutes = 15,
  projects = [DESKTOP]
) {
  return {
    scriptKey: `test:e2e:production:${suffix}`,
    alias: suffix,
    description,
    safety: "readonly",
    environments: ["production"],
    triggers,
    env: PRODUCTION_READONLY_ENV,
    specs,
    projects,
    workers: 1,
    timeoutMinutes,
  };
}

function museumPack(pack) {
  return {
    ...pack,
    changeScope: "museum",
  };
}

const PACKS = [
  {
    ...sandboxPack(
      "test:e2e:bookmarks-sandbox",
      "Private bookmark menus, account isolation, and saved-page flow.",
      ["tests/social/bookmarks-sandbox.spec.ts"],
      {
        PLAYWRIGHT_BASE_URL: "http://127.0.0.1:3307",
        PLAYWRIGHT_WEB_SERVER_URL: "http://127.0.0.1:3307",
        PLAYWRIGHT_FORCE_WEB_SERVER: "1",
        PLAYWRIGHT_WEB_SERVER_COMMAND:
          "node tests/support/bookmarksSandboxServer.cjs",
      },
      [DESKTOP, MOBILE]
    ),
    triggers: ["pr-ci", "manual"],
  },
  stagingPack(
    "bookmarks",
    "bookmarks",
    "Private bookmarks route authentication guard.",
    READONLY_SPECS.bookmarks,
    { env: { ...STAGING_READONLY_ENV, USE_DEV_AUTH: "false" } }
  ),
  {
    ...productionPack(
      "bookmarks",
      "Private bookmarks route authentication guard.",
      READONLY_SPECS.bookmarks,
      ["post-deploy", "manual"],
      15,
      [DESKTOP, MOBILE]
    ),
    env: { ...PRODUCTION_READONLY_ENV, USE_DEV_AUTH: "false" },
  },

  {
    scriptKey: "test:e2e",
    description: "Full local suite on the desktop web shell.",
    safety: "local",
    environments: ["local"],
    triggers: ["manual"],
    projects: [DESKTOP],
    timeoutMinutes: 60,
  },
  {
    scriptKey: "test:e2e:all-projects",
    description: "Full local suite across every configured project.",
    safety: "local",
    environments: ["local"],
    triggers: ["manual"],
    timeoutMinutes: 90,
  },
  {
    scriptKey: "test:e2e:ui",
    description: "Playwright UI mode for local debugging.",
    safety: "local",
    environments: ["local"],
    triggers: ["manual"],
    extraArgs: ["--ui"],
    timeoutMinutes: 90,
  },

  {
    ...localPack(
      "test:e2e:smoke",
      "Fast @smoke subset of home, about, and The Memes.",
      LOCAL_SMOKE_SPECS,
      { grep: "@smoke", projects: [DESKTOP] }
    ),
    triggers: ["pr-ci", "manual"],
  },
  {
    ...localPack(
      "test:e2e:critical-shell",
      "Boot and guarded route-shell resilience pack.",
      ["tests/critical-shell"],
      { projects: [DESKTOP] }
    ),
    triggers: ["pr-ci", "manual"],
  },

  {
    ...sandboxPack(
      "test:e2e:wave-feature-usage-sandbox",
      "Wave feature visibility and production SDK privacy with synthetic loopback data.",
      ["tests/social/wave-feature-usage-sandbox.spec.ts"],
      {
        PLAYWRIGHT_BASE_URL: "http://127.0.0.1:3302",
        PLAYWRIGHT_WEB_SERVER_URL: "http://127.0.0.1:3302",
        PLAYWRIGHT_WEB_SERVER_COMMAND:
          "node tests/support/waveFeatureSandboxServer.cjs",
        PLAYWRIGHT_FORCE_WEB_SERVER: "1",
      },
      [DESKTOP, MOBILE]
    ),
    triggers: ["pr-ci", "manual"],
  },
  localReadonlyPack(
    "test:e2e:social-readonly",
    "Waves and profile read-only journeys.",
    READONLY_SPECS.social
  ),
  localReadonlyPack(
    "test:e2e:input-detection-readonly",
    "Windows touch-input detection read-only contract.",
    READONLY_SPECS.inputDetection,
    { projects: [DESKTOP] }
  ),
  localReadonlyPack(
    "test:e2e:media-readonly",
    "Media and mint detail read-only coverage.",
    READONLY_SPECS.media
  ),
  localReadonlyPack(
    "test:e2e:delegation-readonly",
    "Delegation surfaces read-only coverage.",
    READONLY_SPECS.delegation
  ),
  localReadonlyPack(
    "test:e2e:network-open-data-readonly",
    "Network and open-data read-only coverage.",
    READONLY_SPECS.networkOpenData
  ),
  localReadonlyPack(
    "test:e2e:collections-readonly",
    "NextGen and collection read-only coverage.",
    READONLY_SPECS.collections
  ),
  localReadonlyPack(
    "test:e2e:public-groups-tools-readonly",
    "Public tools and removed Groups route read-only coverage.",
    READONLY_SPECS.publicGroupsTools
  ),
  localReadonlyPack(
    "test:e2e:admin-guards-readonly",
    "Admin destructive-action fail-closed guards.",
    READONLY_SPECS.adminGuards
  ),
  localReadonlyPack(
    "test:e2e:public-content-readonly",
    "Public content pages read-only coverage.",
    READONLY_SPECS.publicContent
  ),
  localReadonlyPack(
    "test:e2e:authenticated-shells-readonly",
    "Authenticated route shells with read-only dev auth.",
    ["tests/auth/authenticated-shells-readonly.spec.ts"],
    { traceOff: true }
  ),
  localReadonlyPack(
    "test:e2e:notifications-mutation-guard",
    "Negative contract: notifications must not mutate.",
    ["tests/auth/notifications-mutation-guard.spec.ts"],
    { projects: [DESKTOP], traceOff: true }
  ),
  localReadonlyPack(
    "test:e2e:profile-deep-links-readonly",
    "Profile deep-link redirect coverage.",
    READONLY_SPECS.profileDeepLinks
  ),
  localReadonlyPack(
    "test:e2e:search-waves-readonly",
    "Global and wave-local search coverage.",
    READONLY_SPECS.searchWaves
  ),
  museumPack({
    ...localReadonlyPack(
      "test:e2e:museum-data-architecture",
      "Network Museum data-architecture essays.",
      READONLY_SPECS.museumDataArchitecture,
      { timeoutMinutes: 30 }
    ),
    triggers: ["pr-ci", "manual"],
  }),
  museumPack({
    ...localReadonlyPack(
      "test:e2e:museum-institutional-practice",
      "Network Museum institutional-practice essays and profiles.",
      READONLY_SPECS.museumInstitutionalPractice,
      { timeoutMinutes: 30 }
    ),
    triggers: ["manual"],
  }),
  museumPack({
    ...localReadonlyPack(
      "test:e2e:museum-network-ia",
      "Network Museum catalogue gate: section navigation, two-click reach, work page, and templates.",
      READONLY_SPECS.museumNetworkIa
    ),
    // PR CI runs this spec directly as the always-on Museum lane gate.
    triggers: ["manual"],
  }),
  museumPack(
    localReadonlyPack(
      "test:e2e:museum-about",
      "Network Museum About page readability, policy links, and browser diagnostics.",
      READONLY_SPECS.museumAbout
    )
  ),
  museumPack({
    ...localReadonlyPack(
      "test:e2e:museum-rights",
      "Network Museum rights essays and a work's licence.",
      READONLY_SPECS.museumRights
    ),
    triggers: ["pr-ci", "manual"],
  }),
  // Reads the Museum's live mainnet registry and its Safe from the browser, so it runs on
  // request rather than gating PR CI on a public RPC endpoint.
  {
    ...localReadonlyPack(
      "test:e2e:provenance-governance",
      "Unlinked provenance governance page: mainnet Safe reads and SafeTx building without a wallet.",
      READONLY_SPECS.provenanceGovernance,
      { timeoutMinutes: 15 }
    ),
    triggers: ["manual"],
  },
  // Reads the Museum's live mainnet registry and 6529 IPFS, so it runs on request
  // rather than gating PR CI on a public RPC endpoint.
  {
    ...localReadonlyPack(
      "test:e2e:museum-onchain-preview",
      "On-chain Museum: home registry count, in-browser Verify, and a work's Record proof.",
      READONLY_SPECS.museumOnchainPreview,
      { timeoutMinutes: 20 }
    ),
    triggers: ["manual"],
  },
  museumPack({
    ...localReadonlyPack(
      "test:e2e:museum-inside-system",
      "Network Museum series pages reached from the retired Inside the System explorers.",
      READONLY_SPECS.museumInsideSystem,
      { timeoutMinutes: 30 }
    ),
    triggers: ["pr-ci", "manual"],
  }),

  {
    ...sandboxPack(
      "test:e2e:artwork-documentation-sandbox",
      "Artwork documentation saving and upload recovery through the real editor with isolated HTTP fixtures.",
      ["tests/artwork-documentation/workflow-sandbox.spec.ts"],
      {
        ...COMPOSER_SANDBOX_ENV,
        USE_DEV_AUTH: "false",
        PLAYWRIGHT_BASE_URL: "http://localhost:3295",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3295",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4295",
        PLAYWRIGHT_READONLY: "0",
        NEXT_DEV_DIST_DIR: ".next-playwright-artwork-documentation",
      },
      [DESKTOP, MOBILE]
    ),
    triggers: ["pr-ci", "manual"],
  },
  {
    ...sandboxPack(
      "test:e2e:pdf-attachments-sandbox",
      "PDF attachment scrolling, recovery and touch layout in WebKit.",
      ["tests/media/pdf-attachment-preview-sandbox.spec.ts"],
      {
        ...COMPOSER_SANDBOX_ENV,
        PLAYWRIGHT_BASE_URL: "http://localhost:3296",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3296",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4296",
        NEXT_DEV_DIST_DIR: ".next-playwright-pdf",
        PLAYWRIGHT_WEB_SERVER_COMMAND:
          "node --require ./scripts/prepare-pdfjs-assets.cjs tests/support/composerSandboxServer.cjs",
      },
      ["web-desktop-webkit"]
    ),
    triggers: ["pr-ci", "manual"],
  },
  sandboxPack(
    "test:e2e:composer-sandbox",
    "Waves composer sandbox against the local mock API.",
    ["tests/social/waves-composer-sandbox.spec.ts"],
    COMPOSER_SANDBOX_ENV,
    [DESKTOP, MOBILE]
  ),
  sandboxPack(
    "test:e2e:reaction-sandbox",
    "Drop reaction sandbox against the local mock API.",
    ["tests/social/wave-reaction-sandbox.spec.ts"],
    AUTH_SANDBOX_ENV,
    [DESKTOP, MOBILE, "capacitor-ios-sim"]
  ),
  sandboxPack(
    "test:e2e:edit-drop-sandbox",
    "Drop edit sandbox against the local mock API.",
    ["tests/social/wave-edit-drop-sandbox.spec.ts"],
    COMPOSER_SANDBOX_ENV,
    [DESKTOP, MOBILE]
  ),
  {
    ...sandboxPack(
      "test:e2e:native-competition-sandbox",
      "Native competition context, parallel budgets and navigation against the local mock API.",
      [
        "tests/social/native-competition-sandbox.spec.ts",
        "tests/social/wave-notification-settings-sandbox.spec.ts",
        "tests/social/wave-switch-loading.spec.ts",
        "tests/social/wave-loading-sandbox.spec.ts",
        "tests/social/chat-render-budget-sandbox.spec.ts",
        "tests/social/wave-live-unread-sandbox.spec.ts",
        "tests/social/wave-media-processing-sandbox.spec.ts",
        "tests/social/wave-time-zone-sandbox.spec.ts",
        "tests/social/android-back-sandbox.spec.ts",
        "tests/social/mobile-gestures-sandbox.spec.ts",
        "tests/social/wave-share-image-sandbox.spec.ts",
      ],
      {
        ...AUTH_SANDBOX_ENV,
        PLAYWRIGHT_BASE_URL: "http://localhost:3297",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3297/api/version",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4297",
        NEXT_DEV_DIST_DIR: ".next-playwright-native-competition",
      },
      [DESKTOP, MOBILE]
    ),
    triggers: ["pr-ci", "manual"],
    // CI keeps the config's on-first-retry trace so failed runs can be
    // diagnosed; the sandbox API is mocked and signs in with a synthetic token.
    traceOff: false,
  },
  sandboxPack(
    "test:e2e:chain-in-block-sandbox",
    "The 6529 Network: a wave entry held until final, a vote told back in a block, and proxy TDH reads.",
    [
      "tests/social/chain-in-block-sandbox.spec.ts",
      "tests/social/proxy-tdh-sandbox.spec.ts",
    ],
    {
      ...AUTH_SANDBOX_ENV,
      PLAYWRIGHT_CHAIN_IN_BLOCK_SANDBOX: "1",
      PLAYWRIGHT_BASE_URL: "http://localhost:3331",
      PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3331/api/version",
      PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4331",
      NEXT_DEV_DIST_DIR: ".next-playwright-chain-in-block",
    }
  ),
  {
    ...sandboxPack(
      "test:e2e:profile-block-sandbox",
      "An open profile updates for the recipient and a visitor when a block lands or changes.",
      ["tests/social/identity-page-renders-sandbox.spec.ts"],
      {
        ...AUTH_SANDBOX_ENV,
        USE_DEV_AUTH: "false",
        PLAYWRIGHT_IDENTITY_PAGE_SANDBOX: "1",
        PLAYWRIGHT_BASE_URL: "http://localhost:3333",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3333/api/version",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4333",
        NEXT_DEV_DIST_DIR: ".next-playwright-profile-block",
      }
    ),
    grep: "canonical",
  },
  sandboxPack(
    "test:e2e:transactions-sandbox",
    "Send, Claim, Ask, transaction forms, signing reviews and records on the mock chain gateway.",
    [
      "tests/social/transactions-sandbox.spec.ts",
      "tests/social/identity-confirm-renders-sandbox.spec.ts",
      "tests/social/transactions-do-burn.spec.ts",
      "tests/social/proxy-tdh-owner-sandbox.spec.ts",
    ],
    {
      ...AUTH_SANDBOX_ENV,
      PLAYWRIGHT_TRANSACTIONS_SANDBOX: "1",
      PLAYWRIGHT_BASE_URL: "http://localhost:3337",
      PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3337/api/version",
      PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4337",
      NEXT_DEV_DIST_DIR: ".next-playwright-transactions",
    }
  ),
  {
    ...sandboxPack(
      "test:e2e:submission-artwork-sandbox",
      "Submission artwork loading, GIF animation and HD controls in an isolated media sandbox.",
      ["tests/media/submission-artwork-sandbox.spec.ts"],
      {
        ...AUTH_SANDBOX_ENV,
        PLAYWRIGHT_BASE_URL: "http://localhost:3297",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3297",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4297",
        NEXT_DEV_DIST_DIR: ".next-playwright-submission-artwork",
      },
      [DESKTOP, MOBILE]
    ),
    triggers: ["pr-ci", "manual"],
  },
  {
    ...sandboxPack(
      "test:e2e:image-viewer-layout-sandbox",
      "Image viewer background geometry, focus restoration and gallery navigation in Chromium and WebKit.",
      ["tests/media/image-viewer-layout-sandbox.spec.ts"],
      {
        ...AUTH_SANDBOX_ENV,
        PLAYWRIGHT_BASE_URL: "http://localhost:3297",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3297",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4297",
        NEXT_DEV_DIST_DIR: ".next-playwright-submission-artwork",
      },
      [DESKTOP, MOBILE, "web-desktop-webkit"]
    ),
    triggers: ["pr-ci", "manual"],
  },
  sandboxPack(
    "test:e2e:signature-sandbox",
    "Signed participation sandbox that fails closed unsigned.",
    ["tests/social/wave-signature-sandbox.spec.ts"],
    AUTH_SANDBOX_ENV
  ),
  {
    ...sandboxPack(
      "test:e2e:session-recovery-sandbox",
      "Expired session cold-start and foreground recovery against the local mock API.",
      ["tests/auth/session-recovery-sandbox.spec.ts"],
      {
        ...AUTH_SANDBOX_ENV,
        USE_DEV_AUTH: "false",
        NEXT_DEV_DIST_DIR: ".next-playwright-session-recovery",
      },
      [DESKTOP, MOBILE]
    ),
    triggers: ["pr-ci", "manual"],
  },
  sandboxPack(
    "test:e2e:auth-sandbox",
    "Aggregate authenticated sandbox pack.",
    [
      "tests/social/waves-composer-sandbox.spec.ts",
      "tests/social/wave-edit-drop-sandbox.spec.ts",
      "tests/social/wave-reaction-sandbox.spec.ts",
      "tests/auth/notifications-sandbox.spec.ts",
      "tests/social/direct-message-sandbox.spec.ts",
      "tests/social/create-wave-sandbox.spec.ts",
      "tests/social/wave-signature-sandbox.spec.ts",
    ],
    AUTH_SANDBOX_ENV
  ),
  {
    ...sandboxPack(
      "test:e2e:wave-link-preview-sandbox",
      "Embedded wave previews and profile-wave badge sheets and hover cards.",
      [
        "tests/social/wave-link-preview-sandbox.spec.ts",
        "tests/social/curation-wave-preview-sandbox.spec.ts",
      ],
      {
        ...AUTH_SANDBOX_ENV,
        NEXT_DEV_DIST_DIR: ".next-playwright-wave-link-preview",
        PLAYWRIGHT_BASE_URL: "http://localhost:3316",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3316",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4316",
      },
      [DESKTOP, MOBILE]
    ),
    triggers: ["pr-ci", "manual"],
  },
  sandboxPack(
    "test:e2e:notifications-inbox-sandbox",
    "Desktop notification preview, explicit read actions, and mobile navigation.",
    ["tests/auth/notifications-inbox-sandbox.spec.ts"],
    {
      ...AUTH_SANDBOX_ENV,
      NEXT_DEV_DIST_DIR: ".next-playwright-notifications-inbox",
      PLAYWRIGHT_BASE_URL: "http://localhost:3309",
      PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3309",
      PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4309",
    },
    [DESKTOP, MOBILE]
  ),
  {
    ...sandboxPack(
      "test:e2e:profile-following-sandbox",
      "Profile editing, Following, artist artwork alerts and REP editing dialogs, permissions and recovery.",
      [
        "tests/social/profile-following-sandbox.spec.ts",
        "tests/social/profile-rep-edit-sandbox.spec.ts",
        "tests/social/profile-about-sandbox.spec.ts",
        "tests/social/profile-proxy-sandbox.spec.ts",
      ],
      {
        ...AUTH_SANDBOX_ENV,
        USE_DEV_AUTH: "false",
        NEXT_DEV_DIST_DIR: ".next-playwright-following",
      },
      [DESKTOP, MOBILE, "capacitor-ios-sim", "capacitor-android-sim"]
    ),
    triggers: ["pr-ci", "manual"],
  },
  {
    ...sandboxPack(
      "test:e2e:subscription-status-sandbox",
      "Subscription status explanations, funding controls, recovery and native purchasing gates.",
      ["tests/social/subscription-status-sandbox.spec.ts"],
      {
        ...AUTH_SANDBOX_ENV,
        USE_DEV_AUTH: "false",
        PLAYWRIGHT_SUBSCRIPTIONS_SANDBOX: "1",
        NEXTGEN_CHAIN_ID: "1",
        PLAYWRIGHT_BASE_URL: "http://localhost:3327",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3327/api/version",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4327",
        NEXT_DEV_DIST_DIR: ".next-playwright-subscription-status",
      },
      [DESKTOP, MOBILE, "capacitor-ios-sim", "capacitor-android-sim"]
    ),
    triggers: ["pr-ci", "manual"],
  },
  {
    ...sandboxPack(
      "test:e2e:profile-nic-sandbox",
      "Profile NIC activity filtering and cursor navigation across desktop, tablet and mobile.",
      ["tests/social/profile-nic-activity-sandbox.spec.ts"],
      {
        ...AUTH_SANDBOX_ENV,
        USE_DEV_AUTH: "false",
        NEXTGEN_CHAIN_ID: "1",
        PLAYWRIGHT_BASE_URL: "http://localhost:3304",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3304",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4304",
        NEXT_DEV_DIST_DIR: ".next-playwright-nic",
      },
      [DESKTOP]
    ),
    triggers: ["pr-ci", "manual"],
  },
  {
    ...sandboxPack(
      "test:e2e:wave-creation-sandbox",
      "Wave creation, permissions, and draft recovery on desktop and mobile.",
      ["tests/social/create-wave-sandbox.spec.ts"],
      {
        ...AUTH_SANDBOX_ENV,
        PLAYWRIGHT_BASE_URL: "http://localhost:3298",
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3298/api/version",
        PLAYWRIGHT_COMPOSER_SANDBOX_API_PORT: "4298",
        NEXT_DEV_DIST_DIR: ".next-playwright-wave-creation",
      },
      [DESKTOP, MOBILE]
    ),
    triggers: ["pr-ci", "manual"],
  },
  {
    ...sandboxPack(
      "test:e2e:e2ee-sandbox",
      "Encrypted DMs and groups across several local browsers against the fake delivery service.",
      ["tests/e2ee"],
      {
        ...E2EE_SANDBOX_ENV,
        PLAYWRIGHT_WEB_SERVER_URL: "http://localhost:3299/api/version",
      },
      [DESKTOP, MOBILE]
    ),
    timeoutMinutes: 30,
  },
  sandboxPack(
    "test:e2e:e2ee-picker-sandbox",
    "Encrypted chat recipient selection and the iPhone sign-out dialog.",
    [
      "tests/e2ee/encrypted-people-picker-sandbox.spec.ts",
      "tests/e2ee/encrypted-sign-out-sandbox.spec.ts",
    ],
    E2EE_SANDBOX_ENV,
    [DESKTOP, "capacitor-ios-sim"]
  ),

  sandboxPack(
    "test:e2e:metamask-bridge",
    "Isolated WebKit MetaMask bridge attribution and application-error boundaries.",
    ["tests/monitoring/metamask-bridge-filter.spec.ts"],
    { PLAYWRIGHT_SKIP_WEB_SERVER: "1" },
    ["web-desktop-webkit"]
  ),

  localPack(
    "test:e2e:smoke:surface-matrix",
    "@smoke subset on desktop and mobile web shells.",
    LOCAL_SMOKE_SPECS,
    { grep: "@smoke" }
  ),
  localPack(
    "test:e2e:surface-matrix",
    "Core surfaces on desktop and mobile web shells.",
    ["tests/surfaces", ...LOCAL_SMOKE_SPECS]
  ),
  localPack(
    "test:e2e:browser-diversity",
    "Engine-diversity pass on Firefox and WebKit.",
    ["tests/surfaces", "tests/home", "tests/pages/the-memes.spec.ts"],
    { projects: ["web-desktop-firefox", "web-desktop-webkit"] }
  ),
  localPack(
    "test:e2e:native-sim",
    "Capacitor and Electron browser-simulation surface pass.",
    [
      "tests/surfaces/core-surfaces.spec.ts",
      "tests/surfaces/native-shell-readonly.spec.ts",
    ],
    { projects: SIMULATION_PROJECTS }
  ),
  localReadonlyPack(
    "test:e2e:native-shell-readonly",
    "Native-shell browser-simulation read-only contracts.",
    ["tests/surfaces/native-shell-readonly.spec.ts"],
    { projects: SIMULATION_PROJECTS }
  ),
  localPack(
    "test:e2e:wcag-i18n",
    "WCAG and i18n public-route evidence pack.",
    ["tests/wcag-i18n"],
    { projects: [DESKTOP] }
  ),
  localPack(
    "test:e2e:wcag-i18n:surface-matrix",
    "WCAG and i18n evidence on desktop and mobile web.",
    ["tests/wcag-i18n"]
  ),

  stagingPack(
    "smoke",
    "smoke",
    "Staging @smoke subset on both web shells.",
    SMOKE_SPECS,
    {
      grep: "@smoke",
      // The complete staging pack already contains the same smoke specs.
      // Keep this focused pack for manual diagnosis without duplicating
      // manifest-bound post-deploy coverage.
      triggers: ["manual"],
    }
  ),
  stagingPack("core", "", "Staging core surfaces on both web shells.", [
    "tests/surfaces",
    "tests/critical-shell",
    "tests/pages/access.spec.ts",
    ...SMOKE_SPECS,
  ]),
  stagingPack(
    "social-readonly",
    "social-readonly",
    "Staging waves and profile read-only pack.",
    READONLY_SPECS.social
  ),
  stagingPack(
    "input-detection-readonly",
    "input-detection-readonly",
    "Staging Windows touch-input detection contract.",
    READONLY_SPECS.inputDetection,
    { projects: [DESKTOP] }
  ),
  stagingPack(
    "public-groups-tools-readonly",
    "public-groups-tools-readonly",
    "Staging public tools and removed Groups route read-only pack.",
    READONLY_SPECS.publicGroupsTools
  ),
  stagingPack(
    "delegation-readonly",
    "delegation-readonly",
    "Staging delegation read-only pack.",
    READONLY_SPECS.delegation
  ),
  stagingPack(
    "collections-readonly",
    "collections-readonly",
    "Staging collection read-only pack.",
    READONLY_SPECS.collections
  ),
  stagingPack(
    "admin-guards-readonly",
    "admin-guards-readonly",
    "Staging admin fail-closed guard pack.",
    READONLY_SPECS.adminGuards
  ),
  stagingPack(
    "public-content-readonly",
    "public-content-readonly",
    "Staging public-content read-only pack.",
    READONLY_SPECS.publicContent
  ),
  // No production pack yet. PR CI builds leave the docs out of public/ (only
  // deploy builds bundle them), so no local pack.
  stagingPack(
    "api-docs-readonly",
    "api-docs-readonly",
    "Staging API docs at /tools/api.",
    READONLY_SPECS.apiDocs
  ),
  stagingPack(
    "profile-deep-links-readonly",
    "profile-deep-links-readonly",
    "Staging profile deep-link pack.",
    READONLY_SPECS.profileDeepLinks
  ),
  stagingPack(
    "chain-id-redirects-readonly",
    "chain-id-redirects-readonly",
    "Staging chain-id URL redirects for waves and profiles.",
    READONLY_SPECS.chainIdRedirects,
    { projects: [DESKTOP] }
  ),
  stagingPack(
    "search-waves-readonly",
    "search-waves-readonly",
    "Staging search pack.",
    READONLY_SPECS.searchWaves
  ),
  stagingPack(
    "media-readonly",
    "media-readonly",
    "Staging media and mint detail read-only pack.",
    READONLY_SPECS.media
  ),
  stagingPack(
    "network-open-data-readonly",
    "network-open-data-readonly",
    "Staging network and open-data read-only pack.",
    READONLY_SPECS.networkOpenData
  ),
  museumPack(
    stagingPack(
      "museum-data-architecture",
      "museum-data-architecture",
      "Staging Network Museum data-architecture essays.",
      READONLY_SPECS.museumDataArchitecture,
      { timeoutMinutes: 30 }
    )
  ),
  museumPack(
    stagingPack(
      "museum-institutional-practice",
      "museum-institutional-practice",
      "Staging Network Museum institutional-practice deployed route smoke.",
      READONLY_SPECS.museumInstitutionalPractice,
      { workers: 2 }
    )
  ),
  museumPack(
    stagingPack(
      "museum-network-ia",
      "museum-network-ia",
      "Staging Network Museum catalogue gate: section navigation, two-click reach, work page, and templates.",
      READONLY_SPECS.museumNetworkIa
    )
  ),
  museumPack(
    stagingPack(
      "museum-about",
      "museum-about",
      "Staging Network Museum About page smoke.",
      READONLY_SPECS.museumAbout
    )
  ),
  museumPack(
    stagingPack(
      "museum-inside-system",
      "museum-inside-system",
      "Staging Network Museum series pages reached from the retired Inside the System explorers.",
      READONLY_SPECS.museumInsideSystem,
      { timeoutMinutes: 30 }
    )
  ),
  museumPack(
    stagingPack(
      "museum-rights",
      "museum-rights",
      "Staging Network Museum rights essays and a work's licence.",
      READONLY_SPECS.museumRights
    )
  ),
  // Opt-in and stateful: throwaway QA wallets sign in, create test-only
  // profiles and exchange encrypted messages (D109), create a wave and post
  // in it to check live unread badges, or submit and edit a decision entry to
  // check its mention notices. Manual trigger only, so
  // the post-deploy `all` selection never runs it; dispatch it by alias.
  {
    scriptKey: "test:e2e:staging:e2ee",
    alias: "e2ee-staging",
    description:
      "Encrypted DMs, device revocation, unread badges, entry edit mentions for QA wallets (writes QA data).",
    safety: "stateful",
    environments: ["staging"],
    triggers: ["manual"],
    env: { ...STAGING_STATEFUL_ENV, PLAYWRIGHT_E2EE_STAGING: "1" },
    specs: [
      "tests/staging-e2ee/encrypted-dm-staging.spec.ts",
      "tests/staging-e2ee/wave-unread-staging.spec.ts",
      "tests/staging-e2ee/entry-edit-mention-staging.spec.ts",
    ],
    projects: [DESKTOP],
    workers: 1,
    traceOff: true,
    timeoutMinutes: 75,
  },

  productionPack(
    "home-readonly",
    "Production home-page read-only canary.",
    ["tests/home/home.spec.ts"],
    ["post-deploy", "manual"]
  ),
  productionPack(
    "social-readonly",
    "Production waves and profile read-only canary.",
    READONLY_SPECS.social
  ),
  productionPack(
    "chain-id-redirects-readonly",
    "Production chain-id URL redirects for waves and profiles.",
    READONLY_SPECS.chainIdRedirects,
    ["post-deploy", "manual"]
  ),
  productionPack(
    "media-readonly",
    "Production media and mint detail read-only canary.",
    READONLY_SPECS.media
  ),
  productionPack(
    "delegation-readonly",
    "Production delegation read-only canary.",
    READONLY_SPECS.delegation
  ),
  productionPack(
    "network-open-data-readonly",
    "Production network and open-data read-only canary.",
    READONLY_SPECS.networkOpenData
  ),
  productionPack(
    "collections-readonly",
    "Production collection read-only canary.",
    READONLY_SPECS.collections
  ),
  productionPack(
    "public-groups-tools-readonly",
    "Production public tools and removed Groups route read-only canary.",
    READONLY_SPECS.publicGroupsTools
  ),
  productionPack(
    "admin-guards-readonly",
    "Production admin fail-closed guard canary.",
    READONLY_SPECS.adminGuards
  ),
  productionPack(
    "public-content-readonly",
    "Production public-content read-only canary.",
    READONLY_SPECS.publicContent
  ),
  productionPack(
    "profile-deep-links-readonly",
    "Production profile deep-link canary.",
    READONLY_SPECS.profileDeepLinks
  ),
  productionPack(
    "search-waves-readonly",
    "Production search canary.",
    READONLY_SPECS.searchWaves
  ),
  museumPack(
    productionPack(
      "museum-data-architecture",
      "Production Network Museum data-architecture essays.",
      READONLY_SPECS.museumDataArchitecture,
      ["post-deploy", "manual"],
      30,
      [DESKTOP, MOBILE]
    )
  ),
  museumPack({
    ...productionPack(
      "museum-institutional-practice",
      "Production Network Museum institutional-practice deployed route smoke.",
      READONLY_SPECS.museumInstitutionalPractice,
      ["cron", "post-deploy", "manual"],
      30,
      [DESKTOP, MOBILE]
    ),
    workers: 2,
  }),
  museumPack(
    productionPack(
      "museum-network-ia",
      "Production Network Museum catalogue gate: navigation, two-click reach, work page, and templates.",
      READONLY_SPECS.museumNetworkIa,
      ["cron", "post-deploy", "manual"],
      15,
      [DESKTOP, MOBILE]
    )
  ),
  museumPack(
    productionPack(
      "museum-about",
      "Production Network Museum About page smoke.",
      READONLY_SPECS.museumAbout,
      ["post-deploy", "manual"],
      15,
      [DESKTOP, MOBILE]
    )
  ),
  museumPack(
    productionPack(
      "museum-inside-system",
      "Production Network Museum series pages reached from the retired Inside the System explorers.",
      READONLY_SPECS.museumInsideSystem,
      ["post-deploy", "manual"],
      30,
      [DESKTOP, MOBILE]
    )
  ),
  museumPack(
    productionPack(
      "museum-rights",
      "Production Network Museum rights essays and a work's licence.",
      READONLY_SPECS.museumRights,
      ["post-deploy", "manual"],
      15,
      [DESKTOP, MOBILE]
    )
  ),
  productionPack(
    "readonly",
    "Combined production-safe release validation.",
    [
      "tests/home/home.spec.ts",
      ...READONLY_SPECS.bookmarks,
      ...READONLY_SPECS.social,
      ...READONLY_SPECS.media,
      ...READONLY_SPECS.delegation,
      ...READONLY_SPECS.networkOpenData,
      ...READONLY_SPECS.collections,
      ...READONLY_SPECS.publicGroupsTools,
      ...READONLY_SPECS.adminGuards,
      ...READONLY_SPECS.publicContent,
      ...READONLY_SPECS.profileDeepLinks,
      ...READONLY_SPECS.chainIdRedirects,
      ...READONLY_SPECS.searchWaves,
      ...READONLY_SPECS.museumDataArchitecture,
      ...READONLY_SPECS.museumAbout,
      ...READONLY_SPECS.museumInstitutionalPractice,
      ...READONLY_SPECS.museumNetworkIa,
      ...READONLY_SPECS.museumInsideSystem,
      ...READONLY_SPECS.museumRights,
    ],
    // The disjoint post-deploy packs above cover this exact spec union and may
    // run concurrently. Retain the aggregate only as an operator diagnostic.
    ["manual"],
    60
  ),
];

module.exports = { PACKS };
