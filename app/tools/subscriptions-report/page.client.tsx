"use client";

import SubscriptionsReportComponent from "@/components/subscriptions-report/SubscriptionsReport";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/tools";
import { t } from "@/i18n/messages";
import styles from "@/styles/Home.module.css";
import clsx from "clsx";

const SUBSCRIPTIONS_REPORT_MAIN_CLASS =
  "tailwind-scope tw-min-h-[100dvh] tw-border-0 tw-border-solid tw-border-iron-700 !tw-bg-[#0D0D0F] tw-text-iron-300 md:tw-border-l";

export default function SubscriptionsReport() {
  const locale = useBrowserLocale();
  const title = t(locale, "tools.contents.pages.subscriptionsReport");
  useSetTitle(`${title} | ${t(locale, "tools.index.metadata.title")}`);

  return (
    <div className={clsx(styles["main"], SUBSCRIPTIONS_REPORT_MAIN_CLASS)}>
      <SubscriptionsReportComponent />
    </div>
  );
}
