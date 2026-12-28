"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useAuth } from "@/components/auth/Auth";
import HeaderUserConnect from "@/components/header/user/HeaderUserConnect";
import { COMPETITION_BUTTON } from "@/components/competitions/CompetitionState";
import { presentationCompetition } from "@/helpers/competition-presentation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/memes-submission";
import { t } from "@/i18n/messages";
import MemesArtSubmissionContainer from "./MemesArtSubmissionContainer";
import MemesArtSubmissionLoading from "./MemesArtSubmissionLoading";
import { MemesArtSubmissionShell } from "./MemesArtSubmissionShell";
import type { RestoredArtworkDraft } from "./hooks/artworkSubmissionDraft";
import {
  readMemesSubmissionDraft,
  type MemesSubmissionDraftScope,
} from "./hooks/useMemesSubmissionDraft";

type ContainerProps = ComponentProps<typeof MemesArtSubmissionContainer>;

function DraftForm({
  draftKey,
  ...props
}: ContainerProps & {
  readonly draftKey: string;
}) {
  const locale = useBrowserLocale();
  const [scope] = useState<MemesSubmissionDraftScope>(() => ({
    key: draftKey,
    persistent: true,
  }));
  const [restoredDraft, setRestoredDraft] = useState<
    RestoredArtworkDraft | null | undefined
  >(undefined);
  const [readFailed, setReadFailed] = useState(false);

  useEffect(() => {
    if (readFailed) return;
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
        if (active) setReadFailed(true);
      }
    );
    return () => {
      active = false;
      if (filePreview) URL.revokeObjectURL(filePreview);
    };
  }, [scope, readFailed]);

  if (readFailed)
    return (
      <MemesArtSubmissionShell
        title={t(locale, "memes.submission.shell.submitTitle")}
        onClose={props.onClose}
      >
        <div role="alert" className="tw-space-y-3 tw-p-6">
          <p className="tw-m-0 tw-text-pretty tw-text-sm tw-text-iron-300">
            {t(locale, "memes.submission.draft.readFailed")}
          </p>
          <button
            type="button"
            className={COMPETITION_BUTTON}
            onClick={() => setReadFailed(false)}
          >
            {t(locale, "competitions.retry")}
          </button>
        </div>
      </MemesArtSubmissionShell>
    );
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
  const locale = useBrowserLocale();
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
  if (!connectedProfile?.id)
    return (
      <MemesArtSubmissionShell
        title={t(locale, "memes.submission.shell.submitTitle")}
        onClose={props.onClose}
      >
        <div className="tw-space-y-3 tw-p-6">
          <p className="tw-m-0 tw-text-pretty tw-text-sm tw-text-iron-300">
            {t(locale, "competitions.signIn")}
          </p>
          <HeaderUserConnect label={t(locale, "competitions.connectWallet")} />
        </div>
      </MemesArtSubmissionShell>
    );
  return <DraftForm key={key} draftKey={key} {...props} />;
}
