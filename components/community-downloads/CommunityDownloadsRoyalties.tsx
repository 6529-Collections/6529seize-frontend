"use client";

import { apiUrl } from "@/services/api/api-endpoints";
import { useSetTitle } from "@/contexts/TitleContext";
import type { ApiRoyaltiesUploadsPage } from "@/generated/models/ApiRoyaltiesUploadsPage";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { fetchUrl } from "@/services/6529api";
import CommunityDownloadsComponent from "./CommunityDownloadsComponent";

export default function CommunityDownloadsRoyalties() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "pageMetadata.openDataRoyalties.title"));

  return (
    <CommunityDownloadsComponent
      title={t(locale, "openData.downloads.royalties.title")}
      url={apiUrl("/api/royalties/uploads")}
      fetchPage={fetchUrl<ApiRoyaltiesUploadsPage>}
    />
  );
}
