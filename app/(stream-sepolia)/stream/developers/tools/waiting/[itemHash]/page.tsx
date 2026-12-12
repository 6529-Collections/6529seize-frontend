import type { Metadata } from "next";

import { WaitingWorkPage } from "@/components/stream-sepolia/WaitingWorkPage";

import { streamSepoliaMetadata } from "../../metadata";

/** A work approved by its artist whose sale nobody has started yet, named by its item's hash. */
export default async function StreamSepoliaWaitingWorkPage({ params }: { readonly params: Promise<{ itemHash: string }> }) {
  const { itemHash } = await params;
  return <WaitingWorkPage itemHash={itemHash} />;
}

export function generateMetadata(): Metadata {
  return streamSepoliaMetadata("streamSepolia.meta.waiting");
}
