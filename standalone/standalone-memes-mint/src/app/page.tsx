import { getAppMetadata } from "@/components/providers/metadata";
import { publicEnv } from "@/config/env";
import { t } from "@/i18n/messages";
import StandaloneTheMemesMintPageClient from "./StandaloneTheMemesMintPageClient";

export const dynamic = "force-static";
export const metadata = getAppMetadata({
  title: t("en-US", "standaloneMint.meta.title"),
  ogImage: `${publicEnv.BASE_ENDPOINT}/6529io.png`,
  description: t("en-US", "standaloneMint.meta.description", {
    site: "6529.io",
  }),
});

export default function StandaloneTheMemesMintPage() {
  return <StandaloneTheMemesMintPageClient />;
}
