import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/museum-catalogue";
import type {
  CatalogueStatus,
  DecisionOutcome,
} from "@/lib/museum/catalogue/types";

/**
 * A work or an acquisition no accession names: true of anything without a
 * status, since only an accession puts a work in the Collection.
 */
type StatusWord = CatalogueStatus | DecisionOutcome | "notInCollection";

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
  notInCollection: "museum.catalogue.shell.status.notInCollection",
};

/** The status word for a work, an acquisition or a decision outcome. */
export function statusWord(status: StatusWord): string {
  return t(DEFAULT_LOCALE, STATUS_KEYS[status]);
}

/** One status word in a thin outline, never a sentence. */
export function StatusLabel({ status, className = "" }: StatusLabelProps) {
  return (
    <span
      data-status={status}
      className={`tw-inline-flex tw-w-fit tw-shrink-0 tw-items-center tw-whitespace-nowrap tw-rounded-sm tw-border tw-border-solid tw-border-iron-600 tw-px-1.5 tw-py-px tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-[0.08em] tw-text-iron-200 ${className}`}
    >
      {statusWord(status)}
    </span>
  );
}
