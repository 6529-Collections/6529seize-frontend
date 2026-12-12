import type { E2eeApiClient } from "../api";
import { asE2eeApiError } from "../api-errors";
import type {
  ApiE2eePqEnrolment,
  ApiE2eePqFirstState,
  ApiE2eePqGrant,
  ApiE2eePqProfile,
} from "../api-types";
import { digestBytes } from "../digests";
import {
  getDefaultPqApprovalKeyStore,
  type PqApprovalKeyStore,
} from "../pq/approval-key-store";
import type { PqKeyChange } from "../pq/key-change";
import {
  announcementDigest,
  keyHash,
  PQ_SIGNATURE_CONTEXT,
  type PqPublicKey,
} from "../pq/records";
import { PqSigner } from "../pq/signer";
import {
  createPqVerifiedGrantCache,
  evaluatePqValidity,
  verifyEnrolmentSignature,
  type PqValidity,
  type PqVerifiedGrantCache,
} from "../pq/validity";
import type { E2eePqSigner, E2eePqState } from "../types";
import { RetryableError } from "./errors";

/**
 * Post-quantum device approval state of one engine (D258(b)): a cache of
 * each person's GET /e2ee/profiles/{id}/pq record, evaluated with contract
 * section 3, plus this device's approval-key and flow state. The rules that
 * use it live in pq.ts.
 */

/**
 * A person's record is read again after 30 minutes. Changes come sooner
 * through E2EE_PQ_CHANGED and device events, which mark it stale.
 */
const PQ_PROFILE_TTL_MS = 30 * 60_000;
/**
 * At most one read of a person's record a minute for E2EE_PQ_CHANGED
 * (events in between coalesce), and for a no-I/O check that found none.
 */
const PQ_EVENT_REFRESH_MS = 60_000;

/** The pq fields of GET /e2ee/me. */
interface PqServerFields {
  /** When wallet-only devices stop being trusted (ms), or null. */
  readonly cutoffAt: number | null;
  /** The profile's current enrolment id (lowercase), or null. */
  readonly enrolmentId: string | null;
}

/** One person's pq record as this device checked it. */
export interface PqEvaluation {
  readonly profileId: string;
  /** The record as served, its grants without their signatures. */
  readonly profile: ApiE2eePqProfile;
  /**
   * The current enrolment when its record and wallet signature check out
   * here; null when there is none or it does not.
   */
  readonly enrolment: ApiE2eePqEnrolment | null;
  /** The server lists an enrolment that does not check out here. */
  readonly enrolmentRejected: boolean;
  /** Contract section 3 under `enrolment` (grants without signatures). */
  readonly validity: PqValidity;
  /**
   * Device key -> keyHash of its announced approval key, for the devices
   * whose Ed25519 announcement verifies (contract 2.3).
   */
  readonly announced: ReadonlyMap<string, string>;
  readonly fetchedAt: number;
}

interface CachedEvaluation {
  evaluation: PqEvaluation;
  stale: boolean;
}

interface InFlight {
  /** Which read this is (reads are numbered as they start). */
  readonly seq: number;
  readonly generation: number;
  readonly promise: Promise<PqEvaluation>;
}

interface PqStateDeps {
  readonly api: E2eeApiClient;
  readonly now: () => number;
  /**
   * Ed25519 check with the MLS module; null while the module is not loaded
   * (announcements cannot be checked yet).
   */
  readonly verifyEd25519: (
    publicKey: string,
    digest32: Uint8Array,
    signature: string
  ) => boolean | null;
  readonly verifyContractSignature?:
    | ((wallet: string, hash: string, signature: string) => Promise<boolean>)
    | undefined;
  /** The engine's signer; absent: a worker signer created on first use. */
  readonly signer?: E2eePqSigner | undefined;
  /** Absent: the IndexedDB store (memory where IndexedDB is missing). */
  readonly approvalKeyStore?: PqApprovalKeyStore | undefined;
  /**
   * Hands a detected key change to the notices (pq.ts reportPqKeyChange);
   * true once they took it.
   */
  readonly reportKeyChange: (change: PqKeyChange) => Promise<boolean>;
  readonly rememberCutoff?: (profileId: string, at: number) => Promise<void>;
}

const lower = (value: string): string => value.toLowerCase();

const isNotFound = (error: unknown): boolean =>
  asE2eeApiError(error)?.status === 404;

/**
 * A checked grant without its signature (about 10 KB as base64): cached
 * records keep each grant's verdict and id, not the bytes that proved it.
 */
const withoutSignature = (grant: ApiE2eePqGrant): ApiE2eePqGrant => ({
  ...grant,
  signature: "",
});

function withoutSignatures(
  profile: ApiE2eePqProfile,
  validity: PqValidity
): { profile: ApiE2eePqProfile; validity: PqValidity } {
  return {
    profile: { ...profile, grants: profile.grants.map(withoutSignature) },
    validity: {
      ...validity,
      grants: validity.grants.map((verdict) => ({
        ...verdict,
        grant: withoutSignature(verdict.grant),
      })),
      latestValidGrants: new Map(
        [...validity.latestValidGrants].map(([deviceKey, grant]) => [
          deviceKey,
          withoutSignature(grant),
        ])
      ),
    },
  };
}

export class PqState {
  private readonly deps: PqStateDeps;
  private readonly entries = new Map<string, CachedEvaluation>();
  private readonly inFlight = new Map<string, InFlight>();
  private readonly generations = new Map<string, number>();
  /** The read whose result each cached evaluation is: an older one never replaces it. */
  private readonly storedSeq = new Map<string, number>();
  private reads = 0;
  private readonly grantCache: PqVerifiedGrantCache =
    createPqVerifiedGrantCache();
  private ownedSigner: PqSigner | null = null;
  private store: PqApprovalKeyStore | null = null;
  /** When an E2EE_PQ_CHANGED refresh of each person last ran. */
  private readonly eventRefreshes = new Map<string, number>();
  /** When a no-I/O check last asked for each person's record. */
  private readonly warmed = new Map<string, number>();
  /** Key changes handed to the notices in this run ("profile
enrolment"). */
  private readonly reported = new Set<string>();

  /**
   * The pq fields of the last GET /e2ee/me in this run: undefined before
   * the first answer, null when the server has none (a server from before
   * device approval: then nothing PQ happens).
   */
  server: PqServerFields | null | undefined = undefined;
  /** Only the latest /me request can open first enrolment. Never persisted. */
  enrolmentRead = 0;
  firstEnrolment: ApiE2eePqFirstState | null = null;
  firstLocal: { deviceKey: string; requestId: string | null } | null = null;
  enrolmentEnabled = false;
  enrolmentUnavailable = false;

  closeEnrolment(): void {
    this.enrolmentRead += 1;
    this.firstEnrolment = null;
    this.firstLocal = null;
    this.enrolmentUnavailable ||= this.enrolmentEnabled;
    this.enrolmentEnabled = false;
  }

  /** This device's approval key (public part), once loaded or made. */
  ownKey: PqPublicKey | null = null;
  /**
   * "announced": the server lists this device's own key. "conflict": it
   * lists another one (write-once), so this device cannot approve.
   */
  keyState: "unknown" | "announced" | "conflict" = "unknown";
  /** Grants still to sign after an enrolment (contract F2), or null. */
  reauthorization: { done: number; total: number } | null = null;
  /**
   * Background signing found no signing worker: renewals and the rest of an
   * enrolment wait for the user (v1.3 section 11.8).
   */
  signingWaits = false;
  /**
   * Grants 6529.io refused in this run ("enrolment:device", with
   * ":renewal" for a renewal): not signed again until a reload.
   */
  readonly refusedGrants = new Set<string>();
  /** An enrolment runs on this device: background re-signing waits. */
  enrolling = false;
  /** The background pass in flight (pq.ts runPqBackground). */
  background: Promise<void> | null = null;
  backgroundAgain = false;
  /** Bumps whenever a cached record changes. */
  version = 0;
  /** The last getPqState() result and its signature (stable snapshots). */
  stateCache: {
    readonly signature: string;
    readonly state: E2eePqState;
  } | null = null;

  constructor(deps: PqStateDeps) {
    this.deps = deps;
  }

  /** The signer: the injected one, or a worker signer made on first use. */
  signer(): E2eePqSigner {
    if (this.deps.signer) {
      return this.deps.signer;
    }
    this.ownedSigner ??= new PqSigner();
    return this.ownedSigner;
  }

  approvalKeyStore(): PqApprovalKeyStore {
    this.store ??= this.deps.approvalKeyStore ?? getDefaultPqApprovalKeyStore();
    return this.store;
  }

  reportKeyChange(change: PqKeyChange): Promise<boolean> {
    return this.deps.reportKeyChange(change);
  }

  /** True the first time in this run a key change is about to be reported. */
  claimReport(profileId: string, enrolmentId: string): boolean {
    const key = `${profileId}
${enrolmentId}`;
    if (this.reported.has(key)) {
      return false;
    }
    this.reported.add(key);
    return true;
  }

  /**
   * True when a no-I/O check may ask for the person's record now: not in
   * the last minute.
   */
  claimWarm(profileId: string): boolean {
    const now = this.deps.now();
    const last = this.warmed.get(profileId);
    if (last !== undefined && now - last < PQ_EVENT_REFRESH_MS) {
      return false;
    }
    this.warmed.set(profileId, now);
    return true;
  }

  /**
   * E2EE_PQ_CHANGED for the person: the cached record, older than the
   * event, no longer decides anything that reads it (an add reads it again
   * first). Returns how long the event-driven read waits: at most one a
   * minute per person, so a burst of events costs one download.
   */
  noteChanged(profileId: string): number {
    this.invalidate(profileId);
    const last = this.eventRefreshes.get(profileId);
    return last === undefined
      ? 0
      : Math.max(0, last + PQ_EVENT_REFRESH_MS - this.deps.now());
  }

  /** The event-driven read of the person's record starts now. */
  noteEventRefresh(profileId: string): void {
    this.eventRefreshes.set(profileId, this.deps.now());
  }

  /** Stops the signer this state made (not an injected one). */
  dispose(): void {
    this.ownedSigner?.terminate();
    this.ownedSigner = null;
  }

  /** Whether the Ed25519 announcement of `deviceKey`'s approval key verifies. */
  verifyAnnouncement(
    deviceKey: string,
    approvalPublicKey: string,
    signature: string
  ): boolean | null {
    let digest: string;
    try {
      digest = announcementDigest(deviceKey, keyHash(approvalPublicKey));
    } catch {
      return false;
    }
    return this.deps.verifyEd25519(
      lower(deviceKey),
      digestBytes(digest),
      lower(signature)
    );
  }

  /** The cached evaluation of `profileId`, fresh or not (no I/O). */
  snapshot(profileId: string): PqEvaluation | null {
    return this.entries.get(profileId)?.evaluation ?? null;
  }

  /**
   * Whether `evaluate(profileId)` would answer from the cache: a record not
   * marked stale and younger than its lifetime.
   */
  isFresh(profileId: string): boolean {
    return this.freshEvaluation(profileId, PQ_PROFILE_TTL_MS) !== null;
  }

  private freshEvaluation(
    profileId: string,
    maxAgeMs: number
  ): PqEvaluation | null {
    const cached = this.entries.get(profileId);
    if (!cached || cached.stale || maxAgeMs <= 0) {
      return null;
    }
    const age = this.deps.now() - cached.evaluation.fetchedAt;
    return age >= 0 && age <= maxAgeMs ? cached.evaluation : null;
  }

  /** The people with a cached evaluation. */
  cachedProfiles(): string[] {
    return [...this.entries.keys()];
  }

  /**
   * Marks the record stale: the next evaluate() reads it again. The
   * snapshot stays for synchronous readers until then.
   */
  invalidate(profileId: string): void {
    this.generations.set(profileId, this.generation(profileId) + 1);
    const cached = this.entries.get(profileId);
    if (cached) {
      cached.stale = true;
    }
  }

  /**
   * Drops every cached record (the server's pq support went away). The
   * pins live in the trust record and stay.
   */
  clear(): void {
    // A first read may still be pending when the API rolls back.
    for (const profileId of new Set([
      ...this.entries.keys(),
      ...this.inFlight.keys(),
    ])) {
      this.invalidate(profileId);
    }
    this.entries.clear();
    this.version += 1;
  }

  /**
   * The person's evaluation, read again when older than `maxAgeMs` or
   * invalidated; concurrent reads share one request. `maxAgeMs` 0 always
   * starts a new read (a flow that must see the server's current record).
   * A failed read throws a RetryableError: a record that is stale or past
   * its age never stands in for the server's answer (the snapshot stays for
   * the no-I/O checks).
   */
  async evaluate(
    profileId: string,
    maxAgeMs = PQ_PROFILE_TTL_MS
  ): Promise<PqEvaluation> {
    const forced = maxAgeMs <= 0;
    const cached = this.freshEvaluation(profileId, maxAgeMs);
    if (cached) {
      return cached;
    }
    const generation = this.generation(profileId);
    let running = forced ? undefined : this.inFlight.get(profileId);
    if (running?.generation !== generation) {
      this.reads += 1;
      const seq = this.reads;
      running = {
        seq,
        generation,
        promise: this.load(profileId, generation, seq),
      };
      this.inFlight.set(profileId, running);
    }
    try {
      return await running.promise;
    } catch {
      throw new RetryableError("post-quantum record lookup failed");
    }
  }

  private generation(profileId: string): number {
    return this.generations.get(profileId) ?? 0;
  }

  private async load(
    profileId: string,
    generation: number,
    seq: number
  ): Promise<PqEvaluation> {
    try {
      const profile = await this.read(profileId);
      // Even a profile without an enrolment can supply an earlier cutoff.
      if (typeof profile.cutoff_at === "number") {
        await this.deps.rememberCutoff?.(profileId, profile.cutoff_at);
      }
      const evaluation = await this.check(profileId, profile);
      // The caller may act on the returned evaluation immediately. A
      // delayed response cannot authorize anything after a revocation,
      // server rollback or newer read, even when the cache is up to date.
      if (
        this.generation(profileId) !== generation ||
        (this.storedSeq.get(profileId) ?? 0) > seq
      ) {
        throw new RetryableError("post-quantum record changed during lookup");
      }
      this.storedSeq.set(profileId, seq);
      this.entries.set(profileId, { evaluation, stale: false });
      this.version += 1;
      return evaluation;
    } finally {
      if (this.inFlight.get(profileId)?.seq === seq) {
        this.inFlight.delete(profileId);
      }
    }
  }

  private async read(profileId: string): Promise<ApiE2eePqProfile> {
    try {
      const profile = await this.deps.api.getProfilePq(profileId);
      if (profile.profile_id !== profileId) {
        throw new RetryableError("post-quantum record of another profile");
      }
      return profile;
    } catch (error) {
      // 6529.io answers every profile once it answers device approval, so a
      // 404 then is a fault to retry; before that, the route is missing.
      if (!isNotFound(error) || this.server !== null) {
        throw error;
      }
      // No record (the route is missing): as a profile that never enrolled.
      return {
        profile_id: profileId,
        enrolment: null,
        previous_enrolments: [],
        grants: [],
        devices: [],
        cutoff_at: null,
      };
    }
  }

  private async check(
    profileId: string,
    profile: ApiE2eePqProfile
  ): Promise<PqEvaluation> {
    const announced = this.announcedKeys(profile);
    const enrolment = await this.checkedEnrolment(profileId, profile);
    const validity = await evaluatePqValidity({
      profileId,
      enrolment,
      grants: enrolment ? profile.grants : [],
      devices: profile.devices,
      nowMs: this.deps.now(),
      // The signer is made only when there is a grant to check.
      verify: (publicKey, message, signature) =>
        this.signer().verify(
          publicKey,
          message,
          PQ_SIGNATURE_CONTEXT,
          signature
        ),
      verifyAnnouncement: (deviceKey) =>
        Promise.resolve(announced.has(lower(deviceKey))),
      cache: this.grantCache,
    });
    return {
      profileId,
      ...withoutSignatures(profile, validity),
      enrolment,
      enrolmentRejected: profile.enrolment !== null && enrolment === null,
      announced,
      fetchedAt: this.deps.now(),
    };
  }

  /** The listed enrolment when its wallet signature checks out here. */
  private async checkedEnrolment(
    profileId: string,
    profile: ApiE2eePqProfile
  ): Promise<ApiE2eePqEnrolment | null> {
    if (profile.enrolment === null) {
      return null;
    }
    const verification = await verifyEnrolmentSignature(profile.enrolment, {
      verifyContractSignature: this.deps.verifyContractSignature,
      expectedProfileId: profileId,
    });
    return verification.ok ? profile.enrolment : null;
  }

  /** keyHash of each device's announced key whose announcement verifies. */
  private announcedKeys(profile: ApiE2eePqProfile): Map<string, string> {
    const out = new Map<string, string>();
    for (const device of profile.devices) {
      const publicKey = device.approval_public_key;
      const signature = device.approval_key_signature;
      if (publicKey === null || signature === null) {
        continue;
      }
      const ok = this.verifyAnnouncement(
        device.device_key,
        publicKey,
        signature
      );
      if (ok === null) {
        // The MLS module is not loaded: nothing can be judged yet.
        throw new RetryableError("post-quantum announcements not checkable");
      }
      if (ok) {
        out.set(lower(device.device_key), keyHash(publicKey));
      }
    }
    return out;
  }
}
