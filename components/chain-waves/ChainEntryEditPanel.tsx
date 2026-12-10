"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Hex } from "viem";
import CompetitionEntryForm from "@/components/competitions/CompetitionEntryForm";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import MemesArtSubmissionModal from "@/components/waves/memes/LazyMemesArtSubmissionModal";
import { CompetitionProvider } from "@/contexts/CompetitionContext";
import { competitionPresentationWave } from "@/helpers/competition-presentation.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useCompetitionDrop } from "@/hooks/competitions/useCompetitionDrop";
import { useCompetitionHub } from "@/hooks/competitions/useCompetitionQueries";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useWaveData } from "@/hooks/useWaveData";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  dropShowsEntry,
  readEntryFields,
} from "@/lib/chain-waves/entryContent";
import {
  assertInSubmitGroup,
  readEntryVersions,
} from "@/lib/chain-waves/entryGateway";
import { SUBMISSION_EDIT_RULE_VERSION } from "@/lib/chain-waves/entryEdit";
import type { EntryFields } from "@/lib/chain-waves/entryManifest";
import { EDIT_IN_DESKTOP } from "@/lib/chain-waves/entryWriters";
import {
  wavesGateway,
  type ChainDecision,
  type ChainEntry,
} from "@/lib/chain-waves/gateway";
import { ChainEntryEditOpenedOn } from "./ChainEntryEditOpenedOn";
import ChainEntryEditedNote from "./ChainEntryEditedNote";
import { EDIT_WORDS, editPrompt } from "./chainEntryEditWords";
import { entryEditFormOf } from "./entryEditForm";
import { useChainViewer } from "./useChainViewer";
import { useEntryEditMinutes } from "./useEntryEditMinutes";

export interface ChainEntryEditPanelProps {
  readonly drop: ExtendedDrop;
  /**
   * The chain's rule version, 16 or later, or null while a read after
   * one that said so fails.
   */
  readonly ruleVersion: number | null;
  /** The signed-in identity wrote the drop, as 6529.io says. */
  readonly isAuthor: boolean;
}

const READ_STALE_MS = 15_000;

/**
 * The entry's versions, its decision, and the signed-in identity's
 * principal on the 6529 Network. Under [QueryKey.DROP], so a write that
 * refreshes the drops refreshes them too.
 */
function useEntryOnChain(dropId: string) {
  const viewerWallet = useChainViewer();
  const versions = useQuery({
    queryKey: [QueryKey.DROP, "chain-entry-versions", dropId],
    queryFn: ({ signal }) => readEntryVersions(dropId, signal),
    staleTime: READ_STALE_MS,
    retry: false,
  });
  const decisionId = versions.data?.latest.decisionId ?? null;
  const decision = useQuery({
    queryKey: [QueryKey.DROP, "chain-decision", decisionId],
    queryFn: ({ signal }) =>
      wavesGateway.getDecision(decisionId as Hex, signal),
    enabled: decisionId !== null,
    staleTime: READ_STALE_MS,
    retry: false,
  });
  const viewer = useQuery({
    queryKey: [QueryKey.DROP, "chain-viewer", viewerWallet],
    queryFn: ({ signal }) =>
      chainGateway.getIdentityByWallet(viewerWallet as Hex, signal),
    enabled: viewerWallet !== null,
    staleTime: 60_000,
    retry: false,
  });
  return {
    versions: versions.data ?? null,
    decision: decision.data ?? null,
    viewer: viewer.data?.principalId ?? null,
  };
}

/**
 * An entry on the 6529 Network: once edited, that it was, and to a voter
 * whose votes an edit reset, how many; to its author, while the 15 minutes
 * from its first submission last, the Edit action on its latest version.
 */
export default function ChainEntryEditPanel({
  drop,
  ruleVersion,
  isAuthor,
}: ChainEntryEditPanelProps) {
  const { versions, decision, viewer } = useEntryOnChain(drop.id);
  if (versions === null) {
    return null;
  }
  return (
    <>
      {versions.edited.length > 0 && (
        <ChainEntryEditedNote
          decisionId={versions.latest.decisionId}
          edited={versions.edited}
          viewer={viewer}
        />
      )}
      {isAuthor && (
        <ChainEntryEditAction
          drop={drop}
          entry={versions.latest}
          edited={versions.edited.length > 0}
          decision={decision}
          viewer={viewer}
          ruleVersion={ruleVersion}
        />
      )}
    </>
  );
}

/**
 * Whether the drop shows the entry's latest version, which an edit's form
 * is filled in from: "yes", "behind" while 6529.io still shows an older
 * one, "reading" while the latest version's content is read, and "unread"
 * when it couldn't be. An edit shows on the entry's first drop once the
 * backend writes the edit into the first drop, some time after its block
 * is final. An entry never edited is the drop's own first version.
 */
type DropShowsLatest = "yes" | "behind" | "reading" | "unread";

/**
 * Whether the author is in the decision's submit group, which an edit
 * needs as a new entry does (SUBMISSION_EDIT check 9): "no" only when the
 * 6529 Network says so. When it can't say, the writer reads it again
 * before anything is signed, and the chain decides.
 */
type InSubmitGroup = "yes" | "no" | "reading";

/** What holds Edit back, if anything. */
type EditHold = Exclude<DropShowsLatest, "yes"> | "notInGroup" | "none";

/** Why Edit waits, in its place. */
const HELD_WORDS: Partial<Record<EditHold, string>> = {
  behind: EDIT_WORDS.behind,
  unread: EDIT_WORDS.unread,
  notInGroup: EDIT_WORDS.notInGroup,
};

function editHoldOf(
  showsLatest: DropShowsLatest,
  inGroup: InSubmitGroup
): EditHold {
  if (inGroup === "no") {
    return "notInGroup";
  }
  if (showsLatest !== "yes") {
    return showsLatest;
  }
  return inGroup === "reading" ? "reading" : "none";
}

function useInSubmitGroup(
  decision: ChainDecision | null,
  viewer: Hex | null,
  enabled: boolean
): InSubmitGroup {
  const on = enabled && decision !== null && viewer !== null;
  const member = useQuery({
    queryKey: [
      QueryKey.DROP,
      "chain-submit-group",
      decision?.decisionId ?? null,
      viewer,
    ],
    queryFn: async ({ signal }) => {
      try {
        await assertInSubmitGroup(
          decision as ChainDecision,
          viewer as Hex,
          signal
        );
        return true;
      } catch (error) {
        // Only the 6529 Network's answer that the author isn't in the
        // group says no. An answer about another group or identity says
        // nothing, and the writer reads the group again before signing.
        return !(
          error instanceof ChainOperationError && error.reason === "rejected"
        );
      }
    },
    enabled: on,
    staleTime: READ_STALE_MS,
    retry: false,
  });
  // Without a decision or a viewer the gate offers no Edit anyway.
  if (!on || member.isError) {
    return "yes";
  }
  if (member.data === undefined) {
    return "reading";
  }
  return member.data ? "yes" : "no";
}

interface LatestContent {
  readonly showsLatest: DropShowsLatest;
  readonly fields: EntryFields | null;
}

/**
 * The latest version's content, read for an edited entry and whenever the
 * form keeps attached files (the competition entry form): 6529.io lists
 * none for an entry on the 6529 Network, so they come from the content.
 * Edit waits for it, so no edit can leave a file out.
 */
function useLatestContent(
  drop: ExtendedDrop,
  entry: ChainEntry,
  edited: boolean,
  keepsFiles: boolean,
  enabled: boolean
): LatestContent {
  const needed = edited || keepsFiles;
  const content = useQuery({
    queryKey: [QueryKey.DROP, "chain-entry-content", entry.entryId],
    queryFn: ({ signal }) => readEntryFields(entry, signal),
    enabled: needed && enabled,
    // A version's content never changes.
    staleTime: Infinity,
    retry: false,
  });
  const fields = content.data ?? null;
  if (!needed) {
    return { showsLatest: "yes", fields };
  }
  if (content.isError) {
    return { showsLatest: "unread", fields };
  }
  if (fields === null) {
    return { showsLatest: "reading", fields };
  }
  if (!edited) {
    return { showsLatest: "yes", fields };
  }
  return {
    showsLatest: dropShowsEntry(drop, fields) ? "yes" : "behind",
    fields,
  };
}

/**
 * The author's Edit action while the window lasts, with the minutes left:
 * it opens the steps the entry was made with, filled in with the entry as
 * it stands. The new content takes a new entry's steps, then the wallet
 * signs the edit. The new version shows on this same drop once the backend
 * writes the edit into the first drop; until then the drop shows the entry
 * as it was, and Edit waits: a form filled in from it would undo the last
 * edit.
 */
function ChainEntryEditAction({
  drop,
  entry,
  edited,
  decision,
  viewer,
  ruleVersion,
}: {
  readonly drop: ExtendedDrop;
  readonly entry: ChainEntry;
  /** An edit replaced the drop's first version. */
  readonly edited: boolean;
  readonly decision: ChainDecision | null;
  readonly viewer: Hex | null;
  readonly ruleVersion: number | null;
}) {
  const locale = useBrowserLocale();
  const inDesktop = useIsDesktopBrowserWallet();
  const competition =
    useCompetitionDrop(drop).competition_context?.data.competition ?? null;
  const form = competition ? entryEditFormOf(competition) : null;
  const [open, setOpen] = useState(false);
  // The version the form is filled from: an edit signs nothing once a
  // later one replaced it.
  const [openedOn, setOpenedOn] = useState<Hex>(entry.entryId);
  // That version's content, which the competition form keeps files from.
  const [openedFields, setOpenedFields] = useState<EntryFields | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  // While the rule version can't be read Edit waits, but a form already
  // open keeps its window: it opened on a version that takes edits, and
  // the chain's version never goes back.
  const minutesLeft = useEntryEditMinutes({
    ruleVersion: ruleVersion ?? (open ? SUBMISSION_EDIT_RULE_VERSION : null),
    viewer,
    entry,
    decision,
  });
  const { showsLatest, fields } = useLatestContent(
    drop,
    entry,
    edited,
    form === "competition",
    form !== null && minutesLeft > 0
  );
  const inGroup = useInSubmitGroup(
    decision,
    viewer,
    form !== null && minutesLeft > 0
  );
  const hold = editHoldOf(showsLatest, inGroup);
  const { data: wave } = useWaveData({
    waveId: form !== null && (minutesLeft > 0 || open) ? drop.wave.id : null,
  });
  const hub = useCompetitionHub(drop.wave.id, open && form === "competition");
  // An open form stays when the window closes: it says so itself.
  if (
    competition === null ||
    form === null ||
    !wave ||
    (minutesLeft === 0 && !open)
  ) {
    return null;
  }
  const close = () => setOpen(false);
  const held = HELD_WORDS[hold] ?? null;
  // The form waits for the competition: Cancel shows while it is read and
  // once its read failed. A read that fails after one that worked keeps
  // its data, and the form stays.
  const hubMissing = open && form === "competition" && !hub.data;
  // Failed, and not being read again.
  const hubUnread = hub.isError && !hub.isFetching;
  return (
    <div className="tw-mt-6 tw-flex tw-flex-col tw-gap-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6">
      {minutesLeft > 0 && hold === "none" && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {editPrompt(locale, minutesLeft)}
        </p>
      )}
      {!open && held !== null && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">{held}</p>
      )}
      {!open && hold === "none" && (
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="tw-w-fit"
          onClick={() => {
            // 6529 Desktop's wallet doesn't sign an edit: say so at once,
            // before anything is filled in.
            if (inDesktop) {
              setRefusal(EDIT_IN_DESKTOP);
              return;
            }
            setRefusal(null);
            setOpenedOn(entry.entryId);
            setOpenedFields(fields);
            setOpen(true);
          }}
        >
          {EDIT_WORDS.action}
        </Button>
      )}
      {refusal !== null && (
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-red">
          {refusal}
        </p>
      )}
      {open && form === "memes" && (
        <ChainEntryEditOpenedOn.Provider
          value={{ dropId: drop.id, entryId: openedOn }}
        >
          <MemesArtSubmissionModal
            isOpen
            wave={competitionPresentationWave(wave, competition)}
            sourceDrop={drop}
            editing
            onClose={close}
          />
        </ChainEntryEditOpenedOn.Provider>
      )}
      {open && form === "competition" && hub.data && openedFields !== null && (
        <CompetitionProvider value={{ wave, hub: hub.data, competition }}>
          <CompetitionEntryForm
            onClose={close}
            edit={{
              drop,
              openedOn,
              latest: openedFields,
              minutesLeft,
              onEdited: close,
            }}
          />
        </CompetitionProvider>
      )}
      {hubMissing && (
        <>
          {hubUnread ? (
            <p role="alert" className="tw-m-0 tw-text-sm tw-text-red">
              {EDIT_WORDS.competitionUnread}
            </p>
          ) : (
            <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
              {EDIT_WORDS.competitionReading}
            </p>
          )}
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="tw-w-fit"
            onClick={close}
          >
            {EDIT_WORDS.cancel}
          </Button>
        </>
      )}
    </div>
  );
}
