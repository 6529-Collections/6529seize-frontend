import type { Hex } from "viem";
import type { Config } from "wagmi";
import { z } from "zod";
import { publicEnv } from "@/config/env";
import {
  getProfileWave,
  type ApiProfileWaveResponse,
} from "@/services/api/profile-wave-api";
import { nativeProfileCurationAvailable } from "@/lib/identity-move/editGuard";
import { checkedWaveName } from "@/lib/chain-waves/waveCreateDocument";
import { getOnlyMeGroupDescription } from "@/components/waves/create-wave/services/waveGroupService";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import type { ApiWaveCurationRequest } from "@/generated/models/ApiWaveCurationRequest";
import { objectId, ObjectKind } from "@/lib/chain/codec/ids";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { groupDefinitionOf } from "@/lib/chain-waves/groupDefinition";
import { sameGroupForm } from "@/lib/chain-waves/groupRecordForm";
import { writeChainGroupCreate } from "@/lib/chain-waves/groupWriters";
import { identityOfWallet } from "@/lib/chain-waves/signing";
import { createdWaveId } from "@/lib/chain-waves/waveCreateOps";
import {
  createChainWave,
  waveListed,
} from "@/lib/chain-waves/waveCreateWriters";
import {
  commonApiFetch,
  commonApiPost,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";
import { getProfileCurationSourceWaveName } from "./userPageProfileWave.helpers";

type Step = "permissions" | "source" | "curation" | "profile";
export class CurationSetupIssue extends Error {
  constructor(
    readonly issue:
      | "pending"
      | "retry"
      | "storage"
      | "changed"
      | "busy"
      | "paused"
      | "desktop"
  ) {
    super(issue);
  }
}

const signed = z.object({
  txId: z
    .string()
    .regex(/^0x[0-9a-f]{64}$/i)
    .transform((id) => id as Hex),
  expiresAt: z.number().int().positive().nullable(),
});
const checkpoint = z.object({
  primary: z.string(),
  name: z.string().trim().min(1).max(50),
  group: signed,
  wave: signed.optional(),
});
type Progress = z.infer<typeof checkpoint>;
type Signed = z.infer<typeof signed>;

const storageKey = (profile: ApiIdentity) =>
  `profile-curation:v1:${publicEnv.NEXT_PUBLIC_CHAIN_NETWORK_ID ?? ""}:${profile.id ?? ""}`;

export function loadCurationProgress(profile: ApiIdentity): Progress | null {
  try {
    const data = localStorage.getItem(storageKey(profile));
    return data === null ? null : checkpoint.parse(JSON.parse(data));
  } catch {
    // Corrupt or inaccessible receipts are never evidence that a new fee is safe.
    throw new CurationSetupIssue("storage");
  }
}

function save(profile: ApiIdentity, progress: Progress | null) {
  const key = storageKey(profile);
  try {
    if (progress === null) {
      localStorage.removeItem(key);
      return;
    }
    const raw = JSON.stringify(checkpoint.parse(progress));
    localStorage.setItem(key, raw);
    if (localStorage.getItem(key) !== raw) throw new Error("not persisted");
  } catch {
    throw new CurationSetupIssue("storage");
  }
}

interface Setup {
  readonly profile: ApiIdentity;
  readonly selection: ApiProfileWaveResponse | undefined;
  readonly config: Config;
  readonly wallet: Hex;
  readonly name: string;
  readonly inDesktop: boolean;
  readonly assertCurrent: () => void;
  readonly step: (step: Step) => void;
  readonly finish: (wave: ApiWave, curation: ApiWaveCuration) => Promise<void>;
}

// Only the node can prove that an interrupted write can no longer land.
async function missing(
  profile: ApiIdentity,
  receipt: Signed,
  rollback: Progress | null,
  assertCurrent: () => void
): Promise<never> {
  const { tx, heights } = await chainGateway.readTx(receipt.txId);
  assertCurrent();
  const expired =
    tx === null &&
    receipt.expiresAt !== null &&
    heights.finalizedTime !== null &&
    heights.finalizedTime >= receipt.expiresAt;
  const refused =
    (tx?.status === "failed" && tx.final !== false) ||
    ((tx?.status === "final" || tx?.final === true) &&
      tx.result !== undefined &&
      Number(tx.result.code) !== 0);
  if (!expired && !refused) throw new CurationSetupIssue("pending");
  const latest = loadCurationProgress(profile);
  if ((latest?.wave ?? latest?.group)?.txId !== receipt.txId) {
    throw new CurationSetupIssue("busy");
  }
  save(profile, rollback);
  // Never launch another signature in response to checking an old one.
  throw new CurationSetupIssue("retry");
}

async function permissions(setup: Setup, prior: Progress | null) {
  const { profile, config, wallet, assertCurrent, name } = setup;
  const primary = profile.primary_wallet.toLowerCase();
  if (prior && prior.primary !== primary)
    throw new CurationSetupIssue("changed");
  const group = getOnlyMeGroupDescription(primary);
  const identity = await identityOfWallet(wallet);
  assertCurrent();
  if (
    profile.chain_id &&
    identity.principalId.toLowerCase() !== profile.chain_id.toLowerCase()
  ) {
    throw new CurationSetupIssue("changed");
  }
  let progress = prior;
  if (!progress) {
    const receipt = await writeChainGroupCreate(config, wallet, {
      payload: { name: `Only ${profile.handle ?? "Me"}`, group },
      onStage: assertCurrent,
      beforeSubmit(txId, expiresAt) {
        assertCurrent();
        if (loadCurationProgress(profile)) throw new CurationSetupIssue("busy");
        save(profile, { primary, name, group: { txId, expiresAt } });
      },
    });
    progress = loadCurationProgress(profile);
    if (progress?.group.txId !== receipt.txId)
      throw new CurationSetupIssue("storage");
  }
  assertCurrent();
  const id = objectId(progress.group.txId, 0, ObjectKind.GROUP);
  const current = await wavesGateway.getGroupRecord(id);
  assertCurrent();
  if (!current) {
    if (progress.wave) throw new CurationSetupIssue("pending");
    return missing(profile, progress.group, null, assertCurrent);
  }
  if (
    current.groupId !== id ||
    current.controller.toLowerCase() !== identity.principalId.toLowerCase() ||
    current.definition.storedIncludes > 0 ||
    current.definition.storedExcludes > 0 ||
    !sameGroupForm(
      current.definition,
      groupDefinitionOf(group, { rater: null, defHash: null })
    )
  ) {
    throw new CurationSetupIssue("changed");
  }
  return { progress, id };
}

// Give the site a short chance to copy the block. A longer delay leaves
// the receipt intact and the owner can close the dialog and check later.
async function findCopiedWave(id: Hex, assertCurrent: () => void) {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0)
      await new Promise<void>((resolve) => setTimeout(resolve, 2000));
    assertCurrent();
    const wave = await commonApiFetch<ApiWave>({
      endpoint: `waves/${id}`,
      errorMode: "structured",
    }).catch((error: unknown) => {
      if (getStructuredApiErrorStatus(error) === 404) return null;
      throw new CurationSetupIssue("pending");
    });
    if (wave) return wave;
  }
  return null;
}

async function source(setup: Setup, progress: Progress, groupId: string) {
  const { profile, config, wallet, assertCurrent, inDesktop } = setup;
  const handle = profile.handle?.trim() ?? "";
  let pending = progress.wave;
  if (!pending) {
    let savedByThisAttempt: Hex | undefined;
    const receipt = await createChainWave(config, wallet, {
      name: getProfileCurationSourceWaveName(handle),
      inDesktop,
      groups: { read: null, post: null, admin: groupId },
      parentWaveId: null,
      chatEnabled: true,
      linksDisabled: false,
      adminDropDeletionEnabled: true,
      metadata: null,
      content: () =>
        Promise.resolve({
          picture: null,
          description: {
            parts: [
              {
                content: `Public posts for @${handle}'s profile Curation.`,
                media: [],
              },
            ],
          },
        }),
      onStage: assertCurrent,
      beforeSubmit(txId, expiresAt) {
        assertCurrent();
        // On browsers without Web Locks, another tab may have resumed
        // while this wallet was open. A nonce redraft may replace only its own receipt.
        const latest = loadCurationProgress(profile);
        if (
          latest?.group.txId !== progress.group.txId ||
          latest.wave?.txId !== savedByThisAttempt
        ) {
          throw new CurationSetupIssue("busy");
        }
        save(profile, { ...progress, wave: { txId, expiresAt } });
        savedByThisAttempt = txId;
      },
    });
    pending = loadCurationProgress(profile)?.wave;
    if (pending?.txId !== receipt.txId) throw new CurationSetupIssue("storage");
  }
  assertCurrent();
  const id = createdWaveId(pending.txId);
  const wave = await findCopiedWave(id, assertCurrent);
  assertCurrent();
  if (!wave)
    return missing(
      profile,
      pending,
      { ...progress, wave: undefined },
      assertCurrent
    );
  if (
    wave.id !== id ||
    wave.author.id !== profile.id ||
    wave.wave.admin_group.group?.id !== groupId ||
    wave.visibility.scope.group !== null
  )
    throw new CurationSetupIssue("changed");
  waveListed(id);
  return wave;
}

async function checkSelection(
  setup: Setup,
  progress: Progress | null,
  curationId?: string
) {
  const { profile, selection, assertCurrent } = setup;
  if (!profile.handle || !profile.id) throw new CurationSetupIssue("changed");
  const current = await getProfileWave({ identity: profile.handle });
  assertCurrent();
  const expectedWave = progress?.wave && createdWaveId(progress.wave.txId);
  if (
    current.profile_wave_id &&
    current.profile_wave_id === expectedWave &&
    (curationId === undefined || current.profile_curation_id === curationId)
  ) {
    return current;
  }
  if (
    current.profile_wave_id !== (selection?.profile_wave_id ?? null) ||
    current.profile_curation_id !== (selection?.profile_curation_id ?? null)
  )
    throw new CurationSetupIssue("changed");
  return current;
}

async function complete(setup: Setup) {
  const { assertCurrent, step, profile } = setup;
  assertCurrent();
  if (!nativeProfileCurationAvailable()) throw new CurationSetupIssue("paused");
  step("permissions");
  const prior = loadCurationProgress(profile);
  await checkSelection(setup, prior);
  if (!prior?.wave)
    checkedWaveName(getProfileCurationSourceWaveName(profile.handle ?? ""));
  const { progress, id } = await permissions(setup, prior);
  step("source");
  const wave = await source(setup, progress, id);
  step("curation");
  const endpoint = `waves/${wave.id}/curations`;
  const existing = await commonApiFetch<ApiWaveCuration[]>({ endpoint });
  assertCurrent();
  const curation =
    existing.find((item) => item.name === progress.name) ??
    (await commonApiPost<ApiWaveCurationRequest, ApiWaveCuration>({
      endpoint,
      body: { name: progress.name, group_id: id },
      errorMode: "structured",
    }));
  assertCurrent();
  if (curation.group_id !== id || curation.wave_id !== wave.id)
    throw new CurationSetupIssue("changed");
  step("profile");
  const current = await checkSelection(
    setup,
    loadCurationProgress(profile),
    curation.id
  );
  if (
    current.profile_wave_id !== wave.id ||
    current.profile_curation_id !== curation.id
  ) {
    await setup.finish(wave, curation);
  }
  const last = loadCurationProgress(profile);
  if (last?.wave && createdWaveId(last.wave.txId) === wave.id)
    save(profile, null);
  return {
    wave,
    curation,
    curations: existing.some((item) => item.id === curation.id)
      ? existing
      : [...existing, curation],
  };
}

export async function createProfileCuration(setup: Setup) {
  // The profile, not the signing wallet, owns both the lock and the receipts.
  if (!("locks" in navigator)) return complete(setup);
  return navigator.locks.request(
    storageKey(setup.profile),
    { ifAvailable: true },
    (lock) => {
      if (!lock) throw new CurationSetupIssue("busy");
      return complete(setup);
    }
  );
}
