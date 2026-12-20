"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-site";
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

interface GuideRelease {
  readonly tag: string;
  readonly commit: string;
  readonly creationCodeHash: string;
  readonly runtimeCodeHash: string;
  readonly commands: string;
  readonly links: {
    readonly deploying: string;
    readonly gas: string;
    readonly recompute: string;
    readonly toolkitPublishing: string;
    readonly toolkitVerify: string;
  };
}

const SAFE_APP_URL = "https://app.safe.global/new-safe/create";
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

function gasCell(locale: SupportedLocale, value: number | null): string {
  return value === null
    ? t(locale, "provenance.site.guide.gas.notMeasured")
    : formatInteger(locale, value);
}

function Steps({ release }: { readonly release: GuideRelease }) {
  const locale = useBrowserLocale();
  const steps: readonly {
    readonly id: string;
    readonly term: MessageKey;
    readonly body: string;
    readonly link: ReactNode;
  }[] = [
    {
      id: "deploy-contract",
      term: "provenance.site.guide.steps.deploy.term",
      body: t(locale, "provenance.site.guide.steps.deploy.body", {
        tag: release.tag,
      }),
      link: (
        <>
          <Link href="/provenance/deploy/wizard" className={LINK}>
            {t(locale, "provenance.site.guide.openWizard")}
          </Link>
          <ExternalLink href={release.links.deploying}>
            {t(locale, "provenance.site.guide.steps.deploy.cli")}
          </ExternalLink>
        </>
      ),
    },
    {
      id: "register",
      term: "provenance.site.guide.steps.register.term",
      body: t(locale, "provenance.site.guide.steps.register.body"),
      link: (
        <Link href="/provenance/governance" className={LINK}>
          {t(locale, "provenance.site.guide.steps.register.link")}
        </Link>
      ),
    },
    {
      id: "publish",
      term: "provenance.site.guide.steps.publish.term",
      body: t(locale, "provenance.site.guide.steps.publish.body"),
      link: (
        <ExternalLink href={release.links.toolkitPublishing}>
          {t(locale, "provenance.site.guide.steps.publish.link")}
        </ExternalLink>
      ),
    },
    {
      id: "verify",
      term: "provenance.site.guide.steps.verify.term",
      body: t(locale, "provenance.site.guide.steps.verify.body"),
      link: (
        <>
          <Link href="/provenance/explore" className={LINK}>
            {t(locale, "provenance.site.nav.explore")}
          </Link>
          <ExternalLink href={release.links.toolkitVerify}>
            {t(locale, "provenance.site.guide.steps.verify.link")}
          </ExternalLink>
        </>
      ),
    },
    {
      id: "front-door",
      term: "provenance.site.guide.steps.frontDoor.term",
      body: t(locale, "provenance.site.guide.steps.frontDoor.body"),
      link: (
        <Link href="/museum/network" className={LINK}>
          {t(locale, "provenance.site.guide.steps.frontDoor.link")}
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
          <h3 className={H3}>{t(locale, step.term)}</h3>
          <p className={`${PROSE} tw-mt-1`}>{step.body}</p>
          <p className={`${LINK_ROW} tw-mt-2`}>{step.link}</p>
        </li>
      ))}
    </ol>
  );
}

function GasTable() {
  const locale = useBrowserLocale();
  return (
    <div className="tw-max-w-full tw-overflow-x-auto">
      <table className="tw-w-full tw-min-w-[32rem] tw-border-collapse tw-text-left tw-text-sm">
        <caption className="tw-sr-only">
          {t(locale, "provenance.site.guide.gas.caption")}
        </caption>
        <thead>
          <tr className="tw-border-0 tw-border-b tw-border-solid tw-border-iron-700 tw-text-iron-300">
            <th scope="col" className="tw-py-2 tw-pr-4 tw-font-medium">
              {t(locale, "provenance.site.guide.gas.transaction")}
            </th>
            <th
              scope="col"
              className="tw-py-2 tw-pr-4 tw-text-right tw-font-medium"
            >
              {t(locale, "provenance.site.guide.gas.osaka")}
            </th>
            <th scope="col" className="tw-py-2 tw-text-right tw-font-medium">
              {t(locale, "provenance.site.guide.gas.glamsterdam")}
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
                {t(locale, row.label)}
              </th>
              <td className="tw-py-2 tw-pr-4 tw-text-right tw-tabular-nums">
                {gasCell(locale, row.osaka)}
              </td>
              <td className="tw-py-2 tw-text-right tw-tabular-nums">
                {gasCell(locale, row.glamsterdam)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DeployGuideContent({
  release,
}: {
  readonly release: GuideRelease;
}) {
  const locale = useBrowserLocale();
  return (
    <main className={PAGE}>
      <ProvenanceNav current="deploy" />
      <header className="tw-flex tw-flex-col tw-gap-4">
        <h1 className={H1}>{t(locale, "provenance.site.guide.heading")}</h1>
        <p className={LEAD}>{t(locale, "provenance.site.guide.lead")}</p>
        <p className="tw-m-0">
          <Link href="/provenance/deploy/wizard" className={PRIMARY}>
            {t(locale, "provenance.site.guide.openWizard")}
          </Link>
        </p>
        <p className={NOTICE}>{t(locale, "provenance.site.guide.practice")}</p>
      </header>

      <Section
        id="need"
        heading={t(locale, "provenance.site.guide.need.heading")}
      >
        <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-4">
          {NEEDS.map((need) => (
            <div key={need} className="tw-flex tw-flex-col tw-gap-1">
              <dt className={H3}>
                {t(locale, `provenance.site.guide.need.${need}.term`)}
              </dt>
              <dd className={`${PROSE} tw-m-0`}>
                {t(locale, `provenance.site.guide.need.${need}.body`)}
                {need === "owner" ? (
                  <>
                    {" "}
                    <ExternalLink href={SAFE_APP_URL}>
                      {t(locale, "provenance.site.guide.need.owner.link")}
                    </ExternalLink>
                  </>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section
        id="steps"
        heading={t(locale, "provenance.site.guide.steps.heading")}
      >
        <Steps release={release} />
      </Section>

      <Section
        id="gas"
        heading={t(locale, "provenance.site.guide.gas.heading")}
      >
        <p className={PROSE}>{t(locale, "provenance.site.guide.gas.body")}</p>
        <GasTable />
        <p className={SMALL}>
          {t(locale, "provenance.site.guide.gas.notes", { tag: release.tag })}
        </p>
        <p className={LINK_ROW}>
          <ExternalLink href={release.links.gas}>
            {t(locale, "provenance.site.guide.gas.source")}
          </ExternalLink>
        </p>
      </Section>

      <Section
        id="second-person"
        heading={t(locale, "provenance.site.guide.second.heading")}
      >
        <p className={PROSE}>
          {t(locale, "provenance.site.guide.second.body")}
        </p>
        <div className="tw-flex tw-flex-col tw-gap-2">
          <span className="tw-text-sm tw-font-medium tw-text-iron-200">
            {t(locale, "provenance.site.guide.second.commands")}
          </span>
          <textarea
            readOnly
            wrap="off"
            rows={release.commands.split("\n").length}
            value={release.commands}
            aria-label={t(locale, "provenance.site.guide.second.commands")}
            className="tw-m-0 tw-w-full tw-max-w-full tw-resize-y tw-overflow-x-auto tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-black tw-p-3 tw-font-mono tw-text-xs tw-leading-5 tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
          />
        </div>
        <p className={`${PROSE} [overflow-wrap:anywhere]`}>
          {t(locale, "provenance.site.guide.second.expect", {
            tag: release.tag,
            commit: release.commit,
            creation: release.creationCodeHash,
            runtime: release.runtimeCodeHash,
          })}
        </p>
        <p className={LINK_ROW}>
          <ExternalLink href={release.links.recompute}>
            {t(locale, "provenance.site.guide.second.source")}
          </ExternalLink>
        </p>
      </Section>

      <p className={NOTICE}>
        {t(locale, "provenance.site.guide.status", { tag: release.tag })}
      </p>
    </main>
  );
}
