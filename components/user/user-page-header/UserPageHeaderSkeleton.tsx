import { PROFILE_COMPACT_AVATAR_OFFSET } from "./user-page-header-surface";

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
      <div className="tw-relative tw-flow-root tw-bg-black tw-px-4 tw-pb-3 motion-safe:tw-animate-pulse sm:tw-px-6 md:tw-px-8 lg:tw-hidden">
        <div
          className={`tw-size-[89px] tw-rounded-xl tw-bg-iron-800 sm:tw-size-28 ${PROFILE_COMPACT_AVATAR_OFFSET}`}
        />
        <div className="tw-mt-[21px] tw-h-[30px] tw-w-48 tw-rounded tw-bg-iron-800 sm:tw-mt-6 md:tw-h-9" />
        <div className="tw-mt-2 tw-h-[47px] tw-w-72 tw-max-w-full tw-rounded tw-bg-iron-900" />
        <div className="tw-mt-4 tw-h-[106px] tw-rounded tw-bg-iron-900 sm:tw-h-[42px] md:tw-mt-[34px] md:tw-h-12" />
        <div className="tw-mt-[21px] tw-flex tw-h-[149px] tw-flex-col tw-rounded-xl tw-bg-iron-950 tw-p-[13px] md:tw-mt-[34px] md:tw-h-[376px] md:tw-px-6 md:tw-pt-[21px]">
          <div className="tw-flex tw-items-center tw-justify-between">
            <div className="tw-h-5 tw-w-1/4 tw-rounded tw-bg-iron-800" />
            <div className="tw-h-3 tw-w-1/3 tw-rounded tw-bg-iron-800" />
          </div>
          <div className="tw-order-last tw-mt-auto tw-h-3 tw-w-1/2 tw-rounded tw-bg-iron-800 md:tw-order-none md:tw-mt-2" />
          <div className="tw-mt-3.5 tw-h-3 tw-w-1/3 tw-rounded tw-bg-iron-800 md:tw-mt-auto" />
          <div className="tw-mb-7 tw-mt-2 tw-h-[5px] tw-rounded-sm tw-bg-iron-800" />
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
