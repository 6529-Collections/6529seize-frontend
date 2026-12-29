/**
 * Placeholder for the profile header while its server data streams in.
 * Banner height mirrors UserPageHeaderBanner so the page does not jump when the
 * real header replaces it. It carries no text, so it stays out of the
 * accessibility tree until the real header arrives.
 */
export default function UserPageHeaderSkeleton() {
  return (
    <div className="tailwind-scope" aria-hidden="true">
      <div className="tw-h-28 tw-w-full tw-bg-iron-900 sm:tw-h-40 md:tw-h-52 lg:tw-h-[124px]" />
      <div className="tw-relative tw-bg-black tw-px-4 tw-pb-3 tw-pt-2 motion-safe:tw-animate-pulse sm:tw-px-6 md:tw-px-8 lg:tw-hidden">
        <div className="-tw-mt-[63px] tw-size-[89px] tw-rounded-xl tw-bg-iron-800 sm:-tw-mt-[66px] sm:tw-size-28" />
        <div className="tw-mt-[21px] tw-h-[30px] tw-w-48 tw-rounded tw-bg-iron-800 md:tw-h-9" />
        <div className="tw-mt-2 tw-h-[47px] tw-w-72 tw-max-w-full tw-rounded tw-bg-iron-900" />
        <div className="tw-mt-4 tw-h-[68px] tw-rounded tw-bg-iron-900" />
        <div className="-tw-mx-4 tw-mt-[21px] tw-flex tw-h-[166px] tw-gap-2 tw-overflow-hidden tw-px-4 sm:-tw-mx-6 sm:tw-px-6 md:-tw-mx-8 md:tw-px-8">
          <div className="tw-flex tw-shrink-0 tw-basis-[calc(100%-37px)] tw-flex-col tw-rounded-xl tw-bg-iron-950 tw-p-[13px]">
            <div className="tw-h-5 tw-w-24 tw-rounded tw-bg-iron-800" />
            <div className="tw-mt-2 tw-h-3 tw-w-1/2 tw-rounded tw-bg-iron-800" />
            <div className="tw-mt-auto tw-h-3 tw-w-1/3 tw-rounded tw-bg-iron-800" />
            <div className="tw-mb-7 tw-mt-2 tw-h-[5px] tw-rounded-sm tw-bg-iron-800" />
          </div>
          <div className="tw-w-full tw-shrink-0 tw-rounded-xl tw-bg-iron-950" />
        </div>
      </div>
      <div className="tw-relative tw-hidden tw-bg-black tw-px-4 tw-pb-4 tw-pt-3.5 sm:tw-px-6 md:tw-px-8 md:tw-pb-8 lg:tw-block">
        <div className="-tw-mt-14 tw-size-20 tw-rounded-xl tw-bg-iron-800 motion-safe:tw-animate-pulse sm:tw-absolute sm:-tw-top-14 sm:tw-mt-0 sm:tw-size-28" />
        <div className="tw-mt-3 tw-flex tw-flex-col tw-gap-3 sm:tw-mt-0 sm:tw-pt-16">
          <div className="tw-h-7 tw-w-48 tw-rounded tw-bg-iron-800 motion-safe:tw-animate-pulse" />
          <div className="tw-h-4 tw-w-72 tw-max-w-full tw-rounded tw-bg-iron-900 motion-safe:tw-animate-pulse" />
        </div>
      </div>
    </div>
  );
}
