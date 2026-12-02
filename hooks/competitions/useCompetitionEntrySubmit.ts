"use client";

import { useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import type { ApiCreateCompetitionEntryRequest } from "@/generated/models/ApiCreateCompetitionEntryRequest";
import { useCompetitionSignatureFor } from "./useCompetitionSignature";
import { useCompetitionViewer } from "./useCompetitionQueries";
import {
  createCompetitionEntry,
  invalidateCompetition,
  invalidateCompetitionAuthors,
  updateCompetitionEntryContent,
} from "@/services/api/competitions-api";
import { fetchDropV2ById } from "@/services/api/wave-drops-v2-api";
import {
  isRejectedCompetitionCommand,
  newCompetitionRequestKey,
} from "@/helpers/competition.helpers";

/**
 * After an edit: the cached metadata (traits, additional info) becomes the
 * saved drop's, so the next Edit or Resubmit starts from the edited version.
 * It is written, never removed: the open edit form observes it, and an
 * empty cache would swap the form for its loading state and drop the success
 * screen. The drop's other views refetch.
 */
export async function refreshEditedDrop(
  client: QueryClient,
  waveId: string,
  target: CompetitionEntryEditTarget,
  saved: Pick<ApiDrop, "metadata">
) {
  client.setQueryData(
    [QueryKey.DROP, { drop_id: target.dropId, view: "metadata" }],
    saved.metadata
  );
  await Promise.all([
    client.invalidateQueries({
      queryKey: [QueryKey.DROP, { drop_id: target.dropId }],
    }),
    invalidateCompetitionAuthors(client, waveId),
  ]);
}

/** The entry an edit replaces: its id and its drop. */
export interface CompetitionEntryEditTarget {
  readonly entryId: string;
  readonly dropId: string;
}

/**
 * Reuse a signed command after an uncertain response, including a failed
 * hydration. With a target, the content replaces that entry's content (the
 * author's edit inside its edit window), always signed with the same
 * ENTRY_CREATE envelope bound to the entry and its drop.
 */
export function useCompetitionEntrySubmit(competition: ApiCompetition | null) {
  const client = useQueryClient();
  const viewer = useCompetitionViewer();
  const sign = useCompetitionSignatureFor(competition);
  const pending = useRef<{
    fingerprint: string;
    request: ApiCreateCompetitionEntryRequest;
  } | null>(null);
  return async (
    content: ApiCreateDropRequest,
    target?: CompetitionEntryEditTarget
  ) => {
    if (content.wave_id !== competition?.wave_id)
      throw new Error("Competition entry scope is required");
    // Native commands sign the content separately from the legacy drop envelope.
    const {
      signature_message: _message,
      signer_address: _signer,
      is_safe_signature: _safeSignature,
      ...unsigned
    } = content;
    const drop = { ...unsigned, signature: null };
    const fingerprint = JSON.stringify({
      drop,
      competitionId: competition.id,
      version: competition.config_version,
      viewer,
      target: target ?? null,
    });
    if (pending.current?.fingerprint !== fingerprint) {
      const request: ApiCreateCompetitionEntryRequest = {
        idempotency_key: newCompetitionRequestKey(),
        config_version: competition.config_version,
        drop,
      };
      // Every edit is signed (D250): it resets other people's votes, so it
      // must be a verifiable event even where new entries need no signature.
      if (target || competition.participation.signature_required)
        request.signature = await sign(
          "ENTRY_CREATE",
          { drop, drop_id: target?.dropId ?? null },
          target?.entryId ?? null,
          target?.dropId ?? null
        );
      pending.current = { fingerprint, request };
    }
    const identity = {
      waveId: competition.wave_id,
      competitionId: competition.id,
    };
    let accepted = false;
    try {
      const entry = target
        ? await updateCompetitionEntryContent(
            identity,
            target.entryId,
            pending.current.request
          )
        : await createCompetitionEntry(identity, pending.current.request);
      accepted = true;
      const saved = await fetchDropV2ById(entry.drop_id, undefined, {
        includeFullMetadata: true,
      });
      pending.current = null;
      await invalidateCompetition(client, identity);
      // An edit changes a drop that lists and single-drop views already hold.
      if (target)
        await refreshEditedDrop(client, identity.waveId, target, saved);
      return saved;
    } catch (error) {
      if (!accepted && isRejectedCompetitionCommand(error))
        pending.current = null;
      throw error;
    }
  };
}
