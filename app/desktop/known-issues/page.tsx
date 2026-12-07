import type { Metadata } from "next";
import { connection } from "next/server";

import DesktopDocPage from "@/components/desktop-page/DesktopDocPage";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/desktop-download";
import { getDesktopKnownIssuesMarkdown } from "@/lib/desktop-releases/content";
import { getDesktopPageMetadata } from "@/lib/desktop-releases/pageMetadata";
import {
  getDesktopReleases,
  getNewestDesktopRelease,
} from "@/lib/desktop-releases/releases";

// Read at request time, like the guide: the entries about systems follow
// the newest release in the signed list.
export default async function DesktopKnownIssuesRoute() {
  await connection();
  const { releases } = await getDesktopReleases();
  return (
    <DesktopDocPage
      section="known-issues"
      eyebrow={t(DEFAULT_LOCALE, "desktopPage.knownIssues.eyebrow")}
      title={t(DEFAULT_LOCALE, "desktopPage.knownIssues.title")}
      lead={t(DEFAULT_LOCALE, "desktopPage.knownIssues.lead")}
      parts={[
        {
          markdown: getDesktopKnownIssuesMarkdown(
            getNewestDesktopRelease(releases)
          ),
        },
      ]}
    />
  );
}

export const metadata: Metadata = getDesktopPageMetadata(
  "desktopPage.meta.knownIssues.title",
  "desktopPage.meta.knownIssues.description"
);
