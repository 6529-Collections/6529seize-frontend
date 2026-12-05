import { getAppMetadata } from "@/components/providers/metadata";
import { publicEnv } from "@/config/env";
import StandaloneTheMemesMintPageClient from "./StandaloneTheMemesMintPageClient";

export const dynamic = "force-static";
export const metadata = getAppMetadata({
  title: "Backup Mint | The Memes by 6529",
  ogImage: `${publicEnv.BASE_ENDPOINT}/6529io.png`,
  description:
    "Backup mint page for The Memes by 6529, for use when 6529.io is unavailable.",
});

export default function StandaloneTheMemesMintPage() {
  return <StandaloneTheMemesMintPageClient />;
}
