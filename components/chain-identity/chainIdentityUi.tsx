import type { ReactNode } from "react";

export const CHAIN_INPUT_CLASS =
  "tw-min-h-11 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-black/20 tw-px-3 tw-py-2 tw-text-base tw-text-white placeholder:tw-text-iron-500 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 disabled:tw-cursor-not-allowed disabled:tw-text-iron-500";

export const CHAIN_LABEL_CLASS =
  "tw-mb-1.5 tw-block tw-text-sm tw-font-medium tw-text-iron-300";

export const CHAIN_HINT_CLASS = "tw-mb-0 tw-mt-1.5 tw-text-xs tw-text-iron-400";

export const WALLET_TOOL_BUTTON_CLASS =
  "!tw-h-auto tw-min-h-10 tw-max-w-full tw-justify-self-start !tw-whitespace-normal tw-py-1 @lg/tools:tw-min-h-9";

export const shortHex = (value: string): string =>
  value.length > 14 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;

/**
 * One titled part of the identity page. A link to it lands with room
 * above for the site's top bar.
 */
export function ChainSection({
  id,
  heading,
  note,
  walletTools = false,
  body,
  children,
}: {
  readonly id: string;
  readonly heading: string;
  /** A short line right under the heading, such as the wallet that signs. */
  readonly note?: ReactNode;
  readonly walletTools?: boolean;
  readonly body?: string | undefined;
  readonly children?: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className={
        walletTools
          ? "tw-scroll-mt-24 tw-pt-5 tw-@container/tools"
          : "tw-scroll-mt-24 tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.07] tw-bg-iron-950/60 tw-p-4 sm:tw-p-5"
      }
    >
      <h2
        id={`${id}-heading`}
        tabIndex={-1}
        className={
          walletTools
            ? "tw-m-0 tw-text-lg tw-font-semibold tw-leading-7 tw-tracking-tight tw-text-iron-100"
            : "tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-100"
        }
      >
        {heading}
      </h2>
      {note !== undefined && note !== null && (
        <div className="tw-mt-1">{note}</div>
      )}
      {body !== undefined && body !== "" && (
        <p
          className={
            walletTools
              ? "tw-mb-0 tw-mt-1 tw-max-w-[72ch] tw-text-pretty tw-text-xxs tw-text-iron-400"
              : "tw-mb-0 tw-mt-1.5 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300"
          }
        >
          {body}
        </p>
      )}
      {walletTools
        ? children
        : children !== null &&
          children !== undefined && <div className="tw-mt-4">{children}</div>}
    </section>
  );
}
