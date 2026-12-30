import {
  QueryClient,
  dehydrate,
  HydrationBoundary,
} from "@tanstack/react-query";
import { getNotificationsTitle } from "@/components/brain/notifications/utils/notificationsTitle";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { getAppMetadata } from "@/components/providers/metadata";
import NotificationsPageClient from "./page.client";
import { getAppCommonHeaders } from "@/helpers/server.app.helpers";
import { prefetchNotificationsPageData } from "@/helpers/notifications.server";
import type { Metadata } from "next";

// Renders per request: the shell's wave providers read the query in their
// server render here (contexts/ShellSearchParamsContext.tsx), above this page.
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const queryClient = new QueryClient();
  const headers = await getAppCommonHeaders();

  try {
    await prefetchNotificationsPageData({
      queryClient,
      headers,
    });
  } catch (error) {
    console.warn("Notifications prefetch failed", { error });
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <NotificationsPageClient />
    </HydrationBoundary>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  return getAppMetadata(
    {
      title: getNotificationsTitle(DEFAULT_LOCALE),
      description: t(DEFAULT_LOCALE, "interface.brainSettingsLabel"),
    },
    { robots: { index: false, follow: true } }
  );
}
