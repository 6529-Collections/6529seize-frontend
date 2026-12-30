import {
  DISCOVER_CARD_HEIGHT,
  DISCOVER_GRID_CLASSES,
} from "@/components/home/explore-waves/discoverGridClasses";
import { LocalizedNetworkBrowseLoadingWavesStatus } from "@/components/localized-static/sitewide-ui/network-browse";

const ROWS = ["first", "second", "third", "fourth", "fifth"] as const;

export function DiscoverResultsSkeleton() {
  return (
    <div aria-hidden="true" className="tw-@container/discover-grid">
      <div className="tw-mb-4 tw-hidden tw-h-20 tw-flex-col tw-items-start tw-justify-between @[42rem]/discover-grid:tw-h-[46px] @[42rem]/discover-grid:tw-flex-row @[42rem]/discover-grid:tw-items-center sm:tw-flex">
        <div className="tw-h-7 tw-w-48 tw-rounded-lg tw-bg-iron-900" />
        <div className="tw-h-8 tw-w-1/2 tw-rounded-lg tw-bg-iron-950" />
      </div>
      <div className={DISCOVER_GRID_CLASSES}>
        <div
          className={`${DISCOVER_CARD_HEIGHT} tw-flex tw-flex-col tw-justify-end tw-rounded-xl tw-bg-iron-950 tw-pt-[clamp(8rem,40vw,14rem)] tw-ring-1 tw-ring-white/10 sm:tw-pt-0`}
        >
          <div className="tw-px-4 tw-pb-4 tw-pt-14 max-[350px]:tw-px-3">
            <div className="tw-flex tw-h-[1.25em] tw-items-center tw-text-[clamp(1.1875rem,5.75vw,1.5rem)]">
              <div className="tw-h-5 tw-w-3/4 tw-rounded tw-bg-iron-800" />
            </div>
            <div className="tw-mt-1.5 tw-flex tw-h-9 tw-flex-col tw-justify-center tw-gap-1.5">
              <div className="tw-h-3 tw-rounded tw-bg-iron-900" />
              <div className="tw-h-3 tw-w-4/5 tw-rounded tw-bg-iron-900" />
            </div>
            <div className="tw-mt-3.5 tw-flex tw-items-center tw-justify-between">
              <div className="tw-h-11 tw-w-36 tw-rounded-lg tw-bg-iron-800 sm:tw-hidden" />
              <div className="tw-h-3 tw-w-1/3 tw-rounded tw-bg-iron-900" />
            </div>
          </div>
        </div>
        <div className="tw-mt-3 tw-flex tw-h-11 tw-items-center tw-justify-between sm:tw-hidden">
          <div className="tw-h-5 tw-w-2/5 tw-rounded tw-bg-iron-900" />
          <div className="tw-h-5 tw-w-20 tw-rounded tw-bg-iron-950" />
        </div>
        {ROWS.map((id) => (
          <div
            key={id}
            className={`${DISCOVER_CARD_HEIGHT} tw-flex tw-flex-col tw-items-start tw-gap-3 tw-py-3 @[11rem]/discover-grid:tw-flex-row @[11rem]/discover-grid:tw-items-center max-sm:tw-border-0 max-sm:tw-border-b max-sm:tw-border-solid max-sm:tw-border-white/10 sm:tw-rounded-xl sm:tw-bg-iron-950 sm:tw-p-4`}
          >
            <div className="tw-aspect-square tw-w-[clamp(3.5rem,17vw,4.25rem)] tw-max-w-full tw-shrink-0 tw-rounded-lg tw-bg-iron-900 sm:tw-hidden" />
            <div className="tw-flex tw-w-full tw-flex-col tw-gap-2 @[11rem]/discover-grid:tw-flex-1 sm:tw-self-end">
              <div className="tw-h-4 tw-w-2/3 tw-rounded tw-bg-iron-900" />
              <div className="tw-h-3 tw-rounded tw-bg-iron-900" />
              <div className="tw-h-3 tw-w-1/2 tw-rounded tw-bg-iron-900" />
            </div>
            <div className="tw-hidden tw-size-7 tw-rounded-full tw-bg-iron-950 max-sm:@[11rem]/discover-grid:tw-block" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DiscoverSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="tw-flex tw-h-[3.25rem] tw-items-center tw-gap-5 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-pt-2 md:tw-px-6 lg:tw-px-8">
        <div className="tw-h-4 tw-w-36 tw-rounded tw-bg-iron-900" />
        <div className="tw-h-4 tw-w-20 tw-rounded tw-bg-iron-900" />
        <div className="tw-ml-auto tw-h-8 tw-w-20 tw-rounded-full tw-bg-iron-900 sm:tw-hidden" />
      </div>
      <div className="tw-px-4 tw-pt-4 md:tw-px-6 lg:tw-px-8">
        <DiscoverResultsSkeleton />
      </div>
    </div>
  );
}

export function DiscoverFallback() {
  return (
    <div role="status" aria-labelledby="discover-waves-loading">
      <DiscoverSkeleton />
      <span id="discover-waves-loading" className="tw-sr-only">
        <LocalizedNetworkBrowseLoadingWavesStatus />
      </span>
    </div>
  );
}
