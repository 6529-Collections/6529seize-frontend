import type { ReactNode } from "react";

export const CONTROL_BUTTON_CLASS =
  "!tw-h-auto tw-min-h-10 tw-max-w-full !tw-whitespace-normal tw-py-1 tw-text-center [overflow-wrap:anywhere]";

export default function ProfileControlSection({
  id,
  heading,
  note,
  children,
}: {
  readonly id: string;
  readonly heading: string;
  readonly note?: ReactNode;
  readonly children: ReactNode;
}) {
  const title = (
    <h2
      id={`${id}-heading`}
      tabIndex={-1}
      className="tw-m-0 tw-flex tw-min-h-11 tw-items-center tw-text-lg tw-font-semibold tw-leading-7 tw-tracking-tight tw-text-iron-100"
    >
      {heading}
    </h2>
  );
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="tw-flex tw-min-w-0 tw-scroll-mt-24 tw-flex-col tw-gap-3 [overflow-wrap:anywhere]"
    >
      {note === undefined ? (
        title
      ) : (
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3">
          {title}
          {note}
        </div>
      )}
      {children}
    </section>
  );
}
