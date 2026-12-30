"use client";

import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/browser-wallet-network";
import "@/i18n/namespaces/e2ee-pq";
import { t } from "@/i18n/messages";
import { shortWalletPayloadHash } from "@/lib/desktop/walletRequestContext";
import type { WalletRequestDescription } from "@/lib/desktop/walletRequestDescribe";
import BrowserWalletRequestContent from "./BrowserWalletRequestContent";

type Locale = ReturnType<typeof useBrowserLocale>;

export default function BrowserWalletDetails({
  description,
  locale,
}: {
  readonly description: Exclude<
    WalletRequestDescription,
    { readonly kind: "transaction" | "safeTx" | "network" }
  >;
  readonly locale: Locale;
}) {
  if (description.kind === "message") {
    const { payloadHash } = description;
    return (
      <>
        <p className="tw-m-0 tw-text-lg tw-font-semibold">
          {t(locale, `browserConnector.wallet.format.${description.format}`)}
        </p>
        {payloadHash === null ? (
          // A message with nothing behind it (the fee drip): its text is all.
          <pre className="tw-m-0 tw-whitespace-pre-wrap tw-break-words tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-font-mono tw-text-sm tw-text-iron-100">
            {description.text}
          </pre>
        ) : (
          <BrowserWalletRequestContent
            text={description.text}
            fingerprint={shortWalletPayloadHash(payloadHash)}
            content={description.content}
            locale={locale}
          />
        )}
      </>
    );
  }
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">
        {t(
          locale,
          `browserConnector.wallet.schema.${description.schema}`,
          description.summary
        )}
      </p>
      {description.schema === "pqEnrolment" ? (
        <p className="tw-m-0 tw-text-sm tw-text-iron-200">
          {t(locale, "e2ee.pq.first.beforeWallet")}
        </p>
      ) : null}
      {description.schema === "memesSubmission" && description.statement && (
        <figure className="tw-m-0 tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm">
          <figcaption className="tw-font-semibold tw-text-iron-100">
            {t(locale, "browserConnector.wallet.requesterNotice")}
          </figcaption>
          <blockquote
            dir="auto"
            className="tw-m-0 tw-mt-1 tw-whitespace-pre-wrap tw-break-words tw-text-iron-200"
          >
            {description.statement}
          </blockquote>
        </figure>
      )}
      {description.schema !== "memesSubmission" && description.statement && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-200">
          {description.statement}
        </p>
      )}
      <details
        open={description.schema.startsWith("pq")}
        className="tw-rounded-lg tw-bg-iron-900 tw-p-3"
      >
        <summary className="tw-cursor-pointer tw-text-sm tw-font-semibold focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
          {t(locale, "browserConnector.wallet.details")}
        </summary>
        <dl className="tw-m-0 tw-mt-3 tw-flex tw-flex-col tw-gap-2 tw-text-sm">
          {description.details.map((detail) => (
            <div key={detail.label}>
              <dt className="tw-font-mono tw-text-iron-400">{detail.label}</dt>
              <dd className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
                {detail.value}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}
