import fs from "node:fs";
import path from "node:path";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import { hashTypedData, type Hex } from "viem";
import { ASSET_6529_ID } from "@/lib/chain/codec/rules";
import {
  pinnedTypes,
  type PinnedTypes,
} from "@/lib/chain-identity/typedDataTypes";
import { expect, test } from "../testHelpers";
import {
  routeAppKitHostedReads,
  routeAppKitConnectorImages,
} from "../support/appKitHostedReads";
import {
  IDENTITY_PAGE_FIXTURE as fixture,
  gatewayAnswer,
  routeIdentityPageGateway,
  type GatewayState,
} from "../support/identityPageGateway";
import {
  installScriptedWallet,
  SCRIPTED_WALLET_NAME,
  SCRIPTED_WALLET_RDNS,
  ScriptedWalletKey,
} from "../support/scriptedWallet";
import {
  getSandboxApiOrigin,
  hideNextDevOverlay,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

// The sandbox API's identity page answers, also served in the browser so
// the browser's reads always match the sandbox's.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const identityPageApi = require("../support/identityPageSandbox.cjs") as {
  handleIdentityPageRead: (
    pathname: string,
    url: URL,
    res: unknown,
    write: (res: unknown, payload: unknown) => boolean
  ) => boolean;
  northlight: Record<string, unknown>;
};

/**
 * Your identity's changes, moved from /network/identity onto the identity
 * page, on made-up identities at 1440, 390, 360 and 320 CSS pixels; and
 * /network/identity itself, which opens your identity page at the tab
 * that holds a link's section, or stays as the page that creates an
 * identity. Each view is saved as a full-page and a first-screen picture,
 * with a line in INDEX.txt: where it landed, whether the section is in
 * view, console errors, requests to other hosts and horizontal overflow.
 */

useLocalSandboxMutationGuard(
  test,
  "PLAYWRIGHT_AUTH_SANDBOX",
  "The identity page renders run against the local sandbox only."
);

const RENDER_DIR =
  process.env["IDENTITY_PAGE_RENDER_DIR"] ??
  path.join(process.cwd(), "test-results", "identity-page-moved-tools");
/** A page's first load can wait on the dev server's compile. */
const PAGE_TIMEOUT = Number(
  process.env["IDENTITY_PAGE_RENDER_PAGE_TIMEOUT_MS"] ?? 240_000
);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
/**
 * Console lines the sandbox itself causes: its API has no live-updates
 * socket, and the spec blocks the wallet library's outside hosts.
 */
const SANDBOX_NOISE = [
  /^WebSocket connection to 'ws:\/\/127\.0\.0\.1:\d+\/.*failed/,
  /^Failed to load resource: net::ERR_BLOCKED_BY_CLIENT/,
  /^\[Reown Config\] Failed to fetch remote project configuration/,
  /^Failed to fetch usage/,
];
const north = fixture.northlight;
const quiet = fixture.quietharbor;
/** The read stamp the identity page fixture puts on its answers. */
const OPS_READ = {
  at: "head",
  height: 2410,
  headHeight: 2410,
  finalizedHeight: 2408,
  network: `0x${"6e".repeat(32)}`,
  root: `0x${"b0".repeat(32)}`,
  slot: 2410,
  time: 1797000000000,
};

const WIDTHS = [
  { name: "1440", viewport: { width: 1440, height: 900 }, mobile: false },
  { name: "390", viewport: { width: 390, height: 844 }, mobile: true },
  { name: "360", viewport: { width: 360, height: 800 }, mobile: true },
  { name: "320", viewport: { width: 320, height: 700 }, mobile: true },
] as const;

/** The chain's rule version, as GET /v1/status and GET /v1/ops give it. */
const RULE_VERSION = 16;
/**
 * A rule version from before wallets paid the fees (7): identities held
 * $fake6529, and the Wallets tab offered to move some to yours.
 */
const IDENTITY_PAYS_RULE_VERSION = 6;
/**
 * The Wallets tab's balances card, as it explains each balance under each
 * set of fee rules: "wallets" from rule version 7, "identity" before.
 */
const FEE_HINTS = {
  wallets: {
    identity:
      "$fake6529 left on your identity. It pays for a change only if it covers the whole fee.",
    wallet:
      "Pays for the changes this wallet signs when what is left on your identity doesn't cover the fee.",
  },
  identity: {
    identity: "Fees for your identity's changes come from here.",
    wallet:
      "Fees for creating an identity, for wallet-only delegations and for moving $fake6529 come from here.",
  },
} as const;
/** What northlight has given, as the activity log shows: REP 2,500, NIC 400. */
const NORTH_GIVEN = { rep: "2500", nic: "400" } as const;
/** Lines the page shows while the chain doesn't answer. */
const SLOW_LINE = "The 6529 Network is slow to answer. Still trying…";
const READ_ERROR_LINE =
  "Couldn't reach the 6529 Network, so you can't change your identity here right now.";

/** Each old section, and the tab of the identity page that holds it now. */
const REDIRECTS = [
  { section: "chain-identity-handle", tab: "" },
  { section: "chain-identity-profile", tab: "" },
  { section: "chain-identity-rating", tab: "" },
  { section: "chain-identity-summary", tab: "/wallets" },
  { section: "chain-identity-fees", tab: "/wallets" },
  { section: "chain-identity-wallets", tab: "/wallets" },
  { section: "chain-identity-session", tab: "/control" },
  { section: "chain-identity-delegations", tab: "/control" },
] as const;

type StayCase = {
  readonly name: string;
  readonly signedIn: boolean;
  readonly gateway?: GatewayState;
  /** The chain's first answer to each identity read fails; later ones never come. */
  readonly slow?: boolean;
  /** The browser's clock, when it isn't now. */
  readonly clock?: string;
  /** How 6529.io answers the signed-in wallet's identity. */
  readonly profile?: "no-handle" | "unlisted";
};

const STAYS: readonly StayCase[] = [
  { name: "signed-out", signedIn: false },
  { name: "no-identity-on-the-chain", signedIn: true, gateway: "not-on-chain" },
  // Between the freeze and the switch-on.
  { name: "before-switch-on", signedIn: true, clock: "2026-11-29T12:00:00Z" },
  { name: "no-6529io-handle", signedIn: true, profile: "no-handle" },
  // 6529.io's signed-in identity doesn't list the wallet, as right after a
  // switch of account.
  { name: "wallet-not-listed", signedIn: true, profile: "unlisted" },
  { name: "chain-read-failed", signedIn: true, gateway: "down" },
  { name: "chain-slow", signedIn: true, slow: true },
];

/**
 * /network/identity with a wallet connected through the page's own
 * Connect wallet (a scripted wallet with a throwaway key, signed in to
 * 6529.io with the same address): the page that stays, as a person sees
 * it.
 */
type ConnectedStay = {
  readonly name: string;
  readonly gateway?: GatewayState;
  /** The chain has the wallet in northlight's identity. */
  readonly onChain?: boolean;
  /**
   * 6529.io lists the wallet under northlight, with or without its handle.
   * Otherwise it has no profile for it, and answers as its API does for
   * such a wallet: an identity with no id and no handle.
   */
  readonly listed?: "with-handle" | "no-handle";
  /** An identity asks to add the wallet. */
  readonly join?: boolean;
};

const CONNECTED_STAYS: readonly ConnectedStay[] = [
  { name: "connected-no-identity-create" },
  { name: "connected-no-identity-join-card", join: true },
  { name: "connected-chain-read-failed", gateway: "down" },
  { name: "connected-no-6529io-handle", onChain: true, listed: "no-handle" },
];

type PageCase = {
  readonly name: string;
  readonly path: string;
  /** The signed-in wallet; null: signed out. */
  readonly session: string | null;
  readonly own: boolean;
  readonly gateway?: GatewayState;
  /** The section the view shows, brought into view. */
  readonly section?: string;
  /** Click the header's "Change your handle" before the pictures. */
  readonly clickHeaderHandle?: boolean;
  /**
   * northlight's made wallet has moved into quietharbor's identity: the
   * chain's reads all agree, so northlight's identity no longer lists it.
   */
  readonly split?: boolean;
  /** The chain's first answer to each identity read fails; later ones never come. */
  readonly slow?: boolean;
  /** Open "Edit your details" before the pictures. */
  readonly openDetails?: boolean;
  /**
   * The Wallets tab's fee section, checked: "hints", the balances that pay
   * the fees and no form to move $fake6529 to your identity; "move-form",
   * that form, at the rule version where identities held $fake6529.
   */
  readonly fees?: "hints" | "move-form";
  /** An identity asks to add the signed-in wallet. */
  readonly join?: boolean;
  /** Whether the move notice links to /network/identity, where it isn't the usual. */
  readonly noticeLinked?: boolean;
};

const PAGES: readonly PageCase[] = [
  {
    name: "own-identity-tab",
    path: `/${north.handle}`,
    session: north.primary,
    own: true,
  },
  {
    name: "own-header-change-handle-from-wallets",
    path: `/${north.handle}/wallets`,
    session: north.primary,
    own: true,
    clickHeaderHandle: true,
    section: "chain-identity-handle",
  },
  {
    name: "own-wallets-not-on-chain",
    path: `/${north.handle}/wallets`,
    session: north.primary,
    own: true,
    gateway: "not-on-chain",
    join: true,
  },
  {
    // At the chain's rule version, wallets pay the fees.
    name: "own-wallets-tab",
    path: `/${north.handle}/wallets`,
    session: north.primary,
    own: true,
    fees: "hints",
  },
  {
    // Before rule version 7, identities held $fake6529: the form to move
    // some to yours, its amount field and two buttons.
    name: "own-wallets-tab-old-rules",
    path: `/${north.handle}/wallets`,
    session: north.primary,
    own: true,
    fees: "move-form",
  },
  {
    name: "own-control-tab",
    path: `/${north.handle}/control`,
    session: north.primary,
    own: true,
  },
  {
    // The chain read fails: a line with Try again where the changes sit,
    // and /network/identity stays, so the notice links there.
    name: "own-identity-tab-read-failed",
    path: `/${north.handle}`,
    session: north.primary,
    own: true,
    gateway: "down",
    noticeLinked: true,
  },
  {
    // 6529.io still lists the wallet under northlight; the chain has it in
    // quietharbor's identity. /network/identity stays for it.
    name: "own-wallets-split",
    path: `/${north.handle}/wallets`,
    session: north.madeWallet,
    own: true,
    split: true,
    noticeLinked: true,
  },
  {
    // The same wallet on the Identity and Control tabs: a line names the
    // wallets to connect where the changes sit.
    name: "own-identity-split",
    path: `/${north.handle}`,
    session: north.madeWallet,
    own: true,
    split: true,
    noticeLinked: true,
  },
  {
    name: "own-control-split",
    path: `/${north.handle}/control`,
    session: north.madeWallet,
    own: true,
    split: true,
    noticeLinked: true,
  },
  {
    // The chain's first answer failed, and the next hasn't come.
    name: "own-identity-tab-slow",
    path: `/${north.handle}`,
    session: north.primary,
    own: true,
    slow: true,
  },
  {
    // "Edit your details" open: the banner colours as swatches, and the
    // open toggle shown selected.
    name: "own-identity-details-open",
    path: `/${north.handle}`,
    session: north.primary,
    own: true,
    openDetails: true,
  },
  {
    name: "others-identity-tab",
    path: `/${quiet.handle}`,
    session: north.primary,
    own: false,
  },
  {
    name: "others-wallets-tab",
    path: `/${quiet.handle}/wallets`,
    session: north.primary,
    own: false,
  },
  {
    name: "others-control-tab",
    path: `/${quiet.handle}/control`,
    session: north.primary,
    own: false,
  },
  {
    name: "signed-out-identity-tab",
    path: `/${north.handle}`,
    session: null,
    own: false,
  },
  {
    name: "signed-out-wallets-tab",
    path: `/${north.handle}/wallets`,
    session: null,
    own: false,
  },
];

async function seedSession(
  context: BrowserContext,
  wallet: string,
  profile: { readonly id: string | null; readonly handle: string | null } = {
    id: north.profileId,
    handle: north.handle,
  }
) {
  const jwt = [
    Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
      "base64url"
    ),
    Buffer.from(
      JSON.stringify({ sub: wallet, role: null, exp: 2000000000 })
    ).toString("base64url"),
    "",
  ].join(".");
  await context.addInitScript(
    ({ address, jwt, profileId, handle }) => {
      document.cookie = "essential-cookies-consent=true; path=/";
      document.cookie = "performance-cookies-consent=false; path=/";
      localStorage.setItem("6529-wallet-active-address", address);
      localStorage.setItem(
        "6529-wallet-accounts",
        JSON.stringify([
          {
            address,
            jwt,
            role: null,
            refreshToken: null,
            authSessionVersion: "v2",
            profileId,
            profileHandle: handle,
          },
        ])
      );
    },
    { address: wallet, jwt, profileId: profile.id, handle: profile.handle }
  );
}

async function seedSignedOut(context: BrowserContext) {
  await context.addInitScript(() => {
    document.cookie = "essential-cookies-consent=true; path=/";
    document.cookie = "performance-cookies-consent=false; path=/";
  });
}

type Body = Record<string, unknown> & {
  readonly wallets?: readonly { readonly wallet: string }[];
};

/** What the relay and 6529.io answer beyond the fixture. */
type ApiExtra = {
  /** The requests waiting for the signed-in wallet's signature. */
  readonly pending?: readonly unknown[];
  /** A connected wallet the fixture doesn't have: how 6529.io answers it. */
  readonly connected?: {
    readonly address: string;
    readonly listed?: ConnectedStay["listed"];
  };
};

/**
 * A typed data message with every integer as a bigint, as the page hashes
 * it under its pinned types.
 */
function forHashing(
  types: PinnedTypes,
  typeName: string,
  value: unknown
): unknown {
  if (/^u?int\d*$/.test(typeName)) {
    return BigInt(value as string | number);
  }
  const fields = types[typeName];
  if (!fields || typeof value !== "object" || value === null) {
    return value;
  }
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    fields.map(({ name, type }) => [
      name,
      forHashing(types, type, record[name]),
    ])
  );
}

/**
 * Made-up: quietharbor asks to add `joiner`, as 6529.io's relay holds it
 * with quietharbor's wallet signed. It is a join the page can check: on
 * the sandbox's network, asked by one of quietharbor's wallets, and its
 * tx_id is the digest of what the joining wallet would sign.
 */
function heldJoinFor(joiner: string) {
  const asker = quiet.wallets[0]!.toLowerCase();
  const word = (address: string) => `0x${"00".repeat(12)}${address.slice(2)}`;
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  const header = {
    ruleVersion: 16,
    principal: quiet.principalId,
    keyType: 1,
    keyId: word(asker),
    authRef: `0x${"00".repeat(32)}`,
    nonceLane: 1,
    nonce: "0",
    notBefore: "1764000000000",
    expiresAt: String(expiresAt),
    ethRefNumber: "0",
    ethRefHash: `0x${"00".repeat(32)}`,
    feeMode: 3,
    sponsorRef: `0x${"00".repeat(32)}`,
    maxFee: "3000000000000000",
    maxWork: "200000",
    tipPerRU: "0",
  };
  const typedData = {
    // The network the sandbox's page expects drafts for.
    domain: {
      name: "6529 Network",
      version: "1",
      salt: fixture.networkId.toLowerCase() as Hex,
    },
    primaryType: "IdentityJoin",
    types: {},
    message: { header, body: { wallet: joiner.toLowerCase() } },
  };
  const types = pinnedTypes(typedData.primaryType)!;
  return {
    tx_id: hashTypedData({
      domain: typedData.domain,
      types,
      primaryType: typedData.primaryType,
      message: forHashing(
        types,
        typedData.primaryType,
        typedData.message
      ) as Record<string, unknown>,
    }),
    op_type: "IDENTITY_JOIN",
    principal: quiet.principalId,
    unsigned: "0x4001",
    typed_data: typedData,
    created_by: asker,
    expires_at: expiresAt,
    status: "PENDING",
    last_error: null,
    signers: [
      { role: 0, key_type: 1, signer: asker, signed: true },
      { role: 4, key_type: 1, signer: joiner.toLowerCase(), signed: false },
    ],
  };
}

/** Serves the sandbox API's identity reads; `profile` changes northlight's. */
async function routeIdentityPageApi(
  page: Page,
  baseURL: string | undefined,
  profile?: StayCase["profile"],
  extra: ApiExtra = {}
) {
  const origin = getSandboxApiOrigin(baseURL);
  await page.route(`${origin}/api/**`, async (route) => {
    const request = route.request();
    if (request.method() !== "GET") {
      await route.fallback();
      return;
    }
    const url = new URL(request.url());
    if (url.pathname === "/api/chain/pending") {
      // The requests waiting for the signed-in wallet's signature.
      await route.fulfill({
        headers: {
          "access-control-allow-origin": new URL(baseURL!).origin,
          "access-control-allow-credentials": "true",
        },
        json: { data: extra.pending ?? [] },
      });
      return;
    }
    const connected = extra.connected;
    if (
      connected &&
      url.pathname.toLowerCase() ===
        `/api/identities/${connected.address.toLowerCase()}`
    ) {
      const cors = {
        "access-control-allow-origin": new URL(baseURL!).origin,
        "access-control-allow-credentials": "true",
      };
      if (!connected.listed) {
        // No profile for the wallet: as 6529.io's API answers one, an
        // identity with no id and no handle, of this wallet alone.
        const wallet = connected.address.toLowerCase();
        await route.fulfill({
          headers: cors,
          json: {
            ...identityPageApi.northlight,
            id: null,
            handle: null,
            normalised_handle: null,
            query: wallet,
            display: wallet,
            pfp: null,
            banner1: null,
            banner2: null,
            banner1_color: null,
            banner2_color: null,
            cic: 0,
            rep: 0,
            tdh: 0,
            tdh_rate: 0,
            level: 0,
            classification: null,
            validator_since: null,
            primary_wallet: wallet,
            primary_address: wallet,
            consolidation_key: wallet,
            wallets: [{ wallet, display: wallet, tdh: 0, rep: 0, cic: 0 }],
          },
        });
        return;
      }
      let northBody: unknown;
      identityPageApi.handleIdentityPageRead(
        `/api/identities/${north.primary}`,
        url,
        null,
        (_res, payload) => {
          northBody = payload;
          return true;
        }
      );
      const base = northBody as Body;
      await route.fulfill({
        headers: cors,
        json: {
          ...base,
          handle: connected.listed === "with-handle" ? base["handle"] : null,
          wallets: [
            ...(base.wallets ?? []),
            { wallet: connected.address.toLowerCase(), display: "", tdh: 0 },
          ],
        },
      });
      return;
    }
    let body: unknown;
    const handled = identityPageApi.handleIdentityPageRead(
      url.pathname,
      url,
      null,
      (_res, payload) => {
        body = payload;
        return true;
      }
    );
    if (!handled) {
      await route.fallback();
      return;
    }
    const own =
      url.pathname.toLowerCase() === `/api/identities/${north.primary}`;
    if (own && profile === "no-handle") {
      body = { ...(body as Body), handle: null };
    }
    if (own && profile === "unlisted") {
      body = {
        ...(body as Body),
        wallets: ((body as Body).wallets ?? []).filter(
          (entry) => entry.wallet.toLowerCase() !== north.primary
        ),
      };
    }
    await route.fulfill({
      headers: {
        "access-control-allow-origin": new URL(baseURL!).origin,
        "access-control-allow-credentials": "true",
      },
      json: body,
    });
  });
}

function writeIndex(line: string) {
  fs.mkdirSync(RENDER_DIR, { recursive: true });
  fs.appendFileSync(path.join(RENDER_DIR, "INDEX.txt"), `${line}\n`);
}

/**
 * Runs in the page: notes each svg given an empty width or height (the
 * console's "<svg> attribute width: Unexpected end of attribute" error),
 * with the call's stack and, once it is in the page, where the svg is and
 * how it starts, so the INDEX names what renders it.
 */
function traceEmptySvgSizes() {
  const log: string[] = [];
  Object.assign(globalThis, { __emptySvgSizes: log });
  const where = (start: Node) => {
    const parts: string[] = [];
    let node: Node | null = start;
    while (node && parts.length < 12) {
      if (node instanceof Element) {
        const id = node.id ? `#${node.id}` : "";
        const testId = node.getAttribute("data-testid");
        parts.push(
          `${node.tagName.toLowerCase()}${id}${testId ? `[data-testid=${testId}]` : ""}`
        );
      }
      node = node.parentNode ?? (node instanceof ShadowRoot ? node.host : null);
    }
    return parts.join(" < ");
  };
  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (
    this: Element,
    name: string,
    value: string
  ) {
    if (
      this.tagName.toLowerCase() === "svg" &&
      /^(width|height)$/i.test(name) &&
      String(value).trim() === ""
    ) {
      const svg = this;
      const stack = (new Error("trace").stack ?? "")
        .split("\n")
        .slice(2, 8)
        .map((line) => line.trim())
        .join(" ; ");
      setTimeout(() => {
        log.push(
          `${name}="" in ${where(svg)} | ${svg.outerHTML.slice(0, 200)} | stack: ${stack}`
        );
      }, 500);
    }
    setAttribute.call(this, name, value);
  };
}

/**
 * The svgs given an empty width or height so far, and any in the page now
 * (open shadow roots included), with where each one is.
 */
async function emptySvgSizes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = [
      ...((globalThis as { __emptySvgSizes?: string[] }).__emptySvgSizes ?? []),
    ];
    const visit = (root: Document | ShadowRoot, inside: string) => {
      for (const svg of root.querySelectorAll(
        'svg[width=""], svg[height=""]'
      )) {
        found.push(`in the page${inside}: ${svg.outerHTML.slice(0, 200)}`);
      }
      for (const element of root.querySelectorAll("*")) {
        if (element.shadowRoot) {
          visit(element.shadowRoot, ` inside ${element.tagName.toLowerCase()}`);
        }
      }
    };
    visit(document, "");
    return found;
  });
}

/** What a test watches: console errors, other hosts, the chain's reads. */
/**
 * northlight's made wallet in quietharbor's identity, as every read of the
 * chain gives it: by the wallet, by either handle, by quietharbor's id, and
 * by the wallet's signing rules. northlight's identity no longer lists it.
 * Added after the other routes, so it answers first.
 */
async function routeSplitWallet(page: Page) {
  const made = north.madeWallet.toLowerCase();
  const quietId = quiet.principalId.toLowerCase();
  const quietharbor = () =>
    gatewayAnswer(`/v1/identities/by-handle/${quiet.handle}`);
  const moved = (answer: unknown) => {
    const identity = answer as {
      readonly principalId: string;
      readonly wallets: readonly string[];
    };
    const wallets = identity.wallets.filter(
      (wallet) => wallet.toLowerCase() !== made
    );
    return {
      ...identity,
      wallets:
        identity.principalId.toLowerCase() === quietId
          ? [...wallets, north.madeWallet]
          : wallets,
    };
  };
  await page.route(
    (url) =>
      url.href.startsWith(fixture.gateway) &&
      /^\/v1\/(identities\/(by-wallet\/|by-handle\/|0x[0-9a-f]+$)|policy\/by-member\/)/i.test(
        url.pathname
      ),
    async (route) => {
      const pathname = new URL(route.request().url()).pathname.toLowerCase();
      if (route.request().method() !== "GET") {
        await route.fallback();
        return;
      }
      let data: unknown;
      if (pathname === `/v1/policy/by-member/${made}`) {
        data = {
          ...(gatewayAnswer(pathname) as Record<string, unknown>),
          boundTo: quiet.principalId,
        };
      } else if (pathname.startsWith("/v1/policy/")) {
        await route.fallback();
        return;
      } else {
        const answer =
          pathname === `/v1/identities/by-wallet/${made}` ||
          pathname === `/v1/identities/${quietId}`
            ? quietharbor()
            : gatewayAnswer(pathname);
        if (answer === undefined || answer === null) {
          await route.fallback();
          return;
        }
        data = moved(answer);
      }
      await route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: { read: OPS_READ, data },
      });
    }
  );
}

/**
 * The chain slow to answer: each wallet's identity read fails the first
 * time, and later tries get no answer while the page is open.
 */
async function routeSlowIdentityReads(page: Page) {
  const asked = new Set<string>();
  const closed = new Promise<void>((resolve) => {
    page.once("close", () => resolve());
  });
  await page.route(
    `${fixture.gateway}/v1/identities/by-wallet/*`,
    async (route) => {
      const url = route.request().url();
      if (route.request().method() !== "GET") {
        await route.fallback();
        return;
      }
      if (!asked.has(url)) {
        asked.add(url);
        await route.fulfill({
          status: 503,
          headers: { "access-control-allow-origin": "*" },
          // As the fixture answers while the chain is down.
          json: { error: "unavailable" },
        });
        return;
      }
      await closed;
      await route.abort().catch(() => {});
    }
  );
}

async function watch(
  page: Page,
  baseURL: string | undefined,
  setup: {
    readonly gateway?: GatewayState | undefined;
    readonly profile?: StayCase["profile"];
    readonly byWallet?: Readonly<Record<string, unknown>> | undefined;
    readonly split?: boolean | undefined;
    readonly slow?: boolean | undefined;
    /** The chain's rule version; RULE_VERSION if not given. */
    readonly ruleVersion?: number | undefined;
    readonly api?: ApiExtra | undefined;
  }
) {
  const ruleVersion = setup.ruleVersion ?? RULE_VERSION;
  const consoleErrors: string[] = [];
  const outsideHosts = new Set<string>();
  const unknownGatewayPaths: string[] = [];
  const identityReads: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      const where = message.location().url;
      const fromGateway = where.startsWith(fixture.gateway);
      const text = message.text().slice(0, 600);
      // A failed load names what failed to load, without its query.
      const loaded = text.startsWith("Failed to load resource")
        ? ` (${where.split("?")[0]})`
        : "";
      consoleErrors.push(`${fromGateway ? "gateway: " : ""}${text}${loaded}`);
    }
  });
  await page.addInitScript(traceEmptySvgSizes);
  page.on("pageerror", (error) => {
    consoleErrors.push(
      `page error: ${error.message.replaceAll("\n", " ").slice(0, 1500)}`
    );
  });
  page.on("request", (request) => {
    if (
      request.url().startsWith(`${fixture.gateway}/v1/identities/by-wallet/`)
    ) {
      identityReads.push(request.url());
    }
  });
  await page.route("**/*", async (route) => {
    const request = route.request();
    const { hostname, pathname } = new URL(request.url());
    if (LOCAL_HOSTS.has(hostname)) {
      await route.fallback();
      return;
    }
    outsideHosts.add(hostname);
    // Stub the beacon locally. Aborting it produces a WebKit console error
    // while the slow identity read is pending.
    if (
      hostname === "pulse.walletconnect.org" &&
      pathname === "/batch" &&
      ["POST", "OPTIONS"].includes(request.method())
    ) {
      await route.fulfill({ status: 204 });
      return;
    }
    await route.abort("blockedbyclient");
  });
  await routeIdentityPageApi(page, baseURL, setup.profile, setup.api);
  await routeIdentityPageGateway(page, unknownGatewayPaths, setup.gateway);
  // A wallet's identity on the chain in place of the fixture's: added later,
  // so it answers first; any other wallet goes on to the fixture.
  const byWallet = setup.byWallet;
  if (byWallet && setup.gateway !== "down") {
    await page.route(
      `${fixture.gateway}/v1/identities/by-wallet/*`,
      async (route) => {
        const wallet = new URL(route.request().url()).pathname
          .split("/")
          .pop()!
          .toLowerCase();
        if (route.request().method() !== "GET" || !(wallet in byWallet)) {
          await route.fallback();
          return;
        }
        const data = byWallet[wallet];
        await route.fulfill(
          data === null
            ? {
                status: 404,
                headers: { "access-control-allow-origin": "*" },
                json: {
                  read: OPS_READ,
                  error: { code: "not_found", message: "nothing at this path" },
                },
              }
            : {
                headers: { "access-control-allow-origin": "*" },
                json: { read: OPS_READ, data },
              }
        );
      }
    );
  }
  // quietharbor's identity by its id, as the gateway answers it: a join
  // request's card reads it to check the wallet that asked is one of its
  // wallets. Added later than the fixture's routes, so it answers first.
  await page.route(
    (url) =>
      url.href.startsWith(fixture.gateway) &&
      url.pathname.toLowerCase() === `/v1/identities/${quiet.principalId}`,
    async (route) => {
      if (route.request().method() !== "GET" || setup.gateway === "down") {
        await route.fallback();
        return;
      }
      await route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: {
          read: OPS_READ,
          data: gatewayAnswer(`/v1/identities/by-handle/${quiet.handle}`),
        },
      });
    }
  );
  // The identity page fixture has no GET /v1/ops; the fees need the chain's
  // currency from it. Answered as the gateway does at rule version 16.
  await page.route(`${fixture.gateway}/v1/ops`, async (route) => {
    if (route.request().method() === "OPTIONS" || setup.gateway === "down") {
      await route.fallback();
      return;
    }
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        read: OPS_READ,
        data: {
          ruleVersion,
          currencyAsset: ASSET_6529_ID,
          rejoinWaitMs: 86_400_000,
        },
      },
    });
  });
  // The node's status, which the fixture doesn't answer either: the fees'
  // hints and the "Move $fake6529 to your identity" form need its rule
  // version.
  await page.route(`${fixture.gateway}/v1/status`, async (route) => {
    if (route.request().method() !== "GET" || setup.gateway === "down") {
      await route.fallback();
      return;
    }
    const stamp = { network: fixture.networkId.toLowerCase() };
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        read: OPS_READ,
        data: { finalized: stamp, head: stamp, ruleVersion },
      },
    });
  });
  // What northlight has given, as the chain keeps it per matter: the
  // activity log's REP and NIC. Any other rater's budget goes on to the
  // fixture.
  const spentPath = (matter: string) =>
    `/v1/state/0x0703${north.principalId
      .slice(2)
      .toLowerCase()
      .padStart(64, "0")}${matter}`;
  const spent = new Map([
    [spentPath("01"), NORTH_GIVEN.rep],
    [spentPath("02"), NORTH_GIVEN.nic],
  ]);
  await page.route(
    (url) =>
      url.href.startsWith(fixture.gateway) &&
      spent.has(url.pathname.toLowerCase()),
    async (route) => {
      const pathname = new URL(route.request().url()).pathname.toLowerCase();
      if (route.request().method() !== "GET" || setup.gateway === "down") {
        await route.fallback();
        return;
      }
      await route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: {
          read: OPS_READ,
          data: {
            key: pathname.slice("/v1/state/".length),
            value: "0x01",
            valueFields: { spent: spent.get(pathname) },
          },
        },
      });
    }
  );
  if (setup.split && setup.gateway !== "down") {
    await routeSplitWallet(page);
  }
  if (setup.slow) {
    await routeSlowIdentityReads(page);
  }
  const unexpected = () =>
    consoleErrors.filter(
      (text) =>
        !SANDBOX_NOISE.some((pattern) => pattern.test(text)) &&
        !/^gateway: .*status of 404/.test(text) &&
        !(
          (setup.gateway === "down" || setup.slow) &&
          /status of 503/.test(text)
        )
    );
  return {
    consoleErrors,
    outsideHosts,
    unknownGatewayPaths,
    identityReads,
    unexpected,
  };
}

async function overflowPx(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
}

async function shoot(
  page: Page,
  base: string,
  facts: readonly string[],
  watched: Awaited<ReturnType<typeof watch>>
) {
  fs.mkdirSync(RENDER_DIR, { recursive: true });
  // The first screen before the full page: a full-page capture resizes the
  // window, which moves where a phone-sized page is scrolled.
  await page.screenshot({
    path: path.join(RENDER_DIR, `${base}-first.png`),
    animations: "disabled",
  });
  await page.screenshot({
    path: path.join(RENDER_DIR, `${base}-full.png`),
    fullPage: true,
    animations: "disabled",
  });
  const overflow = await overflowPx(page);
  const errors = watched.unexpected();
  const svgSizes = await emptySvgSizes(page);
  writeIndex(
    [
      `${base}-full.png ${base}-first.png`,
      ...facts,
      `landed=${new URL(page.url()).pathname}${new URL(page.url()).hash}`,
      `inner_width=${await page.evaluate(() => window.innerWidth)}`,
      `overflow_px=${overflow}`,
      `console_errors=${errors.length}`,
      `outside_hosts=${[...watched.outsideHosts].join(",") || "none"}`,
      `chain_identity_reads=${watched.identityReads.length}`,
      `gateway_paths_without_fixture=${[...new Set(watched.unknownGatewayPaths)].join(",") || "none"}`,
      `empty_svg_sizes=${svgSizes.length}`,
    ].join(" | ")
  );
  for (const error of new Set(errors)) {
    writeIndex(`  console: ${error}`);
  }
  for (const line of new Set(svgSizes)) {
    writeIndex(`  svg: ${line}`);
  }
  expect.soft(errors, `console errors on ${base}`).toEqual([]);
  expect
    .soft(overflow, `horizontal overflow on ${base}`)
    .toBeLessThanOrEqual(2);
}

/** The identity page has drawn, and the chain's reads are in. */
/**
 * The page has loaded and its chain reads have ended. With `readsEnd`
 * false, as while the chain is slow, it doesn't wait for the reads.
 */
async function settleIdentityPage(page: Page, readsEnd = true) {
  await page.waitForLoadState("load");
  await expect(
    page.getByRole("main", { includeHidden: true }).locator("#profile-heading")
  ).toBeVisible({
    timeout: PAGE_TIMEOUT,
  });
  await expect(
    page.getByRole("main").locator("[data-identity-coming]")
  ).toHaveCount(0);
  await expect(page.getByTestId("identity-move-notice")).toHaveCount(0);
  if (readsEnd) {
    await expect(page.getByText("Reading the 6529 Network")).toHaveCount(0, {
      timeout: 30_000,
    });
  }
  await page
    .waitForLoadState("networkidle", { timeout: 10_000 })
    .catch(() => {});
}

/** The section is shown and in the window, once any scroll to it ends. */
async function expectSectionInView(page: Page, section: string) {
  if (
    section === "chain-identity-handle" ||
    section === "chain-identity-profile"
  ) {
    const name =
      section === "chain-identity-handle" ? "Handle" : "Your details";
    const dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog).toHaveAttribute("id", section, { timeout: 60_000 });
    const title = dialog.getByRole("heading", { name, exact: true });
    await expect(title).toBeFocused({ timeout: 60_000 });
    await expect(title).toBeInViewport();
    return title.isVisible();
  }
  const target = page
    .getByRole("main")
    .locator(`[id="${section}"]`)
    .filter({ visible: true });
  await expect(target.first()).toBeVisible({ timeout: 120_000 });
  await expect(target.first()).toBeInViewport({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  return target.first().isVisible();
}

/** None of your identity's changes show. */
async function expectNoOwnChanges(page: Page) {
  // Long enough for the lazy parts to have loaded, had they been allowed.
  await page.waitForTimeout(3000);
  await expect(
    page.getByRole("main").locator("[data-handle-links]")
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Edit your details" })
  ).toHaveCount(0);
  await expect(page.getByText("Change your handle")).toHaveCount(0);
  await expect(page.getByText("Balances for fees")).toHaveCount(0);
  const dialogs = page.getByRole("dialog", { includeHidden: true });
  const dialogIds = await dialogs.evaluateAll((nodes) =>
    nodes.map((node) => node.id)
  );
  for (const id of [
    "chain-identity-fees",
    "chain-identity-session",
    "chain-identity-handle",
    "chain-identity-profile",
    "chain-identity-rating",
  ]) {
    expect(dialogIds).not.toContain(id);
    await expect(
      page.getByRole("main", { includeHidden: true }).locator(`[id="${id}"]`)
    ).toHaveCount(0);
  }
}

const MOVE_LINK = "Your identity on the 6529 Network";
/** The link's name where /network/identity shows the wallet's other identity. */
const MOVE_LINK_THIS_WALLET = "This wallet's identity on the 6529 Network";

/**
 * The move notice's link to /network/identity, once the page has decided
 * it: on your own page it is left out while /network/identity would open
 * the same page again. Returns the facts for the INDEX.
 */
async function expectMoveNoticeLink(
  page: Page,
  linked: boolean,
  name: string = MOVE_LINK
): Promise<string[]> {
  const notice = page.getByRole("main").locator("[data-identity-setup]");
  if (linked) {
    await expect(notice.and(page.getByRole("link", { name }))).toHaveAttribute(
      "href",
      "/network/identity",
      { timeout: 60_000 }
    );
    return ["setup_link=/network/identity", `setup_link_name="${name}"`];
  }
  // Long enough for the own-page decision to have loaded and answered.
  await page.waitForTimeout(3000);
  await expect(notice).toHaveCount(0);
  return ["setup_link=none"];
}

const NORTH_BIO = "Collecting since 2021. Mostly Memes, some generative art.";

async function expectEmptyPicker(input: Locator) {
  const caption = await input.evaluate((node) => {
    const button = getComputedStyle(node, "::file-selector-button");
    const text = getComputedStyle(node);
    return {
      gap: Number.parseFloat(button.marginInlineEnd),
      size: Number.parseFloat(text.fontSize),
      buttonSize: Number.parseFloat(button.fontSize),
      color: text.color,
    };
  });
  expect(caption.gap).toBeGreaterThanOrEqual(8);
  expect(caption.size).toBeGreaterThan(0);
  expect(caption.size).toBe(caption.buttonSize);
  expect(caption.color).not.toBe("rgba(0, 0, 0, 0)");
}

/** The details form, open, shows the details document's fields. */
async function expectDetailsFilled(page: Page) {
  const editor = page.getByRole("dialog", {
    name: "Your details",
    exact: true,
  });
  await expect(editor.getByLabel("About", { exact: true })).toHaveValue(
    NORTH_BIO,
    {
      timeout: 60_000,
    }
  );
  await expect(editor.getByLabel("Website", { exact: true })).toHaveValue(
    "https://northlight.example"
  );
  const writes: string[] = [];
  await page.route("**/api/identity-content/**", async (route) => {
    if (route.request().method() === "POST") {
      writes.push(route.request().url());
      await route.abort();
    } else await route.fallback();
  });
  const image = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  const picture = editor
    .getByLabel("Identity picture", { exact: true })
    .and(
      page
        .getByRole("dialog", { name: "Your details" })
        .locator('input[type="file"]')
    );
  await expectEmptyPicker(picture);
  const pictureFile = {
    name: "preview.png",
    mimeType: "image/png",
    buffer: Buffer.from(image, "base64"),
  };
  const uploadPicture = editor.getByRole("button", {
    name: "Upload picture to IPFS",
  });
  await picture.setInputFiles(pictureFile);
  await expect(uploadPicture).toBeVisible();
  await expect(picture).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await editor.getByRole("button", { name: "Close", exact: true }).click();
  await expect(editor).toBeHidden();
  await page.getByRole("button", { name: "Edit your details" }).click();
  await expect(uploadPicture).toBeVisible();
  await editor.getByRole("button", { name: "Discard preview" }).click();
  await expect(uploadPicture).toHaveCount(0);
  await expectEmptyPicker(picture);
  await picture.setInputFiles(pictureFile);
  await expect(uploadPicture).toBeVisible();
  await editor.getByRole("button", { name: "Discard preview" }).click();
  const tabs = editor.getByRole("tablist", { name: "Banner" });
  const gradient = tabs.getByRole("tab", { name: "Gradient" });
  const banner = tabs.getByRole("tab", { name: "Image" });
  await expect(gradient).toHaveAttribute("aria-selected", "true");
  const form = editor.getByRole("group").first();
  const height = await form.evaluate((node) => node.clientHeight);
  await gradient.press("ArrowRight");
  await expect(banner).toBeFocused();
  const file = editor
    .getByRole("tabpanel", { name: "Image" })
    .getByLabel("Banner image", { exact: true });
  const imagePreview = editor.getByRole("img", { name: "Banner image" });
  await expect(file).toBeVisible();
  await expect(file).toHaveAccessibleName("Banner image");
  await expectEmptyPicker(file);
  const slotBackground = () =>
    file.evaluate((input: HTMLInputElement) => {
      const slot = Array.from(input.labels ?? []).find(
        (label) => label.getAttribute("aria-hidden") === "true"
      );
      return slot && getComputedStyle(slot).backgroundImage;
    });
  await expect.poll(slotBackground).toBe("none");
  expect(await form.evaluate((node) => node.clientHeight)).toBe(height);
  const chooser = page.waitForEvent("filechooser");
  await file.press("Enter");
  await (
    await chooser
  ).setFiles({
    name: "banner.png",
    mimeType: "image/png",
    buffer: Buffer.from(image, "base64"),
  });
  const upload = editor.getByRole("button", { name: "Upload banner to IPFS" });
  await expect(upload).toBeVisible();
  await expect(imagePreview).toBeVisible();
  await expect(file).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await expect(file).toHaveAccessibleName("Banner image");
  const preview = await slotBackground();
  expect(preview).toContain("blob:");
  await banner.press("ArrowLeft");
  await expect(gradient).toBeFocused();
  await expect(upload).toBeHidden();
  await expect(imagePreview).toBeHidden();
  await expect(
    editor.getByLabel("Banner color 2", { exact: true })
  ).toBeVisible();
  await banner.click();
  await expect(upload).toBeVisible();
  await expect.poll(slotBackground).toBe(preview);
  await editor.getByRole("button", { name: "Discard preview" }).click();
  await expect(imagePreview).toHaveCount(0);
  await expect.poll(slotBackground).toBe("none");
  await gradient.click();
  await expect(
    editor.getByRole("button", { name: "Save details" })
  ).toBeDisabled();
  expect(writes).toEqual([]);
  return "details_form=filled_from_document";
}

async function expectRatingLine(
  page: Page,
  mobile: boolean,
  browserName: string
) {
  const rating = { name: "REP and NIC", exact: true };
  const line = page
    .getByRole("region", rating)
    .locator("dl#chain-identity-rating");
  await expect(line).toBeVisible();
  const values = line.getByRole("definition");
  await expect(values).toHaveText([
    "91,201,830 of 91,204,330",
    "91,203,930 of 91,204,330",
  ]);
  const region = page.getByRole("region", rating);
  const info = region.getByRole("button", rating);
  const tooltip = page.getByRole("tooltip");
  await page.evaluate(() => document.fonts.ready);
  const wallet = page.getByRole("main").locator("[data-signing-wallet]");
  const centerY = (item: Locator) =>
    item.evaluate((element) => {
      const { top, height } = element.getBoundingClientRect();
      return top + height / 2;
    });
  const label = line.getByText("REP left to give", { exact: true });
  await expect(label).toBeVisible();
  await expect(line.getByText("NIC left to give")).toBeVisible();
  await expect(info).toBeVisible();
  const pairs = line.getByRole("term").locator("..");
  const rep = (await pairs.first().boundingBox())!;
  const nic = (await pairs.last().boundingBox())!;
  expect(rep.y).toBe(nic.y);
  expect(rep.height).toBe(nic.height);
  expect(nic.x - rep.x - rep.width).toBeCloseTo(mobile ? 32 : 24, 0);
  expect(await centerY(info)).toBeCloseTo(await centerY(line), 0);
  const icon = (await region
    .getByRole("button", rating)
    .locator("svg")
    .boundingBox())!;
  expect(icon.x - nic.x - nic.width).toBeCloseTo(8, 0);
  if (mobile) {
    const details = page.getByRole("button", { name: "Edit your details" });
    expect(await centerY(wallet)).toBeGreaterThan(await centerY(details));
    expect(await centerY(label)).toBeGreaterThan(await centerY(wallet));
    const signing = (await wallet.boundingBox())!;
    expect(signing.x).toBeCloseTo(rep.x, 0);
    expect(rep.y - signing.y - signing.height).toBeCloseTo(16, 0);
    expect(rep.height).toBe(62);
    await info.tap();
  } else {
    expect(rep.height).toBe(20);
    expect(await centerY(line)).toBeCloseTo(await centerY(wallet), 0);
    expect(await centerY(values.first())).toBeCloseTo(await centerY(label), 0);
    await info.hover();
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tooltip).toHaveCount(0);
    await page.getByRole("button", { name: "Change your handle" }).focus();
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(info).toBeFocused();
  }
  await expect(tooltip).toBeVisible();
  await expect(info).toHaveAccessibleDescription(
    /^Your TDH, 91,204,330, is the most REP you can give/
  );
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
}

/** The handle form's button, for an identity that has a handle. */
async function expectChangeHandleButton(page: Page) {
  const section = page.getByRole("dialog", { name: "Handle", exact: true });
  await expect(
    section.getByRole("button", { name: "Change handle" })
  ).toBeVisible({ timeout: 60_000 });
  await expect(
    section.getByRole("button", { name: "Claim handle" })
  ).toHaveCount(0);
  return "handle_button=Change handle";
}

/** One line of the page's text, short, for the INDEX. */
async function textOf(page: Page, selector: string): Promise<string> {
  const found = page
    .getByRole("main")
    .locator(selector)
    .filter({ visible: true });
  if ((await found.count()) === 0) {
    return "none";
  }
  return `"${(await found.first().innerText())
    .replaceAll(/\s+/g, " ")
    .trim()
    .slice(0, 220)}"`;
}

/** A wallet as the page's lines show it: 0x1234…abcd. */
const shortWallet = (wallet: string) =>
  `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;

/** The banner colours in northlight's details document. */
const NORTH_BANNERS = ["#1f3a8a", "#0f766e"] as const;

/**
 * What follows the slow line once the tries are over: "read-error", the
 * line that the chain couldn't be reached; "slow", nothing, as no answer
 * comes; "page", whatever the page then shows (/network/identity with no
 * wallet connected shows Connect wallet).
 */
type AfterTries = "read-error" | "slow" | "page";

/**
 * While the chain doesn't answer: Try again with the slow line once the
 * first try has failed, then what `after` says. Seconds are counted from
 * `since`.
 */
async function chainWaitFacts(
  page: Page,
  since: number,
  after: AfterTries
): Promise<string[]> {
  const seconds = () => Math.round((Date.now() - since) / 1000);
  const shown = (text: string) =>
    page.getByText(text).filter({ visible: true }).first();
  const tryAgain = page
    .getByRole("button", { name: "Try again" })
    .filter({ visible: true })
    .first();
  const facts: string[] = [];
  const offered = await tryAgain
    .waitFor({ state: "visible", timeout: 120_000 })
    .then(
      () => true,
      () => false
    );
  expect.soft(offered, "Try again shows").toBe(true);
  facts.push(
    `try_again_after_s=${offered ? seconds() : "never"}`,
    `slow_line=${(await shown(SLOW_LINE).isVisible()) ? "shown" : "none"}`
  );
  if (after === "page") {
    return facts;
  }
  if (after === "slow") {
    await page.waitForTimeout(15_000);
    await expect.soft(shown(SLOW_LINE), "the slow line stays").toBeVisible();
    await expect.soft(page.getByText(READ_ERROR_LINE)).toHaveCount(0);
    facts.push(
      `slow_line_15s_later=${(await shown(SLOW_LINE).isVisible()) ? "shown" : "none"}`
    );
    return facts;
  }
  const failed = await shown(READ_ERROR_LINE)
    .waitFor({ state: "visible", timeout: 120_000 })
    .then(
      () => true,
      () => false
    );
  expect.soft(failed, "the line that the chain couldn't be reached").toBe(true);
  facts.push(`read_error_after_s=${failed ? seconds() : "never"}`);
  return facts;
}

/**
 * "Edit your details" open: the toggle shown selected, the form filled,
 * and the banner colours as colour swatches, brought into view.
 */
async function openDetailsFacts(page: Page): Promise<string[]> {
  const toggle = page
    .getByRole("button", { name: "Edit your details", includeHidden: true })
    .filter({ visible: true })
    .first();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const filled = await expectDetailsFilled(page);
  const colours = page
    .getByRole("dialog", { name: "Your details" })
    .locator('input[type="color"]')
    .filter({
      visible: true,
    });
  await expect(colours).toHaveCount(2, { timeout: 60_000 });
  const values = await colours.evaluateAll((inputs) =>
    inputs.map((input) => (input as HTMLInputElement).value)
  );
  expect.soft(values).toEqual([...NORTH_BANNERS]);
  // Both colours are set, so each has its Clear button beside it.
  const clears: string[] = [];
  for (const name of ["Clear banner color 1", "Clear banner color 2"]) {
    const clear = page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true });
    await expect(clear).toHaveCount(1, { timeout: 60_000 });
    clears.push(`"${(await clear.innerText()).trim()}"`);
  }
  await colours.first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  return [
    filled,
    `details_toggle_expanded=${await toggle.getAttribute("aria-expanded")}`,
    `banner_colour_inputs=${values.join(",")}`,
    `banner_clear_buttons=${clears.join(",")}`,
  ];
}

/**
 * Waits for the balances card to explain both balances under `rules`, which
 * it does only once the chain's rule version is known.
 */
async function expectFeeRules(
  page: Page,
  rules: keyof typeof FEE_HINTS
): Promise<void> {
  const card = page.getByRole("main").locator('[id="chain-identity-summary"]');
  await expect(card).toContainText(FEE_HINTS[rules].wallet, {
    timeout: 120_000,
  });
  await expect(card).toContainText(FEE_HINTS[rules].identity);
  await expect(
    card.getByRole("heading", { name: "$fake6529 for fees", level: 3 })
  ).toBeVisible();
}

/**
 * The Wallets tab's fee section at the chain's rule version, where wallets
 * pay the fees: the balances card says so, "Get $fake6529" is there, and
 * there is no form to move $fake6529 to your identity.
 */
async function feeHintsFacts(page: Page): Promise<string[]> {
  await expectFeeRules(page, "wallets");
  const fees = page.getByRole("main").locator('[id="chain-identity-fees"]');
  await expect(
    fees.getByRole("button", { name: "Get $fake6529" })
  ).toBeVisible();
  const forms = await page
    .getByRole("main")
    .locator("#chain-identity-move-amount")
    .count();
  expect
    .soft(forms, "no form to move $fake6529 once wallets pay the fees")
    .toBe(0);
  await fees.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  return [
    "fee_rules=wallets",
    `move_form=${forms === 0 ? "none" : `${forms}_shown`}`,
    `fee_section=${await textOf(page, '[id="chain-identity-fees"]')}`,
  ];
}

/**
 * The Wallets tab's "Move $fake6529 to your identity" form, at a rule
 * version where identities held $fake6529: its amount field and two
 * buttons, each inside the window.
 */
async function moveFormFacts(page: Page): Promise<string[]> {
  await expectFeeRules(page, "identity");
  const amount = page.getByRole("main").locator("#chain-identity-move-amount");
  await expect(amount).toBeVisible({ timeout: 60_000 });
  const row = page
    .getByRole("main")
    .locator("#chain-identity-move-amount")
    .locator("xpath=..");
  const parts = [
    amount,
    row.getByRole("button", { name: "All", exact: true }),
    row.getByRole("button", { name: "Move to identity" }),
  ];
  for (const part of parts) {
    await expect(part).toBeVisible();
  }
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  const boxes = await Promise.all(parts.map((part) => part.boundingBox()));
  const fits = boxes.every(
    (box) => box !== null && box.x >= 0 && box.x + box.width <= width + 0.5
  );
  expect
    .soft(fits, "the amount field and its buttons fit the window")
    .toBe(true);
  await amount.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  return [
    "fee_rules=identity",
    `move_form=amount,${await row.getByRole("button").count()}_buttons`,
    `move_form_fits=${fits}`,
    `move_form_x_width=${boxes
      .map((box) =>
        box ? `${Math.round(box.x)}+${Math.round(box.width)}` : "none"
      )
      .join(",")}`,
  ];
}

/** Where your identity's changes sit, as the page shows them now. */
async function ownChangesFacts(page: Page): Promise<string[]> {
  // The section the "Signs with" line sits in, by its id.
  const signing = page
    .getByRole("main")
    .locator("[data-signing-wallet]")
    .filter({ visible: true });
  const signingIn =
    (await signing.count()) === 0
      ? "none"
      : await signing
          .first()
          .evaluate((line) => line.closest("section")?.id || "no-section");
  return [
    `signing_wallet=${await textOf(page, "[data-signing-wallet]")}`,
    `signing_wallet_in=${signingIn}`,
    `own_tools_state=${await textOf(page, "[data-own-tools-state]")}`,
    `connect_line=${await textOf(page, "[data-own-tools-connect]")}`,
    `wallets_line=${await textOf(page, "[data-manage-wallets-line]")}`,
    `wallets_line_links=${
      (
        await page
          .getByRole("main")
          .locator("[data-manage-wallets-line] a")
          .evaluateAll((links) =>
            links.map((link) => link.getAttribute("href") ?? "")
          )
      ).join(",") || "none"
    }`,
    `balances_card=${await textOf(page, '[id="chain-identity-summary"]')}`,
    `join_cards=${await page
      .getByRole("main")
      .locator('[id="chain-identity-requests"] li')
      .count()}`,
    `owner_setup=${await textOf(page, "[data-identity-setup]")}`,
  ];
}

/**
 * The header's two dates, the 6529 Network's and "Validator on record since": each
 * line's text and how many lines it takes, and the chain date's box, the
 * width its placeholder holds before the date comes.
 */
async function headerDateFacts(page: Page): Promise<string[]> {
  const measure = async (line: Locator, name: string) => {
    if ((await line.count()) === 0) {
      return [`${name}=none`];
    }
    const box = await line.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return {
        text: node.textContent ?? "",
        width: node.getBoundingClientRect().width,
        lines: new Set(
          [...range.getClientRects()].map((rect) => Math.round(rect.top))
        ).size,
      };
    });
    return [
      `${name}="${box.text}"`,
      `${name}_box=${Math.round(box.width * 100) / 100}px`,
      `${name}_lines=${box.lines}`,
    ];
  };
  const history = page
    .getByRole("main")
    .getByText("Network history", { exact: true });
  const collapsed =
    (await history.isVisible()) &&
    !(await history.evaluate((node) => node.closest("details")?.open));
  const revealHistory =
    collapsed && !(await page.getByRole("dialog").first().isVisible());
  if (revealHistory) await history.click();
  const facts = [
    ...(await measure(
      page
        .getByRole("main")
        .locator("[data-chain-since] p > span")
        .filter({ visible: true })
        .first(),
      "chain_date"
    )),
    ...(await measure(
      page
        .getByText(/^Validator on record since /)
        .filter({ visible: true })
        .first(),
      "validator_date"
    )),
  ];
  if (revealHistory) await history.click();
  return facts;
}

/** The header's links show under the name; the release link doesn't yet. */
async function expectHeaderLinks(page: Page) {
  const links = page
    .getByRole("main", { includeHidden: true })
    .locator("[data-handle-links]")
    .filter({ visible: true });
  await expect(links.first()).toBeVisible({ timeout: 120_000 });
  await expect(
    links
      .first()
      .getByRole("link", { name: "Change your handle", includeHidden: true })
  ).toBeVisible();
  await expect(page.getByText("Release your handle")).toHaveCount(0);
}

for (const input of ["keyboard", "pointer"] as const) {
  test(`History retry preserves ${input} focus behavior`, async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(PAGE_TIMEOUT * 3);
    await page.setViewportSize({ width: 390, height: 835 });
    const watched = await watch(page, baseURL, {});
    await hideNextDevOverlay(context);
    await seedSession(context, north.primary);
    let attempts = 0;
    await page.route(
      (url) =>
        url.origin === fixture.gateway &&
        url.pathname === `/v1/identities/${north.principalId}/txs`,
      async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        attempts += 1;
        await route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json:
            attempts === 1
              ? {}
              : {
                  read: { ...OPS_READ, network: fixture.networkId },
                  next: null,
                  data: {
                    principalId: north.principalId,
                    wallets: [north.primary],
                    complete: true,
                    more: false,
                    ratingsReceivedFrom: null,
                    transactions: [],
                  },
                },
        });
      }
    );
    await page.goto(`/${north.handle}/history`, { timeout: PAGE_TIMEOUT });
    await settleIdentityPage(page);
    const history = page.getByRole("region", {
      name: "Transactions on the 6529 Network",
    });
    const retry = history.getByRole("button", { name: "Try again" });
    if (input === "keyboard") await retry.press("Enter");
    else await retry.click();
    await expect(history.getByText("No transactions yet.")).toBeVisible();
    const summary = history.getByText(/This identity and its linked wallets/);
    if (input === "keyboard") {
      await expect(summary).toBeFocused();
      await expect(summary).not.toHaveCSS("box-shadow", "none");
    } else {
      await expect(summary).not.toBeFocused();
    }
    expect(attempts).toBe(2);
    await expect(
      page
        .getByText("GenerativeArtCommunityContributions", { exact: true })
        .filter({ visible: true })
    ).toBeVisible();
    await shoot(page, `history-retry-${input}-390`, [], watched);
  });
}

test.describe("Identity editor breakpoint", () => {
  test.use({ hasTouch: true, viewport: { width: 768, height: 980 } });

  test("only the bottom sheet replaces the form with picker options", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(PAGE_TIMEOUT);
    await watch(page, baseURL, {});
    await hideNextDevOverlay(context);
    await seedSession(context, north.primary);
    await page.goto(`/${north.handle}`, { timeout: PAGE_TIMEOUT });
    await settleIdentityPage(page);
    await page.getByRole("button", { name: "Edit your details" }).tap();
    const details = page.getByRole("dialog", {
      name: "Your details",
      exact: true,
    });
    const about = details.getByLabel("About", { exact: true });
    await expect(about).toHaveValue(NORTH_BIO, { timeout: 60_000 });
    await about.fill("Tablet draft");

    const classification = details.getByLabel("Classification", {
      exact: true,
    });
    const floating = page.getByRole("menu", { name: "Classification" });
    await classification.click();
    await expect(floating).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(floating).toBeHidden();
    await expect(classification).toBeFocused();
    await expect(about).toHaveValue("Tablet draft");

    await classification.click();
    await expect(floating).toBeVisible();
    const top = (await classification.boundingBox())!.y;
    await page.mouse.wheel(0, 90);
    await expect
      .poll(async () => (await classification.boundingBox())?.y)
      .toBeLessThan(top);
    await expect(floating).toBeHidden();
    await expect(about).toHaveValue("Tablet draft");

    for (const [label, choice] of [
      ["Classification", "Organization"],
      ["Statement type", "GitHub"],
    ] as const) {
      const trigger = details.getByLabel(label, { exact: true });
      await trigger.tap();
      const menu = page.getByRole("menu", { name: label });
      await expect(menu).toBeVisible();
      await expect(about).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await expect(trigger).toHaveAttribute(
        "aria-controls",
        (await menu.getAttribute("id"))!
      );
      await menu.getByRole("menuitem", { name: choice, exact: true }).tap();
      await expect(trigger).toHaveText(choice);
      await expect(menu).toBeHidden();

      await page.setViewportSize({ width: 767, height: 980 });
      await trigger.tap();
      const sheet = page.getByRole("dialog", { name: label, exact: true });
      await expect(sheet.getByRole("button", { name: "Back" })).toBeVisible();
      await expect(about).toBeHidden();
      const current = sheet.getByRole("menuitem", {
        name: choice,
        exact: true,
      });
      await expect(current).toHaveAttribute("aria-current", "true");
      await expect(current).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();

      await page.keyboard.press("ArrowDown");
      const items = sheet.getByRole("menuitem");
      await expect(items.first()).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(items.nth(1)).toBeFocused();
      const selected = await items.nth(1).innerText();
      await page.keyboard.press("Enter");
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveText(selected);
      await page.keyboard.press("ArrowUp");
      await expect(items.last()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.keyboard.press("Space");
      await expect(items.first()).toBeFocused();

      await page.setViewportSize({ width: 768, height: 980 });
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveText(selected);
      await expect(about).toHaveValue("Tablet draft");
    }
  });
});

for (const width of WIDTHS) {
  test.describe(`at ${width.name}`, () => {
    test.use({
      viewport: width.viewport,
      isMobile: width.mobile,
      hasTouch: width.mobile,
      deviceScaleFactor: 1,
    });

    test("Validators separate a place on the daily list from recorded signatures", async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(PAGE_TIMEOUT * 3);
      const watched = await watch(page, baseURL, {});
      await hideNextDevOverlay(context);
      if (width.mobile) await seedSession(context, north.primary);
      await page.goto(`/${north.handle}/validators`, { timeout: PAGE_TIMEOUT });
      await settleIdentityPage(page);
      await expect(
        page.getByText("northlight runs 2 validators on the 6529 Network.")
      ).toBeVisible();
      await expect(
        page.getByText(/On the list for this identity: 9f3a2c71\./)
      ).toBeVisible();
      const overview = { name: "Validators", exact: true };
      const rosette = page
        .getByRole("region", overview)
        .locator('img[src="/validator/result-rosette.svg"]');
      await expect(rosette).toBeVisible();
      await expect(rosette).toHaveAttribute("alt", "");
      await rosette.scrollIntoViewIfNeeded();
      await expect(rosette).toHaveJSProperty("complete", true);
      expect(
        await rosette.evaluate((image: HTMLImageElement) => image.naturalWidth)
      ).toBeGreaterThan(0);
      await rosette.evaluate((image: HTMLImageElement) => image.decode());
      const layout = await page
        .getByRole("region", overview)
        .evaluate((section) => {
          const viewport = section.querySelector("table")?.parentElement;
          const wallet = section.querySelector("dl");
          const icon = section.querySelector("img");
          const share = viewport?.querySelector("tbody td");
          if (!viewport || !wallet || !icon || !share)
            throw new Error("Missing validator overview");
          const bounds = viewport.getBoundingClientRect();
          const details = wallet.getBoundingClientRect();
          const text = document.createRange();
          text.selectNodeContents(share);
          const percentage = text.getBoundingClientRect();
          return {
            belowWallet: bounds.top >= details.bottom,
            leftGap: Math.abs(bounds.left - icon.getBoundingClientRect().left),
            rightGap: Math.abs(bounds.right - details.right),
            shareOffset: Math.abs(
              percentage.x +
                percentage.width / 2 -
                (bounds.x + bounds.width / 2)
            ),
          };
        });
      expect(layout.belowWallet).toBe(true);
      expect(layout.leftGap).toBeLessThan(1);
      expect(layout.rightGap).toBeLessThan(1);
      if (!width.mobile) expect(layout.shareOffset).toBeLessThan(1);
      const awards = page.getByRole("region", { name: "Awards" });
      for (const section of [page.getByRole("region", overview), awards]) {
        const table = section.getByRole("table");
        const viewport = section.getByRole("table").locator("xpath=..");
        if (width.viewport.width === 320) {
          await expect(table).toHaveJSProperty("tabIndex", 0);
          await expect(viewport).toHaveCSS("overflow-x", "auto");
          await expect(viewport).toHaveCSS("scrollbar-width", "none");
          await expect(table).toHaveCSS("white-space", "nowrap");
          await expect(viewport).not.toHaveCSS("mask-image", "none");
          const initialMask = await viewport.evaluate(
            (el) => getComputedStyle(el).maskImage
          );
          await table.press("ArrowRight");
          await expect
            .poll(() => viewport.evaluate((el) => el.scrollLeft))
            .toBeGreaterThan(0);
          await expect(viewport).not.toHaveCSS("mask-image", initialMask);
          await table.press("ArrowLeft");
          await expect
            .poll(() => viewport.evaluate((el) => el.scrollLeft))
            .toBe(0);
          expect(
            await section.evaluate((el) => el.scrollWidth - el.clientWidth)
          ).toBeLessThanOrEqual(1);
        } else if (!width.mobile) {
          await expect(table).toHaveJSProperty("tabIndex", -1);
          await expect(viewport).toHaveCSS("mask-image", "none");
        }
      }
      const awardsTable = awards.getByRole("table", { name: "Awards" });
      const award = awardsTable.getByRole("cell", { name: "122,050.99" });
      await expect(award.getByText("Last settled award")).toBeVisible({
        visible: width.mobile,
      });
      const firstRow = awardsTable
        .getByRole("row")
        .filter({ hasText: "122,050.99" });
      await expect(firstRow.getByRole("rowheader")).toContainText("9f3a2c71");
      await expect(awards.getByText("122,050.99")).toBeVisible();
      await expect(awards.getByText("8,508,709.25")).toBeVisible();
      const days = page.getByRole("region", { name: "Days signed and missed" });
      await expect(days.getByText(/Days without records/)).toBeVisible();
      const summary = days.getByText(/Signed 2 · Missed 1/);
      if (!width.mobile) {
        await summary.evaluate((element) =>
          element.scrollIntoView({ block: "center", behavior: "instant" })
        );
        await expect(summary).toBeInViewport({ ratio: 1 });
        await summary.hover();
        await expect
          .poll(() =>
            summary.evaluate((element) => {
              const row = element.closest("details");
              if (!row) return false;
              const highlight = getComputedStyle(row, "::before");
              return (
                highlight.content !== "none" &&
                highlight.backgroundColor !== "rgba(0, 0, 0, 0)"
              );
            })
          )
          .toBe(true);
      }
      await summary.press("Enter");
      await expect(summary).toBeFocused();
      await expect(
        days.getByText("Days missed", { exact: true })
      ).toBeVisible();
      await expect(
        days.getByText(/Not listed on any recorded day/)
      ).toBeVisible();
      await shoot(page, `validators-${width.name}`, [], watched);
    });

    test("History keeps both REP edits beside the Activity Log", async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(PAGE_TIMEOUT * 3);
      const watched = await watch(page, baseURL, {});
      await hideNextDevOverlay(context);
      await seedSession(context, north.primary);
      const headers = { "access-control-allow-origin": "*" };
      const read = { ...OPS_READ, network: fixture.networkId };
      const rating = (byte: string, value: string, received = false) => ({
        id: `0x${byte.repeat(32)}`,
        name: "RATING_SET",
        opType: 1793,
        opVersion: 1,
        principal: received ? quiet.principalId : north.principalId,
        via: [north.principalId, north.primary],
        op: {
          matter: "1",
          targetKind: "1",
          categoryName: "Photography",
          value,
          target: received ? north.principalId : quiet.principalId,
        },
        block: { height: 2400, final: true, time: 1797000000000 },
        state: "final",
        result: { ok: true },
      });
      const newer = rating("cb", "50000");
      const older = rating("ab", "40000");
      const cursors: URLSearchParams[] = [];
      await page.route(
        (url) =>
          url.origin === fixture.gateway &&
          url.pathname === `/v1/identities/${north.principalId}`,
        async (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          await route.fulfill({
            headers,
            json: {
              read,
              data: gatewayAnswer(`/v1/identities/by-handle/${north.handle}`),
            },
          });
        }
      );
      await page.route(
        (url) =>
          url.origin === fixture.gateway &&
          url.pathname === `/v1/identities/${north.principalId}/txs`,
        async (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          const params = new URL(route.request().url()).searchParams;
          const more = !params.has("after");
          if (!more) cursors.push(params);
          await route.fulfill({
            headers,
            json: {
              read,
              next: more ? newer.id : null,
              data: {
                principalId: north.principalId,
                wallets: [north.primary],
                complete: false,
                more,
                ratingsReceivedFrom: null,
                transactions: more
                  ? [rating("dd", "33000", true), newer]
                  : [newer, older],
              },
            },
          });
        }
      );
      await page.goto(`/${north.handle}/history`, { timeout: PAGE_TIMEOUT });
      await settleIdentityPage(page);
      const history = page.getByRole("region", {
        name: "Transactions on the 6529 Network",
      });
      await expect(
        history.getByText("Received", { exact: true })
      ).toBeVisible();
      await expect(history.getByText("Given", { exact: true })).toBeVisible();
      await expect(history).toContainText("Photography");
      await expect(history).toContainText("50,000");
      const first = history.getByRole("listitem").first();
      const sender = first.getByRole("link", { name: "@quietharbor" });
      await expect(sender).toHaveCSS("text-decoration-line", "none");
      await expect(first.getByRole("link", { name: /^Record for / })).toHaveCSS(
        "text-decoration-line",
        width.mobile ? "underline" : "none"
      );
      const sides = history
        .getByRole("listitem")
        .first()
        .locator('div[aria-hidden="true"]');
      await expect(sides).toHaveCSS("width", "80px");
      await expect(sides).toHaveCSS("height", "24px");
      const layout = await first.evaluate((row) => {
        const bounds = row.getBoundingClientRect();
        const sentence = row
          .querySelector("[data-sentence]")
          ?.getBoundingClientRect();
        const time = row.querySelector("time")?.getBoundingClientRect();
        const record = row
          .querySelector('a[href^="/transactions/"]')
          ?.getBoundingClientRect();
        if (!sentence || !time || !record) throw new Error("Missing record");
        const center = (box: DOMRect) => box.top + box.height / 2;
        return {
          fits: [sentence, time, record].every(
            (box) => box.left >= bounds.left && box.right <= bounds.right
          ),
          timeAboveSentence: time.bottom <= sentence.top,
          recordBesideTime:
            Math.abs(center(time) - center(record)) < 0.5 &&
            time.right <= record.left,
          recordBelowSentence: record.top >= sentence.bottom,
        };
      });
      expect(layout).toEqual({
        fits: true,
        timeAboveSentence: !width.mobile,
        recordBesideTime: width.mobile,
        recordBelowSentence: width.mobile,
      });
      await history
        .getByRole("button", { name: "Show older transactions" })
        .press("Enter");
      await expect(history).toContainText("40,000");
      expect(cursors).toHaveLength(1);
      expect(cursors[0]?.get("after")).toBe(newer.id);
      expect(cursors[0]?.get("height")).toBe(String(read.height));
      await expect(history.getByRole("listitem").last()).toBeFocused();
      await expect(history.getByRole("status")).toHaveText(
        "Transactions shown: 3"
      );
      await expect(history.getByRole("listitem")).toHaveCount(3);
      await expect(
        history.getByText("Some transactions may be missing from this list.")
      ).toBeVisible();
      await expect(
        history.getByRole("link", { name: /Record for/ }).last()
      ).toHaveAttribute("href", `/transactions/${older.id}`);
      await expect(
        page.getByRole("heading", { name: "Activity Log", exact: true })
      ).toBeVisible();
      const direction = page.getByRole("tablist", { name: "Filter direction" });
      const matter = page.getByRole("tablist", { name: "Filter matter" });
      const category = page
        .getByText("GenerativeArtCommunityContributions", { exact: true })
        .filter({ visible: true });
      await expect(category).toBeVisible();
      const recipient = page.getByRole("link", {
        name: "generative_art_collector_6529",
      });
      await expect(recipient).toBeVisible();
      for (const item of [matter, direction, category, recipient]) {
        const fits = await item.evaluate((node) => {
          const bounds = node.getBoundingClientRect();
          return (
            bounds.left >= 0 &&
            bounds.right <= window.innerWidth &&
            node.scrollWidth <= node.clientWidth + 1
          );
        });
        expect(fits, await item.innerText()).toBe(true);
      }
      await expect(
        page.getByText(/total 1,249,999/).filter({ visible: true })
      ).toBeVisible();
      await shoot(page, `history-${width.name}`, [], watched);
      await expect(recipient).toHaveCSS("text-decoration-line", "none");
      if (!width.mobile) {
        await sender.hover();
        await expect(sender).toHaveCSS("text-decoration-line", "underline");
        await recipient.hover();
        await expect(recipient).toHaveCSS("text-decoration-line", "underline");
        await expect(sender).toHaveCSS("text-decoration-line", "none");
      }
      await direction.getByRole("tab", { name: "Outgoing" }).click();
      await expect(
        direction.getByRole("tab", { name: "Outgoing" })
      ).toHaveAttribute("aria-selected", "true");
      await matter.getByRole("tab", { name: "NIC" }).click();
      await expect(matter.getByRole("tab", { name: "NIC" })).toHaveAttribute(
        "aria-selected",
        "true"
      );
      await expect.poll(() => overflowPx(page)).toBeLessThanOrEqual(2);
    });

    for (const redirect of REDIRECTS) {
      const fragment = redirect.section.replace("chain-identity-", "");
      test(`/network/identity#${redirect.section} opens the identity page at its tab`, async ({
        page,
        context,
        baseURL,
      }) => {
        test.setTimeout(PAGE_TIMEOUT * 3);
        const watched = await watch(page, baseURL, {});
        await hideNextDevOverlay(context);
        await seedSession(context, north.primary);
        const target = `/${north.handle}${redirect.tab}`;
        await page.goto(`/network/identity#${redirect.section}`, {
          timeout: PAGE_TIMEOUT,
        });
        await page.waitForURL(
          (url) =>
            url.pathname === target && url.hash === `#${redirect.section}`,
          { timeout: PAGE_TIMEOUT }
        );
        await settleIdentityPage(page);
        const inView = await expectSectionInView(page, redirect.section);
        if (redirect.section === "chain-identity-rating") {
          await expect(
            page.getByRole("region", { name: "REP and NIC", exact: true })
          ).toBeFocused();
        }
        if (redirect.section === "chain-identity-fees") {
          await expect(
            page.getByRole("heading", {
              name: "$fake6529 for fees",
              level: 3,
              exact: true,
            })
          ).toBeFocused();
        }
        await expectHeaderLinks(page);
        const extra: string[] = await expectMoveNoticeLink(page, false);
        if (redirect.section === "chain-identity-handle") {
          extra.push(await expectChangeHandleButton(page));
        }
        if (redirect.section === "chain-identity-profile") {
          extra.push(await expectDetailsFilled(page));
        }
        await shoot(
          page,
          `redirect-${fragment}-${width.name}`,
          [
            `from=/network/identity#${redirect.section}`,
            `expected=${target}#${redirect.section}`,
            `section_in_view=${inView}`,
            ...extra,
          ],
          watched
        );
      });
    }

    for (const stay of STAYS) {
      test(`/network/identity stays as the create page: ${stay.name}`, async ({
        page,
        context,
        baseURL,
      }) => {
        test.setTimeout(PAGE_TIMEOUT * 2);
        const watched = await watch(page, baseURL, stay);
        await hideNextDevOverlay(context);
        if (stay.signedIn) {
          await seedSession(context, north.primary);
        } else {
          await seedSignedOut(context);
        }
        if (stay.clock) {
          await page.clock.setFixedTime(new Date(stay.clock));
        }
        const opened = Date.now();
        await page.goto("/network/identity", { timeout: PAGE_TIMEOUT });
        await expect(
          page.getByRole("heading", { level: 1 }).first()
        ).toBeVisible({ timeout: PAGE_TIMEOUT });
        const waitFacts =
          stay.slow || stay.gateway === "down"
            ? await chainWaitFacts(page, opened, stay.slow ? "slow" : "page")
            : [];
        // The reads finish (a failed read after its retries), and the page
        // decides.
        await page
          .waitForLoadState("networkidle", { timeout: 20_000 })
          .catch(() => {});
        await page.waitForTimeout(stay.gateway === "down" ? 15_000 : 5_000);
        expect(new URL(page.url()).pathname).toBe("/network/identity");
        await expect(page.getByText("Opening your identity page")).toHaveCount(
          0
        );
        const says = (await page.getByRole("main").first().innerText())
          .replaceAll(/\s+/g, " ")
          .slice(0, 240);
        await shoot(
          page,
          `stay-${stay.name}-${width.name}`,
          [`from=/network/identity`, ...waitFacts, `page_says="${says}"`],
          watched
        );
      });
    }

    for (const stay of CONNECTED_STAYS) {
      test(`/network/identity stays, wallet connected: ${stay.name}`, async ({
        page,
        context,
        baseURL,
      }) => {
        test.setTimeout(PAGE_TIMEOUT * 3);
        const key = ScriptedWalletKey.random();
        const me = key.address.toLowerCase();
        await installScriptedWallet(context, key);
        const identity = stay.onChain
          ? {
              ...(gatewayAnswer(
                `/v1/identities/by-wallet/${north.primary}`
              ) as Record<string, unknown> & { wallets: string[] }),
            }
          : null;
        if (identity) {
          identity.wallets = [...identity.wallets, me];
        }
        const watched = await watch(page, baseURL, {
          gateway: stay.gateway,
          byWallet: { [me]: identity },
          api: {
            pending: stay.join ? [heldJoinFor(me)] : [],
            connected: { address: me, listed: stay.listed },
          },
        });
        await routeAppKitHostedReads(page);
        // The connect modal's WalletConnect and Browser Wallet rows get
        // their images, as when AppKit's image host answers; the rest of
        // that host stays blocked.
        await routeAppKitConnectorImages(page);
        await hideNextDevOverlay(context);
        await seedSession(context, me, { id: null, handle: null });
        await page.goto("/network/identity", { timeout: PAGE_TIMEOUT });
        // Connect through the page's own Connect wallet.
        const connectSection = page
          .getByRole("main")
          .locator('[id="chain-identity-connect"]');
        await expect(connectSection).toBeVisible({ timeout: PAGE_TIMEOUT });
        const option = page
          .getByTestId(`wallet-selector-${SCRIPTED_WALLET_RDNS}`)
          .or(page.getByRole("button", { name: SCRIPTED_WALLET_NAME }))
          .first();
        await expect(async () => {
          if (!(await option.isVisible())) {
            await connectSection
              .getByRole("button", { name: "Connect wallet" })
              .click({ timeout: 10_000 });
          }
          await expect(option).toBeVisible({ timeout: 20_000 });
        }, "the wallet modal did not list the scripted wallet").toPass({
          timeout: 180_000,
          intervals: [1_000],
        });
        const connected = Date.now();
        await option.click();
        // With the chain down, the lines are timed from the connect, as the
        // connected wallet's reads start then.
        const stayFacts: string[] =
          stay.gateway === "down"
            ? await chainWaitFacts(page, connected, "read-error")
            : [];
        await expect(connectSection).toHaveCount(0, { timeout: PAGE_TIMEOUT });
        // The reads finish (a failed read after its retries).
        await page
          .waitForLoadState("networkidle", { timeout: 20_000 })
          .catch(() => {});
        if (stay.gateway === "down") {
          // The page's own line once its reads have failed after their
          // tries, and its Try again. Not any role="alert": Next's route
          // announcer is one too. Soft, so a page that never says it still
          // has its picture taken.
          const main = page.getByRole("main");
          await expect
            .soft(main.getByText(READ_ERROR_LINE))
            .toBeVisible({ timeout: 180_000 });
          await expect
            .soft(main.getByRole("button", { name: "Try again" }))
            .toBeVisible();
          // Then the reads stop until someone asks again.
          const readsAtLine = watched.identityReads.length;
          await page.waitForTimeout(20_000);
          stayFacts.push(
            `chain_reads_at_line=${readsAtLine}`,
            `chain_reads_20s_later=${watched.identityReads.length}`
          );
          expect
            .soft(
              watched.identityReads.length,
              "the chain reads stop once the page says it didn't answer"
            )
            .toBe(readsAtLine);
          await expect
            .soft(main.getByText(READ_ERROR_LINE), "the line stays")
            .toBeVisible();
        } else if (stay.onChain) {
          await expect(
            page
              .getByRole("main")
              .locator("#chain-identity-rating")
              .getByRole("heading", {
                name: "REP and NIC",
              })
          ).toBeVisible({ timeout: 120_000 });
          for (const id of [
            "chain-identity-handle",
            "chain-identity-profile",
          ]) {
            const panel = page.getByRole("main").locator(`#${id}`);
            await expect(panel).toBeVisible({ timeout: 120_000 });
            await expect(
              panel.getByRole("button", { name: "Close", exact: true })
            ).toHaveCount(0);
          }
        } else {
          await expect(
            page.getByRole("heading", { name: "Create your identity" })
          ).toBeVisible({ timeout: 120_000 });
          if (stay.join) {
            // A join the page can check, asked by one of quietharbor's own
            // wallets: it offers to sign it. Soft, so the card has its
            // picture taken either way.
            const card = page
              .getByRole("main")
              .locator('[id="chain-identity-requests"]');
            await expect(card).toBeVisible({ timeout: 120_000 });
            const review = card.getByRole("button", {
              name: "Review and sign",
            });
            await expect
              .soft(review, "the join is one the page can check")
              .toBeVisible({ timeout: 120_000 });
            await expect
              .soft(card.getByText("isn't a wallet join this page can check"))
              .toHaveCount(0);
            await expect
              .soft(card.getByText("A wallet that isn't one of"))
              .toHaveCount(0);
            stayFacts.push(
              `join_review_and_sign=${(await review.isVisible()) ? "shown" : "not shown"}`
            );
          }
        }
        await page.waitForTimeout(3000);
        expect(new URL(page.url()).pathname).toBe("/network/identity");
        const says = (await page.getByRole("main").first().innerText())
          .replaceAll(/\s+/g, " ")
          .slice(0, 320);
        await shoot(
          page,
          `stay-${stay.name}-${width.name}`,
          [
            "from=/network/identity",
            "wallet=connected",
            `join_cards=${await page
              .getByRole("main")
              .locator('[id="chain-identity-requests"] li')
              .count()}`,
            ...stayFacts,
            `page_says="${says}"`,
          ],
          watched
        );
      });
    }

    test("Save details keeps the draft and shows a failed check in the editor", async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(PAGE_TIMEOUT);
      await watch(page, baseURL, {});
      await hideNextDevOverlay(context);
      await seedSession(context, north.primary);
      await page.goto(`/${north.handle}`, { timeout: PAGE_TIMEOUT });
      await settleIdentityPage(page);
      await page.getByRole("button", { name: "Edit your details" }).click();
      const editor = page.getByRole("dialog", { name: "Your details" });
      const about = editor.getByLabel("About", { exact: true });
      await expect(about).toHaveValue(NORTH_BIO, { timeout: 60_000 });
      await about.fill("Keep this draft");

      // The wallet check finds different details before either signature.
      const check = Promise.withResolvers<void>();
      await page.route(
        `${fixture.gateway}/v1/identities/by-wallet/*`,
        async (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          await check.promise;
          await route.fulfill({
            headers: { "access-control-allow-origin": "*" },
            json: { read: OPS_READ, data: null },
          });
        }
      );
      const save = editor.getByRole("button", { name: "Save details" });
      await save.click();
      try {
        await expect(save).toHaveAttribute("aria-busy", "true");
        await expect(save).toBeDisabled();
        await expect(
          editor.getByText("Preparing the transaction.")
        ).toBeInViewport();
      } finally {
        check.resolve();
      }
      const error = editor.getByRole("alert");
      await expect(error).toContainText("Reload your identity before signing.");
      await expect(error).toBeInViewport();
      await expect(about).toHaveValue("Keep this draft");
      await expect(save).toBeEnabled();
      await expect(page.getByText("Profile updated.")).toHaveCount(0);
    });

    test("the handle pencil keeps the profile in place", async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(PAGE_TIMEOUT * 2);
      await watch(page, baseURL, {});
      await hideNextDevOverlay(context);
      await seedSession(context, north.primary);
      await page.goto(`/${north.handle}`, { timeout: PAGE_TIMEOUT });
      await settleIdentityPage(page);
      const pencil = page
        .getByRole("main", { includeHidden: true })
        .getByRole("link", {
          name: "Change your handle",
          exact: true,
          includeHidden: true,
        })
        .first();
      const handle = page.getByRole("dialog", { name: "Handle", exact: true });
      const pencilTop = () =>
        pencil.evaluate((node) => node.getBoundingClientRect().top);
      await pencil.evaluate((node) =>
        window.scrollBy({
          top: node.getBoundingClientRect().top - 100,
          behavior: "instant",
        })
      );
      await expect(pencil).toBeInViewport({ ratio: 1 });
      const before = await pencilTop();
      await pencil.click();
      await page.waitForURL((url) => url.hash === "#chain-identity-handle");
      await expectSectionInView(page, "chain-identity-handle");
      await expectChangeHandleButton(page);
      expect(await pencilTop()).toBeCloseTo(before, 0);
      const input = handle.getByLabel("New handle", { exact: true });
      await input.fill("draft");
      await page.keyboard.press("Escape");
      await expect(handle).toBeHidden();
      expect(await pencilTop()).toBeCloseTo(before, 0);
      await pencil.press("Enter");
      await expectSectionInView(page, "chain-identity-handle");
      await expect(input).toHaveValue("draft");
      expect(await pencilTop()).toBeCloseTo(before, 0);
    });

    test("owner forms keep drafts across closing and switching", async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(PAGE_TIMEOUT * 2);
      const watched = await watch(page, baseURL, {});
      await hideNextDevOverlay(context);
      await seedSession(context, north.primary);
      await page.goto(`/${north.handle}`, { timeout: PAGE_TIMEOUT });
      await settleIdentityPage(page);
      const main = page.getByRole("main");
      const detailsButton = main.getByRole("button", {
        name: "Edit your details",
      });
      const handleButton = main.getByRole("button", {
        name: "Change your handle",
      });
      const details = page.getByRole("dialog", {
        name: "Your details",
        exact: true,
      });
      const handle = page.getByRole("dialog", { name: "Handle", exact: true });
      const close = details
        .or(handle)
        .getByRole("button", { name: "Close", exact: true });
      await detailsButton.click();
      await expect(
        details.getByRole("heading", { name: "Your details", exact: true })
      ).toBeFocused();
      const about = details.getByLabel("About", { exact: true });
      await expect(about).toHaveValue(NORTH_BIO, { timeout: 60_000 });
      await shoot(page, `edit-details-${width.name}`, [], watched);
      await about.fill("Draft bio");
      const panel = page
        .getByRole("dialog", { name: "Your details", exact: true })
        .locator(".mobile-wrapper-dialog");
      const bounds = await panel.boundingBox();
      expect(bounds).not.toBeNull();
      if (width.mobile) {
        expect(bounds!.width).toBeCloseTo(width.viewport.width, 0);
        expect(bounds!.y + bounds!.height).toBeCloseTo(
          width.viewport.height,
          0
        );
      } else {
        expect(bounds!.width).toBeLessThan(width.viewport.width);
        expect(bounds!.x + bounds!.width / 2).toBeCloseTo(
          width.viewport.width / 2,
          0
        );
        expect(bounds!.y).toBeGreaterThan(0);
      }
      for (const [label, choice] of [
        ["Classification", "Organization"],
        ["Statement type", "GitHub"],
      ] as const) {
        const trigger = details.getByLabel(label, { exact: true });
        if (width.mobile) {
          await trigger.scrollIntoViewIfNeeded();
          const top = (await trigger.boundingBox())!.y;
          const previous = await trigger.textContent();
          await trigger.tap();
          const sheet = page.getByRole("dialog", { name: label });
          await expect(page.getByRole("dialog")).toHaveCount(1);
          await expect(sheet).toHaveAttribute("id", "chain-identity-profile");
          await expect(about).toBeHidden();
          await expect(sheet.getByRole("menu", { name: label })).toBeVisible();
          await expect(
            sheet
              .getByRole("menu", { name: label })
              .locator('[aria-current="true"]')
          ).toHaveText(previous!);
          const back = sheet.getByRole("button", { name: "Back", exact: true });
          await expect(back).toBeVisible();
          if (label === "Statement type") await back.tap();
          else await page.keyboard.press("Escape");
          await expect(trigger).toBeFocused();
          await expect(trigger).toHaveText(previous!);
          await expect(about).toHaveValue("Draft bio");
          expect((await trigger.boundingBox())!.y).toBeCloseTo(top, 0);
          await trigger.tap();
          await expect(back).toBeVisible();
        } else {
          await trigger.press("ArrowDown");
          await expect(page.getByRole("menu", { name: label })).toBeVisible();
          await expect(page.getByRole("menuitem").first()).toBeFocused();
          await page.keyboard.press("Escape");
          await expect(trigger).toBeFocused();
          await trigger.click();
        }
        if (label === "Statement type") {
          const menu = page.getByRole("menu", { name: label });
          const threads = menu.getByRole("menuitem", {
            name: "Threads",
            exact: true,
          });
          const nft = menu.getByRole("menuitem", {
            name: "NFT account link",
            exact: true,
          });
          await expect(threads).toBeVisible();
          await nft.scrollIntoViewIfNeeded();
          await expect(nft).toBeInViewport();
          await expect(page.getByRole("dialog")).toHaveCount(1);
        }
        const item = page.getByRole("menuitem", { name: choice, exact: true });
        if (width.mobile) await item.tap();
        else await item.click();
        await expect(item).toBeHidden();
        await expect(trigger).toHaveText(choice);
        await expect(trigger).toBeFocused();
      }
      await expect(about).toHaveValue("Draft bio");
      await details
        .getByRole("button", { name: "Save details" })
        .scrollIntoViewIfNeeded();
      await expect(close).toBeInViewport();
      await close.press("Enter");
      await expect(detailsButton).toBeFocused();
      await expect(details).toBeHidden();
      await detailsButton.press("Space");
      await expect(
        details.getByLabel("Classification", { exact: true })
      ).toHaveText("Organization");
      await expect(
        details.getByLabel("Statement type", { exact: true })
      ).toHaveText("GitHub");
      await expect(about).toHaveValue("Draft bio");
      await page.keyboard.press("Escape");
      await expect(detailsButton).toBeFocused();
      await handleButton.click();
      await expect(details).toBeHidden();
      const input = handle.getByLabel("New handle", { exact: true });
      await input.fill("abcdefghijklmnop");
      await expect(input).toHaveValue("abcdefghijklmnop");
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await expect(
        handle.getByRole("button", { name: "Change handle", exact: true })
      ).toBeDisabled();
      await input.fill("a!");
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await close.click();
      await expect(handleButton).toBeFocused();
      await expect(handle).toBeHidden();
      await detailsButton.click();
      await expect(about).toHaveValue("Draft bio");
      await close.click();
      await expect(detailsButton).toBeFocused();
      await main
        .getByRole("link", { name: "Change your handle", exact: true })
        .first()
        .click();
      await expect(details).toBeHidden();
      await expect(handle.getByRole("heading")).toBeFocused();
      await expect(input).toHaveValue("a!");
      await page.keyboard.press("Escape");
      await expect(handle).toBeHidden();
      await expect(
        main.getByRole("region", { name: "REP and NIC", exact: true })
      ).toBeVisible();
    });

    for (const view of PAGES) {
      test(`identity page: ${view.name}`, async ({
        page,
        context,
        baseURL,
        browserName,
      }) => {
        test.setTimeout(PAGE_TIMEOUT * 3);
        const watched = await watch(page, baseURL, {
          gateway: view.gateway,
          split: view.split,
          slow: view.slow,
          ruleVersion:
            view.fees === "move-form" ? IDENTITY_PAYS_RULE_VERSION : undefined,
          api: view.join
            ? { pending: [heldJoinFor(view.session!)] }
            : undefined,
        });
        await hideNextDevOverlay(context);
        if (view.session) {
          await seedSession(context, view.session);
        } else {
          await seedSignedOut(context);
        }
        const opened = Date.now();
        await page.goto(view.path, { timeout: PAGE_TIMEOUT });
        // While the chain doesn't answer, the lines are timed from the
        // start, before the page settles.
        const waitFacts =
          view.own && (view.slow || view.gateway === "down")
            ? await chainWaitFacts(
                page,
                opened,
                view.slow ? "slow" : "read-error"
              )
            : [];
        await settleIdentityPage(page, !view.slow);
        const facts = [`from=${view.path}`, `own=${view.own}`, ...waitFacts];
        if (view.own && view.gateway === "not-on-chain") {
          // No identity on the chain yet: no handle on it to change.
          await page.waitForTimeout(3000);
          await expect(
            page.getByRole("main").locator("[data-handle-links]")
          ).toHaveCount(0);
          facts.push("header_handle_links=none");
          if (view.path.endsWith("/wallets")) {
            // The wallet is in no identity on the chain: it can't leave one.
            await expect(
              page.getByText(
                `${north.handle} isn't on the 6529 Network yet, and this wallet isn't in any identity there. With this wallet you can make a new identity there.`
              )
            ).toBeVisible({ timeout: 120_000 });
            await expect(
              page.getByRole("link", { name: "Make a new identity" })
            ).toHaveAttribute("href", "/network/identity");
            // quietharbor's request to add this wallet, as a card.
            await expect(
              page.getByRole("main").locator('[id="chain-identity-requests"]')
            ).toBeVisible({ timeout: 120_000 });
            await expect(
              page.getByRole("link", { name: "Leave this identity" })
            ).toHaveCount(0);
            facts.push("wallets_line=not-on-chain", "leave_link=none");
          }
        } else if (
          view.own &&
          (view.split || view.slow || view.gateway === "down")
        ) {
          // The wallet's own changes aren't here: the line says why.
          await expect(
            page
              .getByRole("main")
              .locator(
                "[data-manage-wallets-line], [data-own-tools-state], [data-own-tools-connect]"
              )
              .filter({ visible: true })
              .first()
          ).toBeVisible({ timeout: 120_000 });
          if (view.split && !view.path.endsWith("/wallets")) {
            // The Identity and Control tabs name the wallets to connect,
            // never the one signed in.
            const line = page
              .getByRole("main")
              .locator("[data-own-tools-connect]")
              .filter({ visible: true })
              .first();
            await expect(line).toBeVisible({ timeout: 120_000 });
            const text = await line.innerText();
            for (const wallet of [north.primary, north.validatorWallet]) {
              expect.soft(text).toContain(shortWallet(wallet));
            }
            expect
              .soft(text, "the line never names the wallet signed in")
              .not.toContain(shortWallet(north.madeWallet));
          }
        } else if (view.own) {
          await expectHeaderLinks(page);
          if (view.path === `/${north.handle}`) {
            for (const name of ["Edit your details", "Change your handle"]) {
              const button = page.getByRole("button", { name });
              await expect(button).toBeVisible({ timeout: 120_000 });
              await expect(button).toHaveAttribute("aria-expanded", "false");
            }
            await expectRatingLine(page, width.mobile, browserName);
            facts.push(
              `rep_left=${await textOf(page, '[id="chain-identity-rating"]')}`
            );
          }
          if (view.openDetails) {
            facts.push(...(await openDetailsFacts(page)));
          }
          if (view.fees === "hints") {
            facts.push(...(await feeHintsFacts(page)));
          } else if (view.fees === "move-form") {
            facts.push(...(await moveFormFacts(page)));
          }
        } else {
          await expectNoOwnChanges(page);
          facts.push("own_changes_shown=none");
        }
        if (view.clickHeaderHandle) {
          await page
            .getByRole("main")
            .locator("[data-handle-links]")
            .filter({ visible: true })
            .first()
            .getByRole("link", { name: "Change your handle" })
            .click();
          await page.waitForURL(
            (url) =>
              url.pathname === `/${north.handle}` &&
              url.hash === "#chain-identity-handle",
            { timeout: PAGE_TIMEOUT }
          );
          await settleIdentityPage(page);
        }
        if (view.section) {
          facts.push(
            `section=${view.section}`,
            `section_in_view=${await expectSectionInView(page, view.section)}`
          );
        }
        if (view.clickHeaderHandle) {
          facts.push(await expectChangeHandleButton(page));
        }
        // Your own page, with your identity on the chain: /network/identity
        // would open it again, so the notice doesn't link there.
        facts.push(
          ...(await expectMoveNoticeLink(
            page,
            view.own && (view.noticeLinked ?? view.gateway === "not-on-chain"),
            view.split ? MOVE_LINK_THIS_WALLET : MOVE_LINK
          ))
        );
        if (view.own) {
          facts.push(...(await ownChangesFacts(page)));
        }
        facts.push(...(await headerDateFacts(page)));
        await shoot(page, `page-${view.name}-${width.name}`, facts, watched);
      });
    }
  });
}
