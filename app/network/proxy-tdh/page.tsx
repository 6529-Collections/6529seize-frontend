import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import ProxyTdhNetworkPage from "./page.client";

export default function ProxyTdh() {
  return <ProxyTdhNetworkPage />;
}

export const generateMetadata = () => {
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "proxyTdh.network.pageTitle"),
      description: t(DEFAULT_LOCALE, "proxyTdh.network.metadataDescription"),
    },
    { canonicalPath: "/network/proxy-tdh" }
  );
};
