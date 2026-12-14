import type { E2eeApiClient } from "../../../lib/e2ee/api";

/** SLH-DSA-SHAKE-128s verification (lib/e2ee/pq/validity.ts SlhDsaVerify). */
export type FakePqVerify = (
  publicKey: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array
) => Promise<boolean>;

export interface FakeResponse {
  status: number;
  body: any;
}

export interface FakeFault {
  method: string;
  path: RegExp;
  status: number;
  code?: string;
  /** Number of requests to fail; -1 = until removed. Default 1. */
  times?: number;
}

export interface FakeLogItemContext {
  profileId: string;
  deviceKey: string;
}

export interface FakeDeliveryService {
  importLegacyPqRecord(
    profileId: string,
    body: Parameters<E2eeApiClient["createPqEnrolment"]>[0]
  ): ReturnType<E2eeApiClient["createPqEnrolment"]>;
  handle(
    method: string,
    path: string,
    input?: {
      profileId?: string;
      body?: unknown;
      query?: Record<string, string>;
    }
  ): Promise<FakeResponse>;
  state: {
    pqEnrolmentEnabled: unknown;
    pqActiveBackups: Map<string, string>;
    notifyLog: {
      group: string;
      sender_profile_id: string;
      hints: { profile_id: string; kind: string }[];
    }[];
    wakes: { profile_id: string; reason: string; group: string }[];
    reports: {
      id: string;
      verified: boolean;
      sender_profile_id: string | null;
      reason: string;
      body: string;
    }[];
    requests: {
      method: string;
      path: string;
      profileId: string;
      status: number;
      code: string | null;
    }[];
    rosterRepairs?: number;
    [key: string]: any;
  };
  setDmPolicy(
    profileId: string,
    value: "EVERYONE" | "PEOPLE_I_FOLLOW" | "NOBODY" | "GROUP_MEMBERS"
  ): void;
  /** GROUP_MEMBERS with the given members; followed profiles bypass by default. */
  setDmGroup(
    profileId: string,
    memberProfileIds: string[],
    allowFollowed?: boolean
  ): void;
  setAttachmentsEnabled(enabled: boolean): void;
  follow(subscriber: string, target: string): void;
  block(blocker: string, blocked: string): void;
  unblock(blocker: string, blocked: string): void;
  setWallets(profileId: string, wallets: string[]): void;
  storeLoginGrant(input: {
    message: string;
    signature: string;
    wallet: string;
  }): string;
  revokeLoginGrant(grantId: string): void;
  subscribe(
    profileId: string,
    listener: (event: { type: string; data: unknown }) => void
  ): () => void;
  addFault(fault: FakeFault): () => void;
  clearFaults(): void;
  /** Applies the server's KeyPackage claim limits (fixed clock windows). */
  limitClaims(
    limits: {
      perProfile: number;
      perTargetDevice: number;
      windowMs: number;
    } | null
  ): void;
  /** false: an API from before replace_one_time, which refuses it (400). */
  setReplaceOneTime(enabled: boolean): void;
  hold(path: RegExp): {
    waiting(): number;
    /** Resolves once a matching POST is being held. */
    arrived(): Promise<void>;
    release(): void;
  };
  setTamper(fn: ((item: any, context: FakeLogItemContext) => any) | null): void;
  group(g: string): any;
  devicesOf(profileId: string): any[];
  /** D172: closes (false: v1 grants and 0x004F refused) or reopens the transition window. */
  setV1GrantsAccepted(accepted: boolean): void;
  /** D172 seed: a v1 (0x004F) grant on a registered device, no KeyPackages. */
  markLegacySuiteDevice(
    deviceKey: string,
    signed: { grant: unknown; wallet_signature: string }
  ): Promise<{ device_key: string; grant_id: string }>;
  /**
   * false: a server from before device approval (no pq fields on
   * GET e2ee/me, 404 on the pq routes, approvals ignored).
   */
  setPqEnabled(enabled: boolean): void;
  /** D258(b): the cutoff (ms), or null for none. */
  setPqCutoff(cutoffAt: number | null): void;
  /** E2EE_PQ_WALLET_RESET: true lets a wallet enrolment replace the current one. */
  setPqWalletReset(enabled: boolean): void;
  /** Checks grant signatures; without one only their length is checked. */
  setPqVerify(verify: FakePqVerify | null): void;
  /**
   * true: a claim body with a field the server does not know is refused
   * (400), as the backend's Joi schema does (`pq_aware` only with pq on).
   */
  setStrictClaimFields(strict: boolean): void;
}

export function createFakeDeliveryService(options?: {
  now?: () => number;
  attachmentsEnabled?: boolean;
  /** D172: false starts with the v1-grant transition window closed. */
  v1GrantsAccepted?: boolean;
  /** false: an API from before replace_one_time, which refuses it (400). */
  replaceOneTime?: boolean;
  /** false: a server from before device approval (on by default). */
  pqEnabled?: boolean;
  legacyPqApi?: boolean;
  /** D258(b): the cutoff (ms); none by default. */
  pqCutoffAt?: number | null;
  /** E2EE_PQ_WALLET_RESET on (off by default). */
  pqWalletReset?: boolean;
  /** Checks grant signatures; without one only their length is checked. */
  pqVerify?: FakePqVerify;
  /** Refuses unknown claim fields (400), as the backend's Joi schema does. */
  strictClaimFields?: boolean;
}): FakeDeliveryService;
export function createFakeApiClient(
  ds: FakeDeliveryService,
  profileId: string
): E2eeApiClient;
export function verifyEd25519(
  publicKey: string,
  digest: string,
  signature: string
): boolean;
export function entryDigest(
  g: string,
  epoch: number,
  kind: "commit" | "proposal",
  entryHash: string,
  epochCommitment: string,
  nextCommitKey: string,
  paddedLen: number
): string;
export function rosterDigest(
  g: string,
  epoch: number,
  deviceKeys: string[]
): string;
export function revokeDigest(
  target: string,
  revoker: string,
  revokedAt: number
): string;
export function messageDigest(
  g: string,
  epoch: number,
  body: Uint8Array
): string;
export function grantStatement(deviceKey: string, expiresAt: number): string;
export function grantTypedData(grant: unknown): unknown;
