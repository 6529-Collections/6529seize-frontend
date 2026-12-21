"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/art-browse";

import { apiUrl } from "@/services/api/api-endpoints";
import { useSetTitle } from "@/contexts/TitleContext";
import type { ApiRememesUploadsPage } from "@/generated/models/ApiRememesUploadsPage";
import { fetchUrl } from "@/services/6529api";
import CommunityDownloadsComponent from "./CommunityDownloadsComponent";

export default function CommunityDownloadsRememes() {
  const locale = useBrowserLocale();

  useSetTitle("Rememes | Open Data");
  return (
    <CommunityDownloadsComponent
      title={t(locale, "artBrowse.labelRememes")}
      url={apiUrl("/api/rememes_uploads")}
      fetchPage={fetchUrl<ApiRememesUploadsPage>}
    />
  );
}
