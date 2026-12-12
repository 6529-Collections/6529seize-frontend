import type { Metadata } from "next";

import AiPinnedPage from "@/components/ai-page/pinned/AiPinnedPage";
import { getAiPageMetadata } from "@/lib/ai-page/pageMetadata";

export default function AiPinnedModelsRoute() {
  return <AiPinnedPage />;
}

export const metadata: Metadata = getAiPageMetadata(
  "ai.meta.pinned.title",
  "ai.meta.pinned.description"
);
