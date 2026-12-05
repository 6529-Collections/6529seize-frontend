"use client";

import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import type { ApiCreateCompetitionEntryRequest } from "@/generated/models/ApiCreateCompetitionEntryRequest";
import { useCompetitionSignatureFor } from "./useCompetitionSignature";
import { useCompetitionViewer } from "./useCompetitionQueries";
import { refreshEditedDrop, refreshUnreadableEdit } from "./refreshEditedDrop";
import { CompetitionEntryReadBackError } from "./competitionEntryReadBackError";
import {
  createCompetitionEntry,
  invalidateCompetition,
  type CompetitionIdentity,
} from "@/services/api/competitions-api";
import { updateCompetitionEntryContent } from "@/services/api/competition-entry-edit-api";
import { fetchDropV2ById } from "@/services/api/wave-drops-v2-api";
import {
  isRejectedCompetitionCommand,
  newCompetitionRequestKey,
} from "@/helpers/competition.helpers";
import {
  isUserRejectedSigningError,
  WalletSigningError,
} from "@/helpers/wallet-error.helpers";

/** The entry an edit replaces: its id and its drop. */
export interface CompetitionEntryEditTarget {
  readonly entryId: string;
  readonly dropId: string;
}

/** Told when the wallet is asked to sign and when it has signed. */
interface CompetitionEntrySigningHooks {
  readonly onSigning?: (() => void) | undefined;
  readonly onSigned?: (() => void) | undefined;
}

/**
 * Signs the ENTRY_CREATE command, bound to the edited entry and its drop
 * when there is a target. A declined request stays recognizable as such; any
 * other wallet failure means nothing was sent.
 */
async function signEntryCommand(
  sign: ReturnType<typeof useCompetitionSignatureFor>,
  drop: ApiCreateCompetitionEntryRequest["drop"],
  target: CompetitionEntryEditTarget | undefined,
  signing: CompetitionEntrySigningHooks | undefined
) {
  signing?.onSigning?.();
  try {
    const signature = await sign(
      "ENTRY_CREATE",
      { drop, drop_id: target?.dropId ?? null },
      target?.entryId ?? null,
      target?.dropId ?? null
    );
    signing?.onSigned?.();
    return signature;
  } catch (error) {
    if (isUserRejectedSigningError(error)) throw error;
    throw new WalletSigningError(error);
  }
}

/** The saved drop, read back in full; `onUnreadable` runs before a failure rethrows. */
async function readSavedDrop(
  dropId: string,
  onUnreadable: () => Promise<void>,
  isEdit: boolean
) {
  try {
    return await fetchDropV2ById(dropId, undefined, {
      includeFullMetadata: true,
    });
  } catch (readError) {
    await onUnreadable().catch(() => undefined);
    // An accepted edit is tagged; a new entry keeps its read error as is.
    throw isEdit ? new CompetitionEntryReadBackError(readError) : readError;
  }
}

/** Creates the entry, or with a target sends the edit, which is always signed. */
function sendCompetitionEntry(
  identity: CompetitionIdentity,
  request: ApiCreateCompetitionEntryRequest,
  target: CompetitionEntryEditTarget | undefined
) {
  if (!target) return createCompetitionEntry(identity, request);
  const { signature } = request;
  if (!signature) throw new Error("An edit must be signed");
  return updateCompetitionEntryContent(identity, target.entryId, {
    ...request,
    signature,
  });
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
    target?: CompetitionEntryEditTarget,
    signing?: CompetitionEntrySigningHooks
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
        request.signature = await signEntryCommand(sign, drop, target, signing);
      pending.current = { fingerprint, request };
    }
    const identity = {
      waveId: competition.wave_id,
      competitionId: competition.id,
    };
    let accepted = false;
    try {
      const entry = await sendCompetitionEntry(
        identity,
        pending.current.request,
        target
      );
      accepted = true;
      // An accepted edit that can't be read back still refreshes what it
      // changed; the retry replays the same command.
      const saved = await readSavedDrop(
        entry.drop_id,
        async () => {
          if (!target) return;
          await Promise.all([
            invalidateCompetition(client, identity),
            refreshUnreadableEdit(client, identity.waveId, target),
          ]);
        },
        Boolean(target)
      );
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
