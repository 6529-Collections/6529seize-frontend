import { getAppMetadata } from "@/components/providers/metadata";
import { DiscoverFallback } from "@/components/waves/discovery/DiscoverSkeleton";
import { DiscoverWaveExplorer } from "@/components/waves/discovery/DiscoverWaveExplorer";
import type { Metadata } from "next";
import { Suspense } from "react";

export default function DiscoverPage() {
  return (
    <div className="tailwind-scope tw-min-h-screen tw-overflow-x-hidden tw-border-y-0 tw-border-l-0 tw-border-r tw-border-solid tw-border-iron-800 tw-bg-black">
      <Suspense fallback={<DiscoverFallback />}>
        <DiscoverWaveExplorer />
      </Suspense>
    </div>
  );
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: "Discovery",
      description: "Explore active discussions and community votes.",
    },
    { canonicalPath: "/discover" }
  );
}
