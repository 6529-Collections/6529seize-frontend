import type { ReactNode } from "react";

export default function WalletTag({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span className="tw-inline-flex tw-min-w-0 tw-items-baseline">
      <span
        aria-hidden="true"
        className="tw-w-[15px] tw-shrink-0 tw-text-center"
      >
        ·
      </span>
      <span className="tw-min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </span>
  );
}
