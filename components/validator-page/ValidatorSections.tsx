"use client";

import { ArrowRightIcon } from "@heroicons/react/24/outline";
import Link from "next/link";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/validator-guide";
import {
  VALIDATOR_FEEDBACK_TEMPLATE,
  VALIDATOR_FEEDBACK_WAVE,
  VALIDATOR_FEEDBACK_WAVE_HREF,
  VALIDATOR_HARDWARE_HREF,
} from "@/lib/validator-page/content/pageText";
import ValidatorCopyButton from "./ValidatorCopyButton";
import { BODY, LINK, SECTION_HEADING } from "./validatorStyles";

/** What a tester needs, in two lines, and the full hardware guide. */
export function ValidatorNeeds() {
  const locale = useBrowserLocale();
  return (
    <section
      lang={getMessageLocale(locale, "validator.guide.needs")}
      aria-labelledby="what-you-need"
      className="tw-mt-14"
    >
      <h2 id="what-you-need" className={SECTION_HEADING}>
        {t(locale, "validator.guide.needs")}
      </h2>
      <ul
        className={`tw-mb-0 tw-mt-4 tw-list-disc tw-space-y-2 tw-pl-6 ${BODY}`}
      >
        <li>{t(locale, "validator.guide.computer")}</li>
        <li>{t(locale, "validator.guide.always")}</li>
      </ul>
      <Link
        href={VALIDATOR_HARDWARE_HREF}
        className={`tw-mt-4 tw-inline-flex tw-items-center tw-gap-1.5 ${LINK}`}
      >
        {t(locale, "validator.guide.hardwareGuide")}
        <ArrowRightIcon aria-hidden="true" className="tw-size-4" />
      </Link>
    </section>
  );
}

/** Where testers post their results, with the owner's template. */
export function ValidatorFeedback() {
  const locale = useBrowserLocale();
  return (
    <section
      lang={getMessageLocale(locale, "validator.guide.feedback")}
      aria-labelledby="send-feedback"
      className="tw-mt-14"
    >
      <h2 id="send-feedback" className={SECTION_HEADING}>
        {t(locale, "validator.guide.feedback")}
      </h2>
      <p className={`tw-mb-4 tw-mt-4 ${BODY}`}>
        {tRich(locale, "validator.guide.post", {
          wave: (
            <a key="wave" href={VALIDATOR_FEEDBACK_WAVE_HREF} className={LINK}>
              {t(locale, "validator.guide.wave", {
                name: VALIDATOR_FEEDBACK_WAVE,
              })}
            </a>
          ),
        })}
      </p>
      <div className="tw-flex tw-items-start tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.08] tw-bg-iron-950 tw-p-4">
        <pre
          lang="en-US"
          className="tw-m-0 tw-min-w-0 tw-flex-1 tw-overflow-x-auto tw-whitespace-pre tw-font-mono tw-text-[13px] tw-leading-6 tw-text-iron-100"
        >
          {VALIDATOR_FEEDBACK_TEMPLATE}
        </pre>
        <ValidatorCopyButton
          value={VALIDATOR_FEEDBACK_TEMPLATE}
          label={t(locale, "validator.guide.template")}
        />
      </div>
      <p className={`tw-mb-0 tw-mt-4 ${BODY}`}>
        {t(locale, "validator.guide.report")}
      </p>
      <p className={`tw-mb-0 tw-mt-3 ${BODY}`}>
        {t(locale, "validator.guide.safety")}
      </p>
    </section>
  );
}
