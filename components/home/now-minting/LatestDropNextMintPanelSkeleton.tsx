export default function LatestDropNextMintPanelSkeleton() {
  return (
    <div className="tw-relative tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/5 tw-bg-iron-950 tw-shadow-[0_24px_60px_rgba(0,0,0,0.2)] motion-reduce:[&_*]:tw-animate-none">
      <div className="tw-grid tw-grid-cols-1 tw-items-stretch lg:tw-grid-cols-12 xl:tw-grid-cols-9">
        <div className="tw-flex tw-p-0 lg:tw-col-span-6 xl:tw-col-span-5">
          <div className="tw-relative tw-min-h-[clamp(360px,65vw,640px)] tw-w-full tw-bg-iron-800/50 motion-safe:tw-animate-pulse" />
        </div>
        <div className="tw-flex tw-min-w-0 tw-items-center tw-bg-iron-950 tw-p-5 md:tw-p-6 lg:tw-col-span-6 lg:tw-p-8 xl:tw-col-span-4">
          <div className="tw-flex tw-w-full tw-flex-col tw-gap-8">
            <div className="tw-space-y-2">
              <div className="tw-h-4 tw-w-24 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
              <div className="tw-h-7 tw-w-3/4 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
              <div className="tw-h-4 tw-w-32 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
            </div>
            <div className="tw-h-24 tw-w-full tw-animate-pulse tw-rounded-xl tw-bg-primary-500/[0.06]" />
            <div className="tw-grid tw-grid-cols-2 tw-gap-x-8 tw-gap-y-5">
              {["wave", "mint-date", "submitted", "rating"].map((stat) => (
                <div key={stat} className="tw-space-y-2">
                  <div className="tw-h-4 tw-w-16 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
                  <div className="tw-h-6 tw-w-24 tw-animate-pulse tw-rounded tw-bg-iron-800/50" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
