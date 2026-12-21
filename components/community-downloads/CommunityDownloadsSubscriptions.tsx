"use client";
import "@/i18n/namespaces/emma";

import Pagination from "@/components/pagination/Pagination";
import { MEMES_CONTRACT } from "@/constants/constants";
import { commonApiFetch } from "@/services/api/common-api";
import { useEffect, useState } from "react";

import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  DOWNLOADS_TABLE_CELL_CLASS_NAME,
  DOWNLOADS_TABLE_ROW_CLASS_NAME,
  DownloadsLayout,
  DownloadsTable,
} from "./CommunityDownloadsHelpers";
import { formatDownloadDate } from "./communityDownloadsDate";

const PAGE_SIZE = 25;

interface SubscriptionDownload {
  date: string;
  contract: string;
  token_id: number;
  upload_url: string;
}

export default function CommunityDownloadsSubscriptions() {
  const locale = useBrowserLocale();
  useSetTitle("Meme Subscriptions | Open Data");

  const [downloads, setDownloads] = useState<SubscriptionDownload[]>();
  const [totalResults, setTotalResults] = useState(0);
  const [page, setPage] = useState(1);

  function fetchResults(mypage: number) {
    commonApiFetch<{ count: number; data: SubscriptionDownload[] }>({
      endpoint: `subscriptions/uploads?contract=${MEMES_CONTRACT}&page_size=${PAGE_SIZE}&page=${mypage}`,
    }).then((response) => {
      setTotalResults(response.count);
      setDownloads(response.data || []);
    });
  }

  useEffect(() => {
    fetchResults(page);
  }, [page]);

  return (
    <DownloadsLayout title={t(locale, "emma.labelMemeSubscriptions")}>
      <DownloadsTable
        data={downloads}
        columns={[
          t(locale, "openData.downloads.columns.date"),
          t(locale, "openData.downloads.columns.tokenId"),
          t(locale, "openData.downloads.columns.link"),
        ]}
        renderRow={(download: SubscriptionDownload) => (
          <tr className={DOWNLOADS_TABLE_ROW_CLASS_NAME} key={download.date}>
            <td className={DOWNLOADS_TABLE_CELL_CLASS_NAME}>
              {formatDownloadDate(locale, download.date)}
            </td>
            <td className={DOWNLOADS_TABLE_CELL_CLASS_NAME}>
              #{download.token_id}
            </td>
            <td className={DOWNLOADS_TABLE_CELL_CLASS_NAME}>
              <a
                href={download.upload_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {download.upload_url}
              </a>
            </td>
          </tr>
        )}
      />

      {totalResults > PAGE_SIZE && (
        <div className="tw-pb-3 tw-pt-2 tw-text-center">
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalResults={totalResults}
            setPage={(newPage) => {
              setPage(newPage);
              window.scrollTo(0, 0);
            }}
            variant="compact"
          />
        </div>
      )}
    </DownloadsLayout>
  );
}
