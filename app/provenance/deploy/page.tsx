import type { Metadata } from "next";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-site";
import {
  REGISTRY_RELEASE,
  RELEASE_LINKS,
  TOOLKIT_URL,
} from "@/lib/provenance-deploy/build";
import DeployGuideContent from "./DeployGuideContent";

const locale = DEFAULT_LOCALE;
const tr = (key: MessageKey, params?: Record<string, string | number>) =>
  t(locale, key, params);

export const metadata: Metadata = getAppMetadata({
  title: tr("provenance.site.guide.title"),
  description: tr("provenance.site.guide.description"),
});

const TOOLKIT_PUBLISHING = `${TOOLKIT_URL}/blob/main/docs/publishing.md`;
const TOOLKIT_VERIFY = `${TOOLKIT_URL}#check-the-live-release-yourself`;

/** The recompute commands of the contract's docs/deploying.md, step 3, for this release. */
const RECOMPUTE = [
  `git clone ${RELEASE_LINKS.repository}`,
  "cd 6529-provenance",
  `git checkout ${REGISTRY_RELEASE.tag}`,
  "git rev-parse HEAD",
  "git submodule update --init",
  "forge build",
  'forge script script/Deploy.s.sol --sig "creationCodeHash()"',
  'forge script script/Deploy.s.sol --sig "runtimeHash()"',
  'forge script script/Deploy.s.sol --sig "initCodeHash(address)" $OWNER',
  'forge script script/Deploy.s.sol --sig "predict(address,bytes32)" $OWNER $SALT',
  "python tools/check_snapshots.py",
];

export default function ProvenanceDeployGuidePage() {
  return (
    <DeployGuideContent
      release={{
        tag: REGISTRY_RELEASE.tag,
        commit: REGISTRY_RELEASE.commit,
        creationCodeHash: REGISTRY_RELEASE.creationCodeHash,
        runtimeCodeHash: REGISTRY_RELEASE.runtimeCodeHash,
        commands: RECOMPUTE.join("\n"),
        links: {
          deploying: RELEASE_LINKS.deploying,
          gas: RELEASE_LINKS.gas,
          recompute: RELEASE_LINKS.recompute,
          toolkitPublishing: TOOLKIT_PUBLISHING,
          toolkitVerify: TOOLKIT_VERIFY,
        },
      }}
    />
  );
}
