import type { Metadata } from "next";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import ApprovalsContent from "./ApprovalsContent";
import { APPROVALS_REPO_URL } from "./approvalsRepo";

const LOCALE = DEFAULT_LOCALE;
const PAGE_PATH = "/network/approvals";

export const generateMetadata = (): Metadata =>
  getAppMetadata(
    {
      title: t(LOCALE, "approvals.pageTitle"),
      description: t(LOCALE, "pageMetadata.approvals.description"),
    },
    { canonicalPath: PAGE_PATH }
  );

export default function ApprovalsPage() {
  return <ApprovalsContent pagePath={PAGE_PATH} repoUrl={APPROVALS_REPO_URL} />;
}
