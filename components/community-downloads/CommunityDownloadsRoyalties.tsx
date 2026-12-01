"use client";

import { apiUrl } from "@/services/api/api-endpoints";
import { useSetTitle } from "@/contexts/TitleContext";
import type { ApiRoyaltiesUploadsPage } from "@/generated/models/ApiRoyaltiesUploadsPage";
import { fetchUrl } from "@/services/6529api";
import CommunityDownloadsComponent from "./CommunityDownloadsComponent";

export default function CommunityDownloadsRoyalties() {
  useSetTitle("Royalties | Open Data");

  return (
    <CommunityDownloadsComponent
      title="Royalties"
      url={apiUrl("/api/royalties/uploads")}
      fetchPage={fetchUrl<ApiRoyaltiesUploadsPage>}
    />
  );
}
