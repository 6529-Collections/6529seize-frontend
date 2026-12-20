import type { Metadata } from "next";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-wizard";
import { REGISTRY_RELEASE } from "@/lib/provenance-deploy/build";
import ProvenanceNav from "../../_components/ProvenanceNav";
import { PAGE } from "../../_components/ui";
import WizardHeading from "./WizardHeading";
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
      <WizardHeading releaseTag={REGISTRY_RELEASE.tag} />
      <DeployWizard />
    </main>
  );
}
