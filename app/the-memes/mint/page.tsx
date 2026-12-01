import {
  getAppMetadata,
  getCollectionSocialCardImagePath,
  getLargeSocialCardMetadata,
} from "@/components/providers/metadata";
import TheMemesMint from "@/components/the-memes/TheMemesMint";
import { getAppCommonHeaders } from "@/helpers/server.app.helpers";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { commonApiFetch } from "@/services/api/common-api";
import {
  hasLatestMemeId,
  type MemesLatestResponse,
} from "@/services/api/memes-latest";
import styles from "@/styles/Home.module.css";
import type { Metadata } from "next";
import { cache } from "react";

const getLatestMeme = cache(async () => {
  const headers = await getAppCommonHeaders();
  const nft = await commonApiFetch<MemesLatestResponse>({
    endpoint: "memes_latest",
    headers,
  });
  if (!hasLatestMemeId(nft)) {
    throw new Error("Latest Meme card is unavailable");
  }
  return nft;
});

export const getMintTitle = (
  nft: Pick<MemesLatestResponse, "id" | "name"> | null
): string => {
  const name = nft?.name?.trim();
  return typeof nft?.id === "number" && name
    ? `Mint #${nft.id} | ${name} | The Memes`
    : "Mint | The Memes";
};

export default async function TheMemesMintPage() {
  const nft = await getLatestMeme();
  return (
    <main className={styles["main"]}>
      <TheMemesMint nft={nft} />
    </main>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const nft = await getLatestMeme().catch(() => null);
  const title = getMintTitle(nft);
  return getAppMetadata(
    getLargeSocialCardMetadata({
      title,
      ogImage: getCollectionSocialCardImagePath("the-memes", {
        variant: "mint",
      }),
      ogImageAlt: "The Memes mint social card",
      description: t(DEFAULT_LOCALE, "theMemes.mint.metadata.description"),
    }),
    { canonicalPath: "/the-memes/mint" }
  );
}
