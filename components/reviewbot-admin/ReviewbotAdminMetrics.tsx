import type { ReactNode } from "react";

export function MetricCard({
  icon,
  label,
  tone,
  value,
}: {
  readonly icon: ReactNode;
  readonly label: ReactNode;
  readonly tone: string;
  readonly value: ReactNode;
}) {
  return (
    <dl className="tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-5">
      <dt className="tw-text-sm tw-font-medium tw-text-iron-400">
        <span aria-hidden="true" className={`tw-mb-4 tw-flex ${tone}`}>
          {icon}
        </span>
        {label}
      </dt>
      <dd className="tw-mb-0 tw-mt-2 tw-break-words tw-text-2xl tw-font-semibold tw-text-white">
        {value}
      </dd>
    </dl>
  );
}

export function MetricPair({
  label,
  value,
}: {
  readonly label: ReactNode;
  readonly value: ReactNode;
}) {
  return (
    <dl className="tw-m-0 tw-min-w-0">
      <dt className="tw-block tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-400">
        {label}
      </dt>
      <dd className="tw-m-0 tw-mt-1 tw-block tw-break-words tw-text-sm tw-font-semibold tw-text-iron-100">
        {value}
      </dd>
    </dl>
  );
}
