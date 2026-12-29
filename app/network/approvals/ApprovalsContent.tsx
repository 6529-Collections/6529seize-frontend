"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import TDHSection, {
  TDH_FOCUS,
  TDH_PANEL,
  TDH_TEXT,
} from "@/app/network/tdh/TDHSection";
import { AboutContentsDropdown } from "@/components/about/AboutContentsDropdown";
import {
  NETWORK_REFERENCE_DROPDOWN_ROW_CLASSES,
  NETWORK_REFERENCE_PAGE_CLASSES,
} from "@/components/network/networkPageLayoutClasses";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/approvals";
import { t, tRich } from "@/i18n/messages";
import { VALIDATOR_FEEDBACK_WAVE_HREF } from "@/lib/validator-page/content/pageText";

import ApprovalFlow from "./ApprovalFlow";

// The second version of the contract, on Sepolia. These values belong to the
// contract, so they are not translated.
const SEPOLIA_ADDRESS = "0x9636A7BD8Fa653d9CB1A718B7CccEeb97215603e";
const SEPOLIA_CODE_HASH =
  "0xe0bc0d94e4ca9c5759bde20769e2f010fdf3577258b778dd1d5c69d89657dcff";
const IDENTITY_MIGRATION_DATE = "2026-11-30";
const FIRST_SEPOLIA_DEPLOYMENT_DATE = "2026-11-30";
const APPROVALS_STATUS_DATE = "2026-12-29";
const SEPOLIA_DEPLOYMENT_DATE = "2026-12-10";
const SEPOLIA_DEPLOYMENT_BLOCK = 12_310_538;
const SEPOLIA_SOURCE_COMMIT = "39f0cddef103be7d30fa92982cfefbcb76d502d1";
const SEPOLIA_CONTRACT_URL = `https://eth-sepolia.blockscout.com/address/${SEPOLIA_ADDRESS}`;

const USES = ["action", "delegate", "validatorKeys", "vote"] as const;
const LIMITS = [
  "records",
  "caller",
  "whoever",
  "scope",
  "control",
  "permanent",
] as const;
// The guides in the source repository, by the file each one is read from.
const REVIEW_GUIDES = [
  { key: "study", file: "STUDY.md" },
  { key: "code", file: "REVIEWING.md" },
  { key: "test", file: "TESTING.md" },
] as const;

const LINK = `tw-rounded-sm tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-300/50 tw-underline-offset-4 hover:tw-text-primary-400 ${TDH_FOCUS}`;
const LIST = "tw-m-0 tw-list-disc tw-space-y-3 tw-pl-5 marker:tw-text-iron-500";
const TERM = "tw-font-semibold tw-text-iron-100";
// A long hex value breaks anywhere, so it wraps inside a narrow column.
const HEX =
  "tw-min-w-0 tw-break-all tw-font-mono tw-text-[13px] tw-leading-6 tw-text-iron-100";
const TABLE_HEADER =
  "tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3 tw-text-left tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-400";
// The site's styles give table rows empty ::before and ::after boxes. A table
// with a fixed layout counts each as a column, so they are switched off here.
const TABLE =
  "tw-m-0 tw-w-full tw-table-fixed tw-border-collapse tw-border-0 [&_:is(thead,tbody,tr)::before]:tw-content-none [&_:is(thead,tbody,tr)::after]:tw-content-none";
const TABLE_CELL =
  "tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3 tw-align-top tw-text-sm tw-leading-6 tw-text-iron-300";

function repoFileUrl(repoUrl: string, file: string): string {
  return `${repoUrl}/blob/main/${file}`;
}

function ExternalLink({
  href,
  children,
}: {
  readonly href: string;
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  return (
    <a className={LINK} href={href} rel="noopener noreferrer" target="_blank">
      {children}
      <span className="tw-sr-only">
        {` ${t(locale, "approvals.opensInNewTab")}`}
      </span>
    </a>
  );
}

function WaveLink() {
  const locale = useBrowserLocale();
  return (
    <Link className={LINK} href={VALIDATOR_FEEDBACK_WAVE_HREF}>
      {t(locale, "approvals.waveLink")}
    </Link>
  );
}

/** Shown while the source is not public: where to ask and comment. */
function FeedbackSection() {
  const locale = useBrowserLocale();
  return (
    <TDHSection
      id="approvals-feedback"
      title={t(locale, "approvals.feedback.title")}
    >
      <p className={TDH_TEXT}>
        {tRich(locale, "approvals.feedback.body", {
          wave: <WaveLink key="wave" />,
        })}
      </p>
    </TDHSection>
  );
}

/** Shown once the source is public: the guides, and where to report. */
function ReviewSection({ repoUrl }: { readonly repoUrl: string }) {
  const locale = useBrowserLocale();
  return (
    <TDHSection
      id="approvals-review"
      title={t(locale, "approvals.review.title")}
    >
      <p className={`${TDH_TEXT} tw-mb-4`}>
        {t(locale, "approvals.review.body")}
      </p>
      <ul className={LIST}>
        {REVIEW_GUIDES.map(({ key, file }) => (
          <li key={key} className={TDH_TEXT}>
            {tRich(locale, `approvals.review.${key}`, {
              link: (
                <ExternalLink key="link" href={repoFileUrl(repoUrl, file)}>
                  {t(locale, `approvals.review.${key}Link`)}
                </ExternalLink>
              ),
            })}
          </li>
        ))}
      </ul>
      <h3 className="tw-mb-0 tw-mt-8 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-100">
        {t(locale, "approvals.report.title")}
      </h3>
      <p className={`${TDH_TEXT} tw-mt-2`}>
        {tRich(locale, "approvals.report.body", {
          wave: <WaveLink key="wave" />,
          issue: (
            <ExternalLink key="issue" href={`${repoUrl}/issues`}>
              {t(locale, "approvals.report.issueLink")}
            </ExternalLink>
          ),
          policy: (
            <ExternalLink
              key="policy"
              href={repoFileUrl(repoUrl, "SECURITY.md")}
            >
              {t(locale, "approvals.report.policyLink")}
            </ExternalLink>
          ),
        })}
      </p>
    </TDHSection>
  );
}

function ContractTable() {
  const locale = useBrowserLocale();
  const rows: ReadonlyArray<readonly [label: string, value: ReactNode]> = [
    [
      t(locale, "approvals.facts.table.network"),
      t(locale, "approvals.facts.table.networkValue"),
    ],
    [
      t(locale, "approvals.facts.table.address"),
      <code key="address" className={HEX}>
        {SEPOLIA_ADDRESS}
      </code>,
    ],
    [
      t(locale, "approvals.facts.table.codeHash"),
      <code key="code-hash" className={HEX}>
        {SEPOLIA_CODE_HASH}
      </code>,
    ],
    [
      t(locale, "approvals.facts.table.deployed"),
      t(locale, "approvals.facts.table.deployedValue", {
        date: formatDate(locale, SEPOLIA_DEPLOYMENT_DATE, {
          dateStyle: "long",
        }),
        block: formatInteger(locale, SEPOLIA_DEPLOYMENT_BLOCK),
      }),
    ],
    [
      t(locale, "approvals.facts.table.compiler"),
      t(locale, "approvals.facts.table.compilerValue"),
    ],
    [
      t(locale, "approvals.facts.table.license"),
      t(locale, "approvals.facts.table.licenseValue"),
    ],
  ];

  return (
    <div className={`${TDH_PANEL} tw-mt-6 tw-overflow-hidden`}>
      {/* A fixed layout keeps the table inside its column on a narrow screen. */}
      <table className={TABLE}>
        <caption className="tw-caption-top tw-px-4 tw-py-3 tw-text-left tw-text-sm tw-font-semibold tw-leading-6 tw-text-iron-100">
          {t(locale, "approvals.facts.table.caption")}
        </caption>
        <thead className="tw-bg-iron-900/80">
          <tr>
            <th
              scope="col"
              className={`${TABLE_HEADER} tw-w-[7.5rem] tw-border-t sm:tw-w-44`}
            >
              {t(locale, "approvals.facts.table.item")}
            </th>
            <th scope="col" className={`${TABLE_HEADER} tw-border-t`}>
              {t(locale, "approvals.facts.table.value")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="[&:last-child>*]:tw-border-b-0">
              <th
                scope="row"
                className={`${TABLE_CELL} tw-break-words tw-text-left tw-font-medium tw-text-iron-100`}
              >
                {label}
              </th>
              <td className={`${TABLE_CELL} tw-break-words`}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ApprovalsContent({
  pagePath,
  repoUrl,
}: {
  readonly pagePath: string;
  readonly repoUrl: string | null;
}) {
  const locale = useBrowserLocale();

  return (
    <div className={NETWORK_REFERENCE_PAGE_CLASSES}>
      <AboutContentsDropdown
        className={NETWORK_REFERENCE_DROPDOWN_ROW_CLASSES}
        currentHref={pagePath}
        desktopFlush
        withDivider
      />
      <article className="tw-mx-auto tw-max-w-6xl tw-pb-8 tw-pt-7 sm:tw-pt-10">
        <header className="tw-pb-10">
          <h1 className="tw-m-0 tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-4xl">
            {t(locale, "approvals.pageTitle")}
          </h1>
          <p className="tw-mb-8 tw-mt-4 tw-text-lg tw-leading-8 tw-text-iron-200 sm:tw-text-xl">
            {t(locale, "approvals.lead")}
          </p>
          <ApprovalFlow locale={locale} />
        </header>

        <TDHSection id="approvals-why" title={t(locale, "approvals.why.title")}>
          <p className={TDH_TEXT}>{t(locale, "approvals.why.key")}</p>
          <p className={`${TDH_TEXT} tw-mt-4`}>
            {t(locale, "approvals.why.way")}
          </p>
        </TDHSection>

        <TDHSection
          id="approvals-uses"
          title={t(locale, "approvals.uses.title")}
        >
          <p className={`${TDH_TEXT} tw-mb-4`}>
            {t(locale, "approvals.uses.intro")}
          </p>
          <ul className={LIST}>
            {USES.map((key) => (
              <li key={key} className={TDH_TEXT}>
                {tRich(locale, `approvals.uses.${key}`, {
                  term: (
                    <strong key="term" className={TERM}>
                      {t(locale, `approvals.uses.${key}Term`)}
                    </strong>
                  ),
                })}
              </li>
            ))}
          </ul>
          <p className={`${TDH_TEXT} tw-mt-4`}>
            {t(locale, "approvals.uses.identity", {
              date: formatDate(locale, IDENTITY_MIGRATION_DATE, {
                dateStyle: "long",
              }),
            })}
          </p>
        </TDHSection>

        <TDHSection
          id="approvals-limits"
          title={t(locale, "approvals.limits.title")}
        >
          <ul className={LIST}>
            {LIMITS.map((key) => (
              <li key={key} className={TDH_TEXT}>
                {t(locale, `approvals.limits.${key}`)}
              </li>
            ))}
          </ul>
        </TDHSection>

        <TDHSection
          id="approvals-status"
          title={t(locale, "approvals.status.title")}
        >
          <p className={`${TDH_TEXT} tw-mb-4`}>
            {t(locale, "approvals.status.asOf", {
              date: formatDate(locale, APPROVALS_STATUS_DATE, {
                dateStyle: "long",
              }),
            })}
          </p>
          <ul className={LIST}>
            <li className={TDH_TEXT}>
              {tRich(locale, "approvals.status.sepolia", {
                link: (
                  <ExternalLink key="link" href={SEPOLIA_CONTRACT_URL}>
                    {t(locale, "approvals.status.sepoliaLink")}
                  </ExternalLink>
                ),
              })}
            </li>
            <li className={TDH_TEXT}>
              {t(locale, "approvals.status.mainnet")}
            </li>
            <li className={TDH_TEXT}>{t(locale, "approvals.status.reader")}</li>
            <li className={TDH_TEXT}>
              {t(locale, "approvals.status.reviews")}
            </li>
            <li className={TDH_TEXT}>
              {repoUrl === null
                ? t(locale, "approvals.status.sourceNotPublic")
                : tRich(locale, "approvals.status.public", {
                    link: (
                      <ExternalLink
                        key="link"
                        href={`${repoUrl}/tree/${SEPOLIA_SOURCE_COMMIT}`}
                      >
                        {t(locale, "approvals.status.publicLink")}
                      </ExternalLink>
                    ),
                  })}
            </li>
          </ul>
        </TDHSection>

        {repoUrl === null ? (
          <FeedbackSection />
        ) : (
          <ReviewSection repoUrl={repoUrl} />
        )}

        <TDHSection
          id="approvals-facts"
          title={t(locale, "approvals.facts.title")}
        >
          <p className={TDH_TEXT}>{t(locale, "approvals.facts.size")}</p>
          <p className={`${TDH_TEXT} tw-mt-4`}>
            {t(locale, "approvals.facts.caller")}
          </p>
          <ContractTable />
          <p className={`${TDH_TEXT} tw-mt-4`}>
            {t(locale, "approvals.facts.version", {
              date: formatDate(locale, FIRST_SEPOLIA_DEPLOYMENT_DATE, {
                dateStyle: "long",
              }),
            })}
          </p>
        </TDHSection>
      </article>
    </div>
  );
}
