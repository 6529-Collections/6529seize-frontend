"use client";

import "@/i18n/namespaces/network-browse";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  DOWNLOADS_TABLE_CELL_CLASS_NAME,
  DOWNLOADS_TABLE_ROW_CLASS_NAME,
  DownloadsLayout,
  DownloadsTable,
} from "./CommunityDownloadsHelpers";
import { formatDownloadDate } from "./communityDownloadsDate";
import { useDownloadTitle } from "./useDownloadTitle";

interface TeamDownload {
  created_at: string;
  url: string;
}

export default function CommunityDownloadsTeam() {
  const locale = useBrowserLocale();
  const title = useDownloadTitle(locale, "networkBrowse.downloads.teamLabel");

  const downloads: TeamDownload[] = [
    {
      created_at: "2023-05-10 11:44:03",
      url: "https://media.6529.io/arweave/lRR1YuRwnThzKVXNIuDCbA-LfyfyZYU6sezNtF9-Dn0",
    },
    {
      created_at: "2023-03-02 10:42:49",
      url: "https://media.6529.io/arweave/iDa7cvYLdS95XNnISou4h3Zzvt0qu6w7BUXJiGrCyVE",
    },
    {
      created_at: "2024-04-11 16:02:56",
      url: "https://media.6529.io/arweave/Q1asRH7r36XAbAghCL_PbI0eZufThkMMnhYiD55KYc4",
    },
  ];

  return (
    <DownloadsLayout title={title}>
      <DownloadsTable
        data={downloads}
        columns={[
          t(locale, "openData.downloads.columns.date"),
          t(locale, "openData.downloads.columns.link"),
        ]}
        renderRow={(download: TeamDownload) => (
          <tr
            className={DOWNLOADS_TABLE_ROW_CLASS_NAME}
            key={download.created_at}
          >
            <td className={DOWNLOADS_TABLE_CELL_CLASS_NAME}>
              {formatDownloadDate(locale, download.created_at)}
            </td>
            <td className={DOWNLOADS_TABLE_CELL_CLASS_NAME}>
              <a href={download.url} target="_blank" rel="noopener noreferrer">
                {download.url}
              </a>
            </td>
          </tr>
        )}
      />
    </DownloadsLayout>
  );
}
