"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/art-browse";

import { apiUrl } from "@/services/api/api-endpoints";
import type { ApiRememesUploadsPage } from "@/generated/models/ApiRememesUploadsPage";
import { fetchUrl } from "@/services/6529api";
import CommunityDownloadsComponent from "./CommunityDownloadsComponent";
import { useDownloadTitle } from "./useDownloadTitle";

export default function CommunityDownloadsRememes() {
  const locale = useBrowserLocale();
  const title = useDownloadTitle(locale, "artBrowse.labelRememes");

  return (
    <CommunityDownloadsComponent
      title={title}
      url={apiUrl("/api/rememes_uploads")}
      fetchPage={fetchUrl<ApiRememesUploadsPage>}
    />
  );
}
