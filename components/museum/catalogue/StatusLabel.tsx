"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/museum-catalogue";
import type {
  CatalogueStatus,
  DecisionOutcome,
} from "@/lib/museum/catalogue/types";

type StatusWord = CatalogueStatus | DecisionOutcome;

interface StatusLabelProps {
  readonly status: StatusWord;
  readonly className?: string | undefined;
}

const STATUS_KEYS: Readonly<Record<StatusWord, MessageKey>> = {
  inCollection: "museum.catalogue.shell.status.inCollection",
  coming: "museum.catalogue.shell.status.coming",
  proposed: "museum.catalogue.shell.status.proposed",
  adopted: "museum.catalogue.shell.status.adopted",
  notAdopted: "museum.catalogue.shell.status.notAdopted",
  open: "museum.catalogue.shell.status.open",
};

/** The status word for a work, an acquisition or a decision outcome. */
export function statusWord(status: StatusWord): string {
  return t(DEFAULT_LOCALE, STATUS_KEYS[status]);
}

export function StatusText({
  status,
}: Readonly<Pick<StatusLabelProps, "status">>) {
  const locale = useBrowserLocale();
  return t(locale, STATUS_KEYS[status]);
}

/** One status word in a thin outline, never a sentence. */
export function StatusLabel({ status, className = "" }: StatusLabelProps) {
  return (
    <span
      data-status={status}
      className={`tw-inline-flex tw-w-fit tw-min-w-0 tw-max-w-full tw-items-center tw-whitespace-normal tw-rounded-sm tw-border tw-border-solid tw-border-iron-600 tw-px-1.5 tw-py-px tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-[0.08em] tw-text-iron-200 ${className}`}
    >
      <StatusText status={status} />
    </span>
  );
}
