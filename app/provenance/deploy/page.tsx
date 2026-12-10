import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-site";
import {
  REGISTRY_RELEASE,
  RELEASE_LINKS,
  TOOLKIT_URL,
} from "@/lib/provenance-deploy/build";
import ProvenanceNav from "../_components/ProvenanceNav";
import { ExternalLink, LINK_ROW, Section } from "../_components/Section";
import {
  H1,
  H3,
  LEAD,
  LINK,
  NOTICE,
  PAGE,
  PRIMARY,
  PROSE,
  SMALL,
} from "../_components/ui";

const locale = DEFAULT_LOCALE;
const tr = (key: MessageKey, params?: Record<string, string | number>) =>
  t(locale, key, params);

export const metadata: Metadata = getAppMetadata({
  title: tr("provenance.site.guide.title"),
  description: tr("provenance.site.guide.description"),
});

const SAFE_APP_URL = "https://app.safe.global/new-safe/create";
const TOOLKIT_PUBLISHING = `${TOOLKIT_URL}/blob/main/docs/publishing.md`;
const TOOLKIT_VERIFY = `${TOOLKIT_URL}#check-the-live-release-yourself`;

const NEEDS = ["owner", "network", "wallet", "publisher", "pinning"] as const;

/**
 * Gas used, from the contract repository's docs/gas.md: the Osaka column from its whole-transaction
 * table and per-record estimates (local Anvil node, 4 December 2026), the Glamsterdam column from
 * its Sepolia table. Null where a figure was not measured.
 */
const GAS_ROWS: readonly {
  readonly label: MessageKey;
  readonly osaka: number | null;
  readonly glamsterdam: number | null;
}[] = [
  {
    label: "provenance.site.guide.gas.row.deploy",
    osaka: 5_226_726,
    glamsterdam: 37_015_619,
  },
  {
    label: "provenance.site.guide.gas.row.canonicalization",
    osaka: 122_025,
    glamsterdam: null,
  },
  {
    label: "provenance.site.guide.gas.row.recordType",
    osaka: 121_167,
    glamsterdam: null,
  },
  {
    label: "provenance.site.guide.gas.row.schema",
    osaka: 242_782,
    glamsterdam: null,
  },
  {
    label: "provenance.site.guide.gas.row.profile",
    osaka: null,
    glamsterdam: 13_560_006,
  },
  {
    label: "provenance.site.guide.gas.row.subjectLabel",
    osaka: 223_000,
    glamsterdam: 1_013_882,
  },
  {
    label: "provenance.site.guide.gas.row.subject",
    osaka: 154_000,
    glamsterdam: 681_478,
  },
  {
    label: "provenance.site.guide.gas.row.version",
    osaka: 117_000,
    glamsterdam: 475_511,
  },
];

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

function gasCell(value: number | null): string {
  return value === null
    ? tr("provenance.site.guide.gas.notMeasured")
    : formatInteger(locale, value);
}

function Steps() {
  const steps: readonly {
    readonly id: string;
    readonly term: MessageKey;
    readonly body: string;
    readonly link: ReactNode;
  }[] = [
    {
      id: "deploy-contract",
      term: "provenance.site.guide.steps.deploy.term",
      body: tr("provenance.site.guide.steps.deploy.body", {
        tag: REGISTRY_RELEASE.tag,
      }),
      link: (
        <>
          <Link href="/provenance/deploy/wizard" className={LINK}>
            {tr("provenance.site.guide.openWizard")}
          </Link>
          <ExternalLink href={RELEASE_LINKS.deploying}>
            {tr("provenance.site.guide.steps.deploy.cli")}
          </ExternalLink>
        </>
      ),
    },
    {
      id: "register",
      term: "provenance.site.guide.steps.register.term",
      body: tr("provenance.site.guide.steps.register.body"),
      link: (
        <Link href="/provenance/governance" className={LINK}>
          {tr("provenance.site.guide.steps.register.link")}
        </Link>
      ),
    },
    {
      id: "publish",
      term: "provenance.site.guide.steps.publish.term",
      body: tr("provenance.site.guide.steps.publish.body"),
      link: (
        <ExternalLink href={TOOLKIT_PUBLISHING}>
          {tr("provenance.site.guide.steps.publish.link")}
        </ExternalLink>
      ),
    },
    {
      id: "verify",
      term: "provenance.site.guide.steps.verify.term",
      body: tr("provenance.site.guide.steps.verify.body"),
      link: (
        <>
          <Link href="/provenance/explore" className={LINK}>
            {tr("provenance.site.nav.explore")}
          </Link>
          <ExternalLink href={TOOLKIT_VERIFY}>
            {tr("provenance.site.guide.steps.verify.link")}
          </ExternalLink>
        </>
      ),
    },
    {
      id: "front-door",
      term: "provenance.site.guide.steps.frontDoor.term",
      body: tr("provenance.site.guide.steps.frontDoor.body"),
      link: (
        <Link href="/museum/network" className={LINK}>
          {tr("provenance.site.guide.steps.frontDoor.link")}
        </Link>
      ),
    },
  ];
  return (
    <ol className="tw-m-0 tw-flex tw-list-decimal tw-flex-col tw-gap-6 tw-pl-6 marker:tw-font-semibold marker:tw-text-iron-400">
      {steps.map((step) => (
        <li
          key={step.id}
          id={step.id}
          className="tw-scroll-mt-24 tw-pl-1 tw-text-iron-50"
        >
          <h3 className={H3}>{tr(step.term)}</h3>
          <p className={`${PROSE} tw-mt-1`}>{step.body}</p>
          <p className={`${LINK_ROW} tw-mt-2`}>{step.link}</p>
        </li>
      ))}
    </ol>
  );
}

function GasTable() {
  return (
    <div className="tw-max-w-full tw-overflow-x-auto">
      <table className="tw-w-full tw-min-w-[32rem] tw-border-collapse tw-text-left tw-text-sm">
        <caption className="tw-sr-only">
          {tr("provenance.site.guide.gas.caption")}
        </caption>
        <thead>
          <tr className="tw-border-0 tw-border-b tw-border-solid tw-border-iron-700 tw-text-iron-300">
            <th scope="col" className="tw-py-2 tw-pr-4 tw-font-medium">
              {tr("provenance.site.guide.gas.transaction")}
            </th>
            <th
              scope="col"
              className="tw-py-2 tw-pr-4 tw-text-right tw-font-medium"
            >
              {tr("provenance.site.guide.gas.osaka")}
            </th>
            <th scope="col" className="tw-py-2 tw-text-right tw-font-medium">
              {tr("provenance.site.guide.gas.glamsterdam")}
            </th>
          </tr>
        </thead>
        <tbody>
          {GAS_ROWS.map((row) => (
            <tr
              key={row.label}
              className="tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-text-iron-100"
            >
              <th scope="row" className="tw-py-2 tw-pr-4 tw-font-normal">
                {tr(row.label)}
              </th>
              <td className="tw-py-2 tw-pr-4 tw-text-right tw-tabular-nums">
                {gasCell(row.osaka)}
              </td>
              <td className="tw-py-2 tw-text-right tw-tabular-nums">
                {gasCell(row.glamsterdam)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ProvenanceDeployGuidePage() {
  return (
    <main className={PAGE}>
      <ProvenanceNav current="deploy" />
      <header className="tw-flex tw-flex-col tw-gap-4">
        <h1 className={H1}>{tr("provenance.site.guide.heading")}</h1>
        <p className={LEAD}>{tr("provenance.site.guide.lead")}</p>
        <p className="tw-m-0">
          <Link href="/provenance/deploy/wizard" className={PRIMARY}>
            {tr("provenance.site.guide.openWizard")}
          </Link>
        </p>
        <p className={NOTICE}>{tr("provenance.site.guide.practice")}</p>
      </header>

      <Section id="need" heading={tr("provenance.site.guide.need.heading")}>
        <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-4">
          {NEEDS.map((need) => (
            <div key={need} className="tw-flex tw-flex-col tw-gap-1">
              <dt className={H3}>
                {tr(`provenance.site.guide.need.${need}.term`)}
              </dt>
              <dd className={`${PROSE} tw-m-0`}>
                {tr(`provenance.site.guide.need.${need}.body`)}
                {need === "owner" ? (
                  <>
                    {" "}
                    <ExternalLink href={SAFE_APP_URL}>
                      {tr("provenance.site.guide.need.owner.link")}
                    </ExternalLink>
                  </>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="steps" heading={tr("provenance.site.guide.steps.heading")}>
        <Steps />
      </Section>

      <Section id="gas" heading={tr("provenance.site.guide.gas.heading")}>
        <p className={PROSE}>{tr("provenance.site.guide.gas.body")}</p>
        <GasTable />
        <p className={SMALL}>
          {tr("provenance.site.guide.gas.notes", { tag: REGISTRY_RELEASE.tag })}
        </p>
        <p className={LINK_ROW}>
          <ExternalLink href={RELEASE_LINKS.gas}>
            {tr("provenance.site.guide.gas.source")}
          </ExternalLink>
        </p>
      </Section>

      <Section
        id="second-person"
        heading={tr("provenance.site.guide.second.heading")}
      >
        <p className={PROSE}>{tr("provenance.site.guide.second.body")}</p>
        <div className="tw-flex tw-flex-col tw-gap-2">
          <span className="tw-text-sm tw-font-medium tw-text-iron-200">
            {tr("provenance.site.guide.second.commands")}
          </span>
          <pre
            tabIndex={0}
            aria-label={tr("provenance.site.guide.second.commands")}
            className="tw-m-0 tw-max-w-full tw-overflow-x-auto tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-black tw-p-3 tw-font-mono tw-text-xs tw-leading-5 tw-text-iron-100"
          >
            {RECOMPUTE.join("\n")}
          </pre>
        </div>
        <p className={`${PROSE} [overflow-wrap:anywhere]`}>
          {tr("provenance.site.guide.second.expect", {
            tag: REGISTRY_RELEASE.tag,
            commit: REGISTRY_RELEASE.commit,
            creation: REGISTRY_RELEASE.creationCodeHash,
            runtime: REGISTRY_RELEASE.runtimeCodeHash,
          })}
        </p>
        <p className={LINK_ROW}>
          <ExternalLink href={RELEASE_LINKS.recompute}>
            {tr("provenance.site.guide.second.source")}
          </ExternalLink>
        </p>
      </Section>

      <p className={NOTICE}>
        {tr("provenance.site.guide.status", { tag: REGISTRY_RELEASE.tag })}
      </p>
    </main>
  );
}
