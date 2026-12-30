import type { ReactNode } from "react";

import { ABOUT_PAGE_SURFACE_CLASS_NAME } from "@/components/about/AboutLayout";
import { VALIDATOR_HARDWARE_HREF } from "@/lib/validator-page/content/pageText";
import ValidatorNavigation from "./ValidatorNavigation";

export type ValidatorSection =
  | "download"
  | "guide"
  | "hardware"
  | "known-issues"
  | "releases";

export default function ValidatorPageFrame({
  current,
  lang,
  children,
}: {
  /** The section to mark in the menu; none on the password page. */
  readonly current?: ValidatorSection | undefined;
  readonly lang?: string | undefined;
  readonly children: ReactNode;
}) {
  return (
    <div
      lang={lang ?? (current ? "en-US" : undefined)}
      className={`tailwind-scope ${ABOUT_PAGE_SURFACE_CLASS_NAME} tw-text-iron-300`}
    >
      <div className="tw-mx-auto tw-w-full tw-max-w-4xl tw-px-4 tw-pb-20 tw-pt-6 sm:tw-px-6 sm:tw-pt-10 lg:tw-px-8">
        {current && (
          <ValidatorNavigation
            current={current}
            hardwareHref={VALIDATOR_HARDWARE_HREF}
          />
        )}
        {children}
      </div>
    </div>
  );
}

export function ValidatorPageHeader({
  eyebrow,
  title,
  children,
}: {
  readonly eyebrow: ReactNode;
  readonly title: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <header className="tw-mb-10">
      <p className="tw-mb-2 tw-text-xs tw-font-semibold tw-uppercase tw-leading-4 tw-tracking-wide tw-text-primary-300">
        {eyebrow}
      </p>
      <h1 className="tw-m-0 tw-text-balance tw-break-words tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-[-0.03em] tw-text-iron-50 md:tw-text-4xl">
        {title}
      </h1>
      {children}
    </header>
  );
}
