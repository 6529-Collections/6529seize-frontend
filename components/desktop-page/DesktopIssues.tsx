"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/desktop-download";
import { getDesktopKnownIssuesMarkdown } from "@/lib/desktop-releases/content";
import type { DesktopRelease } from "@/lib/desktop-releases/releases";
import DesktopDocPage from "./DesktopDocPage";

export default function DesktopIssues({
  release,
}: {
  readonly release: DesktopRelease | undefined;
}) {
  const locale = useBrowserLocale();
  return (
    <DesktopDocPage
      section="known-issues"
      eyebrow={t(locale, "desktopPage.knownIssues.eyebrow")}
      title={t(locale, "desktopPage.knownIssues.title")}
      lead={t(locale, "desktopPage.knownIssues.lead")}
      parts={[
        {
          markdown: getDesktopKnownIssuesMarkdown(release, locale),
          sourceMarkdown: getDesktopKnownIssuesMarkdown(release),
        },
      ]}
    />
  );
}
