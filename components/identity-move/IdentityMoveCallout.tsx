import { InformationCircleIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import type { ReactNode } from "react";

/** The box the identity page notices share. */
export default function IdentityMoveCallout({
  label,
  intro,
  text,
  detail,
  testId,
  link,
  children,
  className = "",
}: {
  readonly label: string;
  /** An optional paragraph before the text. */
  readonly intro?: string | undefined;
  readonly text: string;
  /** An optional second paragraph. */
  readonly detail?: string | undefined;
  readonly testId: string;
  readonly link?: { readonly href: string; readonly label: string } | undefined;
  /** Controls shown after the text, such as a button. */
  readonly children?: ReactNode;
  readonly className?: string;
}) {
  return (
    <section
      aria-label={label}
      data-testid={testId}
      className={`tailwind-scope tw-flex tw-items-start tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/5 tw-px-4 tw-py-3 ${className}`.trim()}
    >
      <InformationCircleIcon
        aria-hidden="true"
        className="tw-mt-0.5 tw-size-5 tw-shrink-0 tw-text-primary-300"
      />
      <div className="tw-flex tw-flex-col tw-gap-2">
        {intro && (
          <p className="tw-m-0 tw-text-sm tw-font-semibold tw-leading-6 tw-text-iron-100">
            {intro}
          </p>
        )}
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200">
          {text}
          {link && (
            <>
              {" "}
              <Link
                href={link.href}
                className="hover:tw-text-primary-200 tw-font-semibold tw-text-primary-300"
              >
                {link.label}
              </Link>
            </>
          )}
        </p>
        {detail && (
          <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
            {detail}
          </p>
        )}
        {children}
      </div>
    </section>
  );
}
