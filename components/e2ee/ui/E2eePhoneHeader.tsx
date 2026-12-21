"use client";

import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { runPhoneChevronBackTransition } from "@/helpers/waves/wave-navigation-transition";

export const E2EE_PHONE_HEADER_ACTION_CLASS =
  "tw-flex tw-size-10 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-300 tw-no-underline desktop-hover:hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";

export function E2eePhoneHeader({
  backHref,
  backLabel,
  onBack,
  children,
  actions,
}: {
  readonly backHref: string;
  readonly backLabel: string;
  readonly onBack?: (() => void) | undefined;
  readonly children: ReactNode;
  readonly actions?: ReactNode;
}) {
  const router = useRouter();
  return (
    <header
      data-encrypted-phone-header
      data-pull-to-refresh-trigger
      className="tailwind-scope tw-shrink-0 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-bg-black tw-pt-[env(safe-area-inset-top,0px)]"
    >
      <div className="tw-flex tw-min-h-14 tw-items-center tw-gap-1 tw-px-2 tw-py-1">
        <Link
          href={backHref}
          aria-label={backLabel}
          className={E2EE_PHONE_HEADER_ACTION_CLASS}
          onNavigate={(event) => {
            event.preventDefault();
            runPhoneChevronBackTransition(
              backHref,
              onBack ?? (() => router.replace(backHref, { scroll: false }))
            );
          }}
        >
          <ArrowLeftIcon aria-hidden="true" className="tw-size-5" />
        </Link>
        <div className="tw-min-w-0 tw-flex-1">{children}</div>
        {actions}
      </div>
    </header>
  );
}

export function E2eePhoneHeaderTitle({
  title,
  subtitle,
}: {
  readonly title: string;
  readonly subtitle?: ReactNode;
}) {
  return (
    <>
      <h1 className="tw-m-0 tw-truncate tw-text-base tw-font-semibold tw-leading-tight tw-text-iron-50">
        {title}
      </h1>
      {subtitle}
    </>
  );
}
