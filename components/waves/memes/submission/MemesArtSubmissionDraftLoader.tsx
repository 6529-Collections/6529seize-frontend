"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useAuth } from "@/components/auth/Auth";
import { presentationCompetition } from "@/helpers/competition-presentation.helpers";
import MemesArtSubmissionContainer from "./MemesArtSubmissionContainer";
import MemesArtSubmissionLoading from "./MemesArtSubmissionLoading";
import type { RestoredArtworkDraft } from "./hooks/artworkSubmissionDraft";
import {
  readMemesSubmissionDraft,
  type MemesSubmissionDraftScope,
} from "./hooks/useMemesSubmissionDraft";

type ContainerProps = ComponentProps<typeof MemesArtSubmissionContainer>;

function DraftForm({
  draftKey,
  persistent,
  ...props
}: ContainerProps & {
  readonly draftKey: string;
  readonly persistent: boolean;
}) {
  const [scope] = useState<MemesSubmissionDraftScope>(() => ({
    key: draftKey,
    persistent,
  }));
  const [restoredDraft, setRestoredDraft] = useState<
    RestoredArtworkDraft | null | undefined
  >(undefined);

  useEffect(() => {
    let active = true;
    let filePreview: string | null = null;
    void readMemesSubmissionDraft(scope).then(
      (stored) => {
        // A canceled read, including Strict Mode's first effect pass, never allocates a URL.
        if (!active) return;
        const draft = stored?.draft;
        filePreview = draft?.selectedFile
          ? URL.createObjectURL(draft.selectedFile)
          : null;
        setRestoredDraft(stored ? { ...stored, filePreview } : null);
      },
      () => {
        if (active) setRestoredDraft(null);
      }
    );
    return () => {
      active = false;
      if (filePreview) URL.revokeObjectURL(filePreview);
    };
  }, [scope]);

  if (restoredDraft === undefined)
    return <MemesArtSubmissionLoading onClose={props.onClose} />;
  return (
    <MemesArtSubmissionContainer
      {...props}
      draftScope={scope}
      restoredDraft={restoredDraft ?? undefined}
    />
  );
}

/** Keep drafts bound to the artist and the actual competition across all entry points. */
export default function MemesArtSubmissionDraftLoader(props: ContainerProps) {
  const { connectedProfile, activeProfileProxy, fetchingProfile } = useAuth();
  const competition = presentationCompetition(props.wave);
  const key = JSON.stringify([
    "memes-submission-draft-v1",
    props.wave.id,
    competition?.id,
    connectedProfile?.id,
    activeProfileProxy?.id,
  ]);
  if (fetchingProfile && !connectedProfile)
    return <MemesArtSubmissionLoading onClose={props.onClose} />;
  return (
    <DraftForm
      key={key}
      draftKey={key}
      persistent={Boolean(connectedProfile?.id)}
      {...props}
    />
  );
}
