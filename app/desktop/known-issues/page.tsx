import type { Metadata } from "next";
import { connection } from "next/server";

import DesktopIssues from "@/components/desktop-page/DesktopIssues";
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
  return <DesktopIssues release={getNewestDesktopRelease(releases)} />;
}

export const metadata: Metadata = getDesktopPageMetadata(
  "desktopPage.meta.knownIssues.title",
  "desktopPage.meta.knownIssues.description"
);
