"use client";

import Link from "next/link";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-wizard";
import { H1, LEAD, LINK, NOTICE, SMALL } from "../../_components/ui";

export default function WizardHeading({
  releaseTag,
}: {
  readonly releaseTag: string;
}) {
  const locale = useBrowserLocale();
  return (
    <header className="tw-flex tw-flex-col tw-gap-4">
      <h1 className={H1}>{t(locale, "provenance.wizard.heading")}</h1>
      <p className={LEAD}>{t(locale, "provenance.wizard.lead")}</p>
      <p className={SMALL}>{t(locale, "provenance.wizard.keys")}</p>
      <p className={NOTICE}>
        {t(locale, "provenance.wizard.status", { tag: releaseTag })}{" "}
        <Link href="/provenance/deploy" className={LINK}>
          {t(locale, "provenance.wizard.guideLink")}
        </Link>
      </p>
    </header>
  );
}
