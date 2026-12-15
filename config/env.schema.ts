import { z } from "zod";
import { validateBaseEndpoint } from "./env.schema.validation";

/**
 * Public runtime env — safe for client & server.
 * Only include vars that are either:
 *  - prefixed with NEXT_PUBLIC_ (Next exposes automatically), OR
 *  - explicitly exposed in next.config.mjs -> export default { env: { ... } }
 */
export const publicEnvSchema = z.object({
  /**
   * ────────────────
   * CORE / ENVIRONMENT
   * ────────────────
   */
  NODE_ENV: z.enum(["development", "production", "test", "local"]).optional(),
  NEXT_RUNTIME: z.string().optional(),
  VERSION: z.string().optional(),
  VERSION_BUILD_TIMESTAMP: z.string().optional(),
  VERSION_RELEASE_ORDER: z.string().optional(),
  ASSETS_FROM_S3: z.enum(["true", "false"]).optional(),

  /**
   * ────────────────
   * API ENDPOINTS
   *   • REQUIRED
   *   • OPTIONAL
   * ────────────────
   */
  // REQUIRED
  ALLOWLIST_API_ENDPOINT: z.string().url(),
  API_ENDPOINT: z.string().url(),
  BASE_ENDPOINT: z
    .string({
      required_error:
        "BASE_ENDPOINT environment variable is required. Please set it in your environment or .env.local file.",
    })
    .url("BASE_ENDPOINT must be a valid URL")
    .superRefine(validateBaseEndpoint),
  // OPTIONAL
  WS_ENDPOINT: z.string().url("WS_ENDPOINT must be a valid URL").optional(),

  /**
   * ────────────────
   * API KEYS / CREDENTIALS
   *   • OPTIONAL
   *   • Everything here reaches the browser. Server-only credentials belong
   *     in config/serverEnv.ts, never in this schema.
   * ────────────────
   */
  GIPHY_API_KEY: z.string().optional(),

  /**
   * ────────────────
   * IPFS CONFIG
   *   • REQUIRED
   *   • OPTIONAL
   * ────────────────
   */
  // REQUIRED
  IPFS_GATEWAY_ENDPOINT: z
    .string()
    .url("IPFS_GATEWAY_ENDPOINT must be a valid URL"),
  // OPTIONAL
  MEDIA_RESOLVER_ENDPOINT: z
    .string()
    .url("MEDIA_RESOLVER_ENDPOINT must be a valid URL")
    .refine((value) => new URL(value).protocol === "https:", {
      message: "MEDIA_RESOLVER_ENDPOINT must use HTTPS",
    })
    .optional()
    .default("https://media.6529.io"),

  /**
   * ────────────────
   * AUTH / DEV MODE (all optional)
   *   • Dev auth (USE_DEV_AUTH, DEV_MODE_AUTH_JWT, DEV_MODE_WALLET_ADDRESS)
   *     only applies in development and test (config/devAuth.ts). Production
   *     builds for a non-local BASE_ENDPOINT fail when any of them is set.
   * ────────────────
   */
  CORE_SCHEME: z.string().optional(),
  DESKTOP_CLASSIC_SCHEME: z
    .enum(["classiccore6529", "stagingclassiccore6529", "localclassiccore6529"])
    .optional(),
  DEV_MODE_AUTH_JWT: z.string().optional(),
  DEV_MODE_MEMES_WAVE_ID: z.string().optional(),
  DEV_MODE_CURATION_WAVE_ID: z.string().optional(),
  DEV_MODE_QUORUM_WAVE_ID: z.string().optional(),
  DEV_MODE_WALLET_ADDRESS: z.string().optional(),
  MOBILE_APP_SCHEME: z.string().optional(),
  NEXTGEN_CHAIN_ID: z.coerce.number().int().positive().optional(),
  USE_DEV_AUTH: z.string().optional(),

  /**
   * ────────────────
   * FARCASTER CONFIG
   * ────────────────
   */
  FARCASTER_WARPCAST_API_BASE: z
    .string()
    .url("FARCASTER_WARPCAST_API_BASE must be a valid URL")
    .optional(),

  /**
   * ────────────────
   * FEATURES / FLAGS (all optional)
   * ────────────────
   */
  ENABLE_SECURITY_LOGGING: z.string().optional(),
  ANNOUNCED_VERSION_ENDPOINT: z
    .string()
    .url("ANNOUNCED_VERSION_ENDPOINT must be a valid URL")
    .optional(),
  DROP_FORGE_TESTNET: z
    .union([z.enum(["true", "false"]), z.boolean()])
    .transform((value) => value === "true" || value === true)
    .optional(),
  // 6529 Stream's pages, API routes and Collections entry, and Sepolia in the
  // wallet stack for them. On in staging and production (production-build-artifact.yml).
  STREAM_ENABLED: z
    .union([z.enum(["true", "false"]), z.boolean()])
    .transform((value) => value === "true" || value === true)
    .optional(),
  STANDALONE_MAIN_SITE_BASE: z
    .string()
    .url("STANDALONE_MAIN_SITE_BASE must be a valid URL")
    .optional(),
  STANDALONE_TEST_BUILD: z
    .union([z.enum(["true", "false"]), z.boolean()])
    .transform((value) => value === "true" || value === true)
    .optional(),
  FEATURE_AB_CARD: z.string().optional(),
  NEXT_PUBLIC_FEATURE_SIGNED_MESSAGES: z.string().optional(),
  NEXT_PUBLIC_FEATURE_APP_DEVICE_GRANTS: z.string().optional(),
  // First-party collector at same-origin /e (R14). On only when exactly
  // "true"; staging builds set it, production builds leave it unset for now.
  NEXT_PUBLIC_FEATURE_FIRST_PARTY_TELEMETRY: z.string().optional(),
  // Gap-only chat sync and batched read markers. On only when exactly
  // "true"; staging builds set it, production builds leave it unset.
  NEXT_PUBLIC_FEATURE_CHAT_GAP_SYNC: z.string().optional(),
  // App-socket PING keepalive and liveness checks (API #2354). On only when
  // exactly "true"; staging builds set it, production builds leave it unset.
  NEXT_PUBLIC_FEATURE_WS_PING: z.string().optional(),
  // The freeze before identities move to the 6529 Network, as a UTC instant
  // such as "2026-01-01T00:00:00Z" (lib/identity-move/schedule.ts). Unset,
  // nothing changes.
  NEXT_PUBLIC_IDENTITY_FREEZE_AT: z.string().optional(),
  // A later switch-on for that move, as a UTC instant. Unset, malformed, or
  // less than 24 hours after the freeze, the switch-on is the freeze plus
  // 24 hours (lib/identity-move/schedule.ts).
  NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT: z.string().optional(),
  // Identity, profile, handle, REP, NIC, wallet and delegation changes on
  // the 6529 Network, through this site (lib/chain-identity). On only when
  // exactly "true" and NEXT_PUBLIC_CHAIN_GATEWAY_URL is set.
  NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: z.string().optional(),
  // The 6529.io Transactions page. On only when exactly "true": the
  // identity page's Wallets tab then offers Send, Claim and "Ask for
  // $fake6529" as shortcuts into it. Off, those shortcuts don't render.
  NEXT_PUBLIC_FEATURE_TRANSACTIONS_PAGE: z.string().optional(),
  // Draws the identity page without xTDH (its header figure and tab), as
  // the page will be once xTDH is retired. On only when exactly "true";
  // set by the identity page's render fixtures, unset in every build.
  NEXT_PUBLIC_IDENTITY_PAGE_HIDE_XTDH: z.string().optional(),
  // The public chain gateway's base URL (drafts, submits, reads, the
  // profile document store and the drip).
  // The 6529 Network's NETWORK_ID (the EIP-712 domain salt). When set, a
  // draft for another network is refused before anything is signed.
  NEXT_PUBLIC_CHAIN_NETWORK_ID: z.string().optional(),
  NEXT_PUBLIC_CHAIN_GATEWAY_URL: z
    .string()
    .url("NEXT_PUBLIC_CHAIN_GATEWAY_URL must be a valid URL")
    .optional(),
  // End-to-end encrypted chats and poll creation. On only when exactly "true".
  NEXT_PUBLIC_E2EE_DM_ENABLED: z.string().optional(),
  NEXT_PUBLIC_E2EE_POLLS_ENABLED: z.string().optional(),
  // Encrypted read-state sync between a user's own devices (D175, P60). On
  // only when exactly "true"; off by default in every build.
  NEXT_PUBLIC_E2EE_READ_SYNC: z.string().optional(),
  // The waves freeze and switch-on as UTC instants, such as
  // "2026-11-25T00:00:00Z" and "2026-11-26T00:00:00Z"
  // (lib/waves-move/schedule.ts). Unless both are set and the switch-on comes
  // after the freeze, nothing changes.
  NEXT_PUBLIC_WAVES_FREEZE_AT: z.string().optional(),
  NEXT_PUBLIC_WAVES_SWITCH_ON_AT: z.string().optional(),
  // Votes, poll ballots and wave REP go to the 6529 Network through the
  // chain gateway after the waves switch-on (lib/chain-waves/config.ts). On
  // only when exactly "true" and NEXT_PUBLIC_CHAIN_GATEWAY_URL is set.
  NEXT_PUBLIC_FEATURE_CHAIN_WAVES: z.string().optional(),
  // New polls in a wave that moved go to the 6529 Network
  // (lib/chain-waves/config.ts). On only when exactly "true" and the waves
  // flows are on, after the API takes messages naming such polls.
  NEXT_PUBLIC_FEATURE_CHAIN_POLLS: z.string().optional(),
  NEXT_PUBLIC_PROFILE_CMS_BUILDER_API_ENABLED: z.string().optional(),
  NEXT_PUBLIC_PROFILE_CMS_BUILDER_ENABLED: z.string().optional(),
  NEXT_PUBLIC_CLOUDFRONT_DOMAIN: z.string().optional(),
  NEXT_PUBLIC_DEBUG_NAV: z.string().optional(),
  NEXT_PUBLIC_FEATURE_AB_CARD: z.string().optional(),
  PROFILE_CMS_BUILDER_API_ENABLED: z.string().optional(),
  PROFILE_CMS_BUILDER_ENABLED: z.string().optional(),
  PROFILE_CMS_RUNTIME_ENABLED: z.string().optional(),
  PROFILE_CMS_RUNTIME_FIXTURE_PRIMARY: z.string().optional(),
  NEXT_PUBLIC_VITE_FEATURE_AB_CARD: z.string().optional(),
  VITE_FEATURE_AB_CARD: z.string().optional(),

  /**
   * Base URL of the TDH feed: the daily verification files (`index.json`,
   * `days/{cycleDay}.json`) and the Lean proof manifest
   * (`formal/manifest.json`). Unset: 6529's public feed,
   * `https://d379duzqnomz3w.cloudfront.net` (the daily job's files, served by
   * CloudFront; a file not yet published answers 403), in every environment.
   * Set it only to read another copy: HTTPS, or http://localhost outside
   * production; the loader enforces the production rule.
   */
  NEXT_PUBLIC_TDH_VERIFICATION_BASE: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim().length === 0
        ? undefined
        : value,
    z
      .string()
      .url("NEXT_PUBLIC_TDH_VERIFICATION_BASE must be a valid URL")
      .refine(
        (value) => {
          const url = new URL(value);
          return (
            url.protocol === "https:" ||
            (url.protocol === "http:" &&
              ["localhost", "127.0.0.1"].includes(url.hostname))
          );
        },
        {
          message:
            "NEXT_PUBLIC_TDH_VERIFICATION_BASE must use HTTPS (http only for localhost)",
        }
      )
      .optional()
  ),

  /**
   * ────────────────
   * CACHE / PERFORMANCE (all optional)
   * ────────────────
   */
  PEPE_CACHE_MAX_ITEMS: z.string().optional(),
  PEPE_CACHE_TTL_MINUTES: z.string().optional(),

  /**
   * ────────────────
   * MONITORING / ANALYTICS (all optional)
   * ────────────────
   */
  AWS_RUM_APP_ID: z.string().optional(),
  AWS_RUM_REGION: z.string().optional(),
  AWS_RUM_SAMPLE_RATE: z.string().optional(),
  NEXT_PUBLIC_MIXPANEL_TOKEN: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  SENTRY_REPLAY_ENABLED: z.enum(["true", "false"]).optional(),

  /**
   * ────────────────
   * PORTS / RUNTIME (all optional)
   * ────────────────
   */
  PORT: z.coerce.number().int().positive().optional(),
  PORT_SEARCH_LIMIT: z.coerce.number().int().positive().optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
