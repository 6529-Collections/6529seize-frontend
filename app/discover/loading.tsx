import PrimaryRouteLoadingStatus from "@/components/navigation/PrimaryRouteLoadingStatus";
import { DiscoverSkeleton } from "@/components/waves/discovery/DiscoverSkeleton";

export default function Loading() {
  return (
    <>
      <PrimaryRouteLoadingStatus messageKey="navigation.primary.loading.discovery" />
      <div
        className="tailwind-scope tw-min-h-screen tw-bg-black tw-pb-28"
        data-testid="primary-route-loading-shell"
      >
        <DiscoverSkeleton />
      </div>
    </>
  );
}
