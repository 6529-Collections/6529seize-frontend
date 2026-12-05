import type { ReactNode } from "react";

import { StreamTestnetLine } from "@/components/stream/StreamTestnetLine";
import { StreamClients } from "@/components/stream-sepolia/StreamClients";
import { TxResultBar } from "@/components/stream-sepolia/TxResultBar";
import {
  THE_MEMES_CONTAINER_CLASS_NAME,
  THE_MEMES_PAGE_CLASS_NAME,
} from "@/components/the-memes/theMemesLayout";
import { publicEnv } from "@/config/env";

/**
 * The 6529 Stream collection pages, in the site's collection shell. They run
 * where the build's wallet stack includes Sepolia (staging and local testing);
 * elsewhere /stream keeps its placeholder and the work pages are not found.
 */
export default function StreamLayout({ children }: { readonly children: ReactNode }) {
  if (publicEnv.DROP_FORGE_TESTNET !== true) return children;
  return (
    <main className={THE_MEMES_PAGE_CLASS_NAME}>
      {/* Registers the browser's clients for wallet transactions and their receipts. */}
      <StreamClients />
      <div className={THE_MEMES_CONTAINER_CLASS_NAME}>
        <StreamTestnetLine />
        <TxResultBar />
        {children}
      </div>
    </main>
  );
}
