"use client";

import { Fragment, useId } from "react";
import { CURRENT_EULA_VERSION } from "@/constants/constants";
import { ApiEulaVersion } from "@/generated/models/ApiEulaVersion";
import { useLegalView } from "@/components/legal/LegalReader";
import type { MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/legal-eula";
import "@/i18n/namespaces/legal-reader";
import "@/i18n/namespaces/legal-terms";
import { referenceSections, type ReferenceLine } from "./eulaReferenceSections";

const referenceVersions = new Set<ApiEulaVersion>([ApiEulaVersion._20260824]);
const phases = ["phase0", "phase1", "phase2", "public"] as const;

const readerKeys: readonly MessageKey[] = [
  "eula.modal.title",
  "eula.modal.lastUpdated",
  "eula.modal.introduction",
  "legal.eula.reference.notice",
  "legal.eula.reference.hide",
  "eula.modal.readMintingTerms",
  "about.minting.eligibility.intro",
  "about.minting.eligibility.distribution.description",
  "about.minting.eligibility.subscriptionNote",
  ...phases.flatMap((phase) => [
    `about.minting.phases.${phase}.title` as const,
    `about.minting.phases.${phase}.description` as const,
  ]),
  ...referenceSections.flatMap(({ heading, paragraphs }) =>
    [heading, ...paragraphs.flat()].flatMap((line) =>
      typeof line === "string" ? [] : [line.id]
    )
  ),
];

function lineId(line: ReferenceLine) {
  return typeof line === "string" ? line : line.id;
}

function readLine(locale: MessageLocale, line: ReferenceLine) {
  return typeof line === "string" ? line : t(locale, line.id, line.values);
}

const summaryClass =
  "tw-min-h-11 tw-cursor-pointer tw-rounded tw-py-2 tw-font-medium tw-text-primary-300 tw-underline hover:tw-text-primary-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300";

const buttonClass = `${summaryClass} tw-border-0 tw-bg-transparent tw-px-0 tw-text-left`;

function MintingReference({ locale }: { readonly locale: MessageLocale }) {
  return (
    <details>
      <summary className={summaryClass}>
        {t(locale, "eula.modal.readMintingTerms")}
      </summary>
      <p>{t(locale, "about.minting.eligibility.intro")}</p>
      <dl>
        {phases.map((phase) => (
          <div key={phase}>
            <dt>{t(locale, `about.minting.phases.${phase}.title`)}</dt>
            <dd>{t(locale, `about.minting.phases.${phase}.description`)}</dd>
          </div>
        ))}
      </dl>
      <p>{t(locale, "about.minting.eligibility.distribution.description")}</p>
      <p>{t(locale, "about.minting.eligibility.subscriptionNote")}</p>
    </details>
  );
}

export default function EULAReferenceArticle() {
  const {
    browser: locale,
    translated: isOpen,
    available,
    toggle,
  } = useLegalView(readerKeys);
  const titleId = useId();
  const labelId = useId();
  const noticeId = useId();
  const bodyId = useId();
  if (!available || !referenceVersions.has(CURRENT_EULA_VERSION)) return null;

  return (
    <article
      aria-labelledby={titleId}
      lang={locale}
      className="tw-mt-10 tw-min-w-0 tw-break-words tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-700 tw-text-iron-100"
    >
      <h2 id={titleId}>{t(locale, "eula.modal.title")}</h2>
      <p>
        {t(locale, "eula.modal.lastUpdated", { version: CURRENT_EULA_VERSION })}
      </p>
      <div id={noticeId}>
        <p>{t(locale, "legal.reader.notice")}</p>
        <p>
          {t(locale, "legal.eula.reference.notice", { app: "6529 Mobile" })}
        </p>
      </div>
      <button
        type="button"
        className={buttonClass}
        aria-expanded={isOpen}
        aria-controls={bodyId}
        aria-describedby={noticeId}
        aria-labelledby={`${labelId} ${titleId}`}
        onClick={toggle}
      >
        <span id={labelId}>
          {t(
            locale,
            isOpen
              ? "legal.eula.reference.hide"
              : "legal.reader.showTranslation"
          )}
        </span>
      </button>
      <div id={bodyId} hidden={!isOpen}>
        {isOpen && <ReferenceBody locale={locale} />}
      </div>
    </article>
  );
}

function ReferenceBody({ locale }: { readonly locale: MessageLocale }) {
  return (
    <>
      <p>{t(locale, "eula.modal.introduction")}</p>
      <ol className="tw-list-decimal">
        {referenceSections.map(({ heading, paragraphs, includesMinting }) => (
          <li key={lineId(heading)} className="marker:!tw-text-iron-200">
            <h3>{readLine(locale, heading)}</h3>
            {paragraphs.map((lines) => (
              <p key={lineId(lines[0])}>
                {lines.map((line) => (
                  <Fragment key={lineId(line)}>
                    {line !== lines[0] && <br />}
                    {readLine(locale, line)}
                  </Fragment>
                ))}
              </p>
            ))}
            {includesMinting && <MintingReference locale={locale} />}
          </li>
        ))}
      </ol>
    </>
  );
}
