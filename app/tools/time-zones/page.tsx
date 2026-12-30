import clsx from "clsx";
import type { Metadata } from "next";

import {
  CONTENT_PAGE_CONTAINER_CLASS,
  CONTENT_PAGE_MAIN_CLASS,
} from "@/components/about/AboutLayout";
import { getAppMetadata } from "@/components/providers/metadata";
import WorldTimeZonesExplorer from "@/components/tools/time-zones/WorldTimeZonesExplorer";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import styles from "@/styles/Home.module.css";

const TIME_ZONES_PAGE_LOCALE = DEFAULT_LOCALE;

export const metadata: Metadata = getAppMetadata(
  {
    title: t(TIME_ZONES_PAGE_LOCALE, "tools.timeZones.metadata.title"),
    description: t(
      TIME_ZONES_PAGE_LOCALE,
      "tools.timeZones.metadata.description"
    ),
  },
  { canonicalPath: "/tools/time-zones" }
);

export default function WorldTimeZonesPage() {
  return (
    <div className={clsx(styles["main"], CONTENT_PAGE_MAIN_CLASS)}>
      <div
        className={clsx(
          CONTENT_PAGE_CONTAINER_CLASS,
          "tw-mx-auto tw-w-full tw-max-w-[90rem] [overflow-wrap:anywhere] sm:tw-pt-10"
        )}
      >
        <WorldTimeZonesExplorer />
      </div>
    </div>
  );
}
