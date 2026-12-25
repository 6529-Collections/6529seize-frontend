"use client";

import "@/i18n/namespaces/entry-edit";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import AgreementStepAgreement from "../steps/AgreementStepAgreement";

/**
 * An edit keeps the terms the artist agreed to when submitting, so it asks for
 * no new agreement. This says so and keeps the terms one disclosure away.
 */
export function EntryEditAgreementNote({ terms }: { readonly terms: string }) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-rounded-xl tw-bg-iron-900 tw-px-4 tw-pb-1.5 tw-pt-4 tw-text-sm tw-leading-6 tw-text-iron-100 tw-ring-1 tw-ring-iron-700">
      <p className="tw-m-0">{t(locale, "memes.entryEdit.agreedTerms")}</p>
      <details className="tw-mt-1">
        <summary className="tw-min-h-11 tw-cursor-pointer tw-rounded-sm tw-py-2.5 tw-font-medium tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-iron-50">
          {t(locale, "memes.entryEdit.viewTerms")}
        </summary>
        <div className="tw-mt-1 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-3">
          <AgreementStepAgreement text={terms} scrollable={false} />
        </div>
      </details>
    </div>
  );
}
