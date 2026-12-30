"use client";

import { CompetitionState } from "@/components/competitions/CompetitionState";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/memes-submission";
import { t } from "@/i18n/messages";
import { MemesArtSubmissionShell } from "./MemesArtSubmissionShell";

export default function MemesArtSubmissionLoading({
  onClose,
  title,
  error = false,
  retry,
}: {
  readonly onClose: () => void;
  readonly title?: string | undefined;
  readonly error?: boolean | undefined;
  readonly retry?: (() => void) | undefined;
}) {
  const locale = useBrowserLocale();
  return (
    <MemesArtSubmissionShell
      title={title ?? t(locale, "memes.submission.shell.submitTitle")}
      onClose={onClose}
    >
      <CompetitionState error={error} {...(retry ? { retry } : {})} />
    </MemesArtSubmissionShell>
  );
}
