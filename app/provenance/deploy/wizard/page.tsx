import type { Metadata } from "next";
import Link from "next/link";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-wizard";
import { REGISTRY_RELEASE } from "@/lib/provenance-deploy/build";
import ProvenanceNav from "../../_components/ProvenanceNav";
import { H1, LEAD, LINK, NOTICE, PAGE, SMALL } from "../../_components/ui";
import DeployWizard from "./_components/DeployWizard";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = getAppMetadata({
  title: t(locale, "provenance.wizard.title"),
  description: t(locale, "provenance.wizard.description"),
});

export default function ProvenanceDeployWizardPage() {
  return (
    <main className={PAGE}>
      <ProvenanceNav current="deploy" />
      <header className="tw-flex tw-flex-col tw-gap-4">
        <h1 className={H1}>{t(locale, "provenance.wizard.heading")}</h1>
        <p className={LEAD}>{t(locale, "provenance.wizard.lead")}</p>
        <p className={SMALL}>{t(locale, "provenance.wizard.keys")}</p>
        <p className={NOTICE}>
          {t(locale, "provenance.wizard.status", { tag: REGISTRY_RELEASE.tag })}{" "}
          <Link href="/provenance/deploy" className={LINK}>
            {t(locale, "provenance.wizard.guideLink")}
          </Link>
        </p>
      </header>
      <DeployWizard />
    </main>
  );
}
