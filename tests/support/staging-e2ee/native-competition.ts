import { createHash, randomUUID } from "node:crypto";

import { expect } from "@playwright/test";

import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiCompetitionEntry } from "@/generated/models/ApiCompetitionEntry";

import {
  STAGING_API_ORIGIN,
  stagingApiError,
  stagingApiRequest,
  type StagingApiResponse,
  type StagingE2eeSession,
} from "./session";

/**
 * A native decision in a throwaway wave, and its entries, for the staging
 * journeys. Every write goes through the signed-in browser session with
 * the request the app sends; entry commands carry the wallet signature the
 * app asks for, made by the user's scripted wallet in the test process.
 */

type DecisionRef = Pick<ApiCompetition, "id" | "wave_id" | "config_version">;

/** An entry's content, as the composer sends it. */
export interface EntryContent {
  readonly wave_id: string;
  readonly drop_type: "PARTICIPATORY";
  readonly title: null;
  readonly parts: {
    readonly content: string;
    readonly quoted_drop: null;
    readonly media: [];
  }[];
  readonly referenced_nfts: [];
  readonly mentioned_users: {
    readonly mentioned_profile_id: string;
    readonly handle_in_content: string;
  }[];
  readonly mentioned_waves: [];
  readonly metadata: [];
  readonly signature: null;
}

/** A RANK decision anyone may enter and vote in, with no dates or outcomes. */
function openRankDecision(title: string) {
  return {
    title,
    description: `Throwaway QA decision (${title}).`,
    participation: {
      scope: { group_id: null },
      no_of_applications_allowed_per_participant: null,
      required_metadata: [],
      required_media: [],
      // The app signs a new entry only when the decision asks for it.
      signature_required: true,
      terms: null,
    },
    voting: {
      scope: { group_id: null },
      credit_type: "TDH",
      credit_scope: "WAVE",
      credit_category: null,
      creditor_id: null,
      signature_required: false,
      forbid_negative_votes: false,
    },
    rules: {
      type: "RANK",
      winning_threshold: null,
      winning_threshold_min_duration_ms: null,
      max_winners: null,
      max_votes_per_identity_to_drop: null,
      time_lock_ms: null,
      decisions_strategy: null,
    },
    outcomes: [],
    presentation: [],
  };
}

/** The parsed body of an accepted request; fails the step otherwise. */
function accepted<T extends { readonly id: string }>(
  result: StagingApiResponse,
  message: string
): T {
  const id = (result.json as { id?: unknown } | null)?.id;
  const error = stagingApiError(result.json);
  expect(
    result.ok && typeof id === "string",
    `${message} (HTTP ${result.status}${error ? `: ${error.slice(0, 300)}` : ""})`
  ).toBe(true);
  return result.json as T;
}

function decisionPath(decision: Pick<ApiCompetition, "id" | "wave_id">) {
  return `v3/waves/${encodeURIComponent(decision.wave_id)}/competitions/${encodeURIComponent(decision.id)}`;
}

/**
 * Creates an open RANK decision in `waveId` as its wave's creator, who
 * administers it, and publishes it. Returns the published decision.
 */
export async function createOpenDecision(
  session: StagingE2eeSession,
  waveId: string,
  title: string
): Promise<ApiCompetition> {
  const draft = accepted<ApiCompetition>(
    await stagingApiRequest(
      session,
      "POST",
      `v3/waves/${encodeURIComponent(waveId)}/competitions`,
      { idempotency_key: randomUUID(), config: openRankDecision(title) }
    ),
    `${session.label}: staging refused to create a decision in the wave`
  );
  return accepted<ApiCompetition>(
    await stagingApiRequest(
      session,
      "POST",
      `${decisionPath(draft)}/actions/publish`,
      { idempotency_key: randomUUID(), config_version: draft.config_version }
    ),
    `${session.label}: staging refused to publish the decision`
  );
}

/** The decision as the API serves it now. */
export async function readDecision(
  session: StagingE2eeSession,
  decision: Pick<ApiCompetition, "id" | "wave_id">
): Promise<ApiCompetition> {
  return accepted<ApiCompetition>(
    await stagingApiRequest(session, "GET", decisionPath(decision)),
    `${session.label}: staging did not serve the decision`
  );
}

/** As the server and the app build it: sorted keys, undefined fields left out. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    const encoded = JSON.stringify(value);
    if (encoded === undefined) throw new Error("Invalid signature payload");
    return encoded;
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort((a, b) => (a < b ? -1 : Number(a > b)))
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(",")}}`;
}

/**
 * The ENTRY_CREATE signature the app asks the wallet for (the message
 * `buildCompetitionSignatureMessage` builds), signed by the user's own
 * scripted wallet. A new entry has no target; an edit is bound to its
 * entry and the entry's drop.
 */
async function signEntryCommand(
  session: StagingE2eeSession,
  decision: DecisionRef,
  drop: EntryContent,
  target: { readonly entryId: string; readonly dropId: string } | null
) {
  const profileId = session.user.profileId;
  if (!profileId) {
    throw new Error(`${session.label}: the profile id is unknown`);
  }
  // A few seconds back, so a test clock slightly ahead of the server's
  // never makes the signature look issued in the future.
  const issuedAt = Date.now() - 5_000;
  const message = canonicalJson({
    domain: "6529-competition-v1",
    audience: new URL(STAGING_API_ORIGIN).host.toLowerCase(),
    chain_id: 1,
    action: "ENTRY_CREATE",
    actor_profile_id: profileId,
    actor_wallet: session.wallet.address.toLowerCase(),
    wave_id: decision.wave_id,
    competition_id: decision.id,
    competition_entry_id: target?.entryId ?? null,
    drop_id: target?.dropId ?? null,
    config_version: decision.config_version,
    payload_hash: createHash("sha256")
      .update(canonicalJson({ drop, drop_id: target?.dropId ?? null }))
      .digest("hex"),
    nonce: randomUUID(),
    issued_at: issuedAt,
    expires_at: issuedAt + 300_000,
  });
  return {
    message,
    signature: await session.user.key.signMessage(
      new TextEncoder().encode(message)
    ),
  };
}

/** One text part and the people it mentions. */
export function entryContent(
  waveId: string,
  text: string,
  mentioned: readonly { readonly handle: string; readonly id: string }[]
): EntryContent {
  return {
    wave_id: waveId,
    drop_type: "PARTICIPATORY",
    title: null,
    parts: [{ content: text, quoted_drop: null, media: [] }],
    referenced_nfts: [],
    mentioned_users: mentioned.map((person) => ({
      mentioned_profile_id: person.id,
      handle_in_content: person.handle,
    })),
    mentioned_waves: [],
    metadata: [],
    signature: null,
  };
}

/** Submits a signed entry to the decision. */
export async function submitEntry(
  session: StagingE2eeSession,
  decision: DecisionRef,
  drop: EntryContent
): Promise<ApiCompetitionEntry> {
  return accepted<ApiCompetitionEntry>(
    await stagingApiRequest(
      session,
      "POST",
      `${decisionPath(decision)}/entries`,
      {
        idempotency_key: randomUUID(),
        config_version: decision.config_version,
        drop,
        signature: await signEntryCommand(session, decision, drop, null),
      }
    ),
    `${session.label}: staging refused the entry`
  );
}

/** The author's signed edit of an entry's content inside its edit window. */
export async function editEntry(
  session: StagingE2eeSession,
  decision: DecisionRef,
  entry: Pick<ApiCompetitionEntry, "id" | "drop_id">,
  drop: EntryContent
): Promise<ApiCompetitionEntry> {
  return accepted<ApiCompetitionEntry>(
    await stagingApiRequest(
      session,
      "PUT",
      `${decisionPath(decision)}/entries/${encodeURIComponent(entry.id)}/content`,
      {
        idempotency_key: randomUUID(),
        config_version: decision.config_version,
        drop,
        signature: await signEntryCommand(session, decision, drop, {
          entryId: entry.id,
          dropId: entry.drop_id,
        }),
      }
    ),
    `${session.label}: staging refused the edit of the entry`
  );
}
