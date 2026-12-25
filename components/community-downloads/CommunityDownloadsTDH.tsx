"use client";

import { apiUrl } from "@/services/api/api-endpoints";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/network-browse";
import CommunityDownloadsComponent from "./CommunityDownloadsComponent";
import { useDownloadTitle } from "./useDownloadTitle";
import { VIEW } from "./views";

interface Props {
  view: VIEW;
}

export default function CommunityDownloadsTDH(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const title = useDownloadTitle(
    locale,
    props.view === VIEW.CONSOLIDATION
      ? "networkBrowse.headingConsolidatedNetworkMetrics"
      : "networkBrowse.headingNetworkMetrics"
  );

  const url = apiUrl(
    `/api/${props.view === VIEW.WALLET ? "uploads" : "consolidated_uploads"}`
  );
  return <CommunityDownloadsComponent title={title} url={url} />;
}
