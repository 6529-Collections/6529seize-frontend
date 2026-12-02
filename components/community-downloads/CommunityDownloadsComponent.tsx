"use client";

import { useState, useCallback } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { fetchUrl } from "@/services/6529api";
import Pagination from "@/components/pagination/Pagination";
import type { ApiUploadsPage } from "@/generated/models/ApiUploadsPage";
import type { ApiUploadItem } from "@/generated/models/ApiUploadItem";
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

interface Props {
  readonly title: string;
  readonly url: string;
  readonly fetchPage?: (url: string) => Promise<DownloadsPage>;
}

type DownloadsPage = Pick<ApiUploadsPage, "count"> & {
  data: (Pick<ApiUploadItem, "url"> & { date: Date | string })[];
};

export default function CommunityDownloadsComponent({
  title,
  url,
  fetchPage = fetchUrl<ApiUploadsPage>,
}: Readonly<Props>) {
  const locale = useBrowserLocale();
  const [page, setPage] = useState(1);

  const { data, isError, isLoading } = useQuery({
    queryKey: ["community-downloads", url, page],
    queryFn: async () => {
      try {
        return await fetchPage(`${url}?page_size=${PAGE_SIZE}&page=${page}`);
      } catch (error) {
        console.error(
          `Failed to fetch community downloads for page ${page}`,
          error
        );
        throw error;
      }
    },
    placeholderData: keepPreviousData,
  });

  const downloads = data?.data;
  const totalResults = data?.count || 0;

  const handlePageChange = useCallback((newPage: number) => {
    setPage(newPage);
    window.scrollTo(0, 0);
  }, []);

  return (
    <DownloadsLayout title={title}>
      {isLoading && !data && (
        <output className="tw-block tw-pb-3 tw-text-center">
          {t(locale, "openData.downloads.loading")}
        </output>
      )}

      {isError && (
        <div className="tw-text-red-500 tw-pb-3 tw-text-center" role="alert">
          {t(locale, "openData.downloads.loadError")}
        </div>
      )}

      <DownloadsTable
        data={downloads}
        columns={[
          t(locale, "openData.downloads.columns.date"),
          t(locale, "openData.downloads.columns.link"),
        ]}
        renderRow={(download) => (
          <tr
            className={DOWNLOADS_TABLE_ROW_CLASS_NAME}
            key={download.date.toString()}
          >
            <td className={DOWNLOADS_TABLE_CELL_CLASS_NAME}>
              {formatDownloadDate(locale, download.date.toString())}
            </td>
            <td className={DOWNLOADS_TABLE_CELL_CLASS_NAME}>
              <a href={download.url} target="_blank" rel="noopener noreferrer">
                {download.url}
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
            setPage={handlePageChange}
            variant="compact"
          />
        </div>
      )}
    </DownloadsLayout>
  );
}
