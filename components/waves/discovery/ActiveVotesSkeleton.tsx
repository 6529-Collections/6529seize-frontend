const list = "tw-flex tw-flex-col tw-gap-2.5 tw-pt-1.5";
const row =
  "tw-min-w-0 tw-rounded-xl tw-bg-iron-950 tw-p-2.5 tw-shadow-[0_0_0_1px_rgba(255,255,255,0.08)] max-[350px]:tw-px-2";
const entry = "tw-flex tw-items-center tw-gap-2.5 max-[375px]:tw-gap-2";
const thumbnail =
  "tw-relative tw-size-[62px] tw-shrink-0 tw-overflow-hidden tw-rounded-lg tw-bg-iron-900 max-[375px]:tw-size-[54px] max-[350px]:tw-size-[50px]";
const arrow =
  "tw-grid tw-size-[26px] tw-shrink-0 tw-place-items-center tw-rounded-full tw-bg-iron-900 max-[375px]:tw-size-[23px]";

export const mobileVoteClasses = { list, row, entry, thumbnail, arrow };

export const VOTE_GRID_CLASSES =
  "tw-grid tw-grid-cols-2 tw-gap-4 max-sm:tw-grid-cols-1 @[68rem]/vote-grid:tw-grid-cols-3";

const VOTE_PLACEHOLDERS = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
] as const;

export function ActiveVotesSkeleton() {
  return (
    <div
      aria-hidden="true"
      className={`${VOTE_GRID_CLASSES} motion-safe:tw-animate-pulse max-sm:tw-gap-2.5 max-sm:tw-pt-1.5`}
    >
      {VOTE_PLACEHOLDERS.map((key) => (
        <div
          key={key}
          className={`${row} tw-relative tw-overflow-hidden sm:tw-p-3 sm:tw-ps-[108px] sm:tw-@container/vote`}
        >
          <div className={entry}>
            <span
              className={`${thumbnail} sm:tw-absolute sm:tw-inset-y-0 sm:tw-start-0 sm:tw-h-auto sm:tw-w-24 sm:tw-rounded-none`}
            />
            <span className="tw-flex tw-h-[82px] tw-flex-1 tw-flex-col tw-justify-center tw-gap-2.5 @[11rem]/vote:tw-h-[66px] max-sm:tw-h-[63px] max-[350px]:tw-h-[62px]">
              <span className="tw-h-4 tw-w-2/3 tw-rounded tw-bg-iron-800" />
              <span className="tw-h-3 tw-w-4/5 tw-rounded tw-bg-iron-900" />
              <span className="tw-h-3 tw-rounded tw-bg-iron-900" />
            </span>
            <span className={`${arrow} sm:tw-hidden`} />
          </div>
          <div className="tw-mt-2.5 tw-flex tw-flex-wrap tw-items-center tw-gap-x-[9px] tw-gap-y-1.5 max-sm:tw-h-5 max-sm:tw-justify-between">
            <span className="tw-h-3 tw-w-1/4 tw-rounded tw-bg-iron-900 sm:tw-h-4 sm:tw-w-16" />
            <span className="tw-h-3 tw-w-1/5 tw-rounded tw-bg-iron-900 sm:tw-h-4 sm:tw-w-14" />
            <span className="tw-h-3 tw-w-1/3 tw-rounded tw-bg-iron-900 sm:tw-h-4 sm:tw-w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}
