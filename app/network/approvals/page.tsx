import type { Metadata } from "next";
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
import { getAppMetadata } from "@/components/providers/metadata";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import { VALIDATOR_FEEDBACK_WAVE_HREF } from "@/lib/validator-page/content/pageText";

import ApprovalFlow from "./ApprovalFlow";
import { APPROVALS_REPO_URL } from "./approvalsRepo";

// The page is rendered on the server in the source locale. Other locales read
// the same en-US copy until the page has translations.
const LOCALE = DEFAULT_LOCALE;
const PAGE_PATH = "/network/approvals";

// The second version of the contract, on Sepolia. These values belong to the
// contract, so they are not translated.
const SEPOLIA_ADDRESS = "0x9636A7BD8Fa653d9CB1A718B7CccEeb97215603e";
const SEPOLIA_CODE_HASH =
  "0xe0bc0d94e4ca9c5759bde20769e2f010fdf3577258b778dd1d5c69d89657dcff";
const SEPOLIA_DEPLOYMENT_BLOCK = 12_310_538;
const SEPOLIA_CONTRACT_URL = `https://eth-sepolia.blockscout.com/address/${SEPOLIA_ADDRESS}`;

const USES = ["delegate", "action", "validatorKeys", "vote"] as const;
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

export const generateMetadata = (): Metadata =>
  getAppMetadata(
    {
      title: t(LOCALE, "approvals.pageTitle"),
      description: t(LOCALE, "pageMetadata.approvals.description"),
    },
    { canonicalPath: PAGE_PATH }
  );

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
  return (
    <a className={LINK} href={href} rel="noopener noreferrer" target="_blank">
      {children}
      <span className="tw-sr-only">
        {` ${t(LOCALE, "approvals.opensInNewTab")}`}
      </span>
    </a>
  );
}

function WaveLink() {
  return (
    <Link className={LINK} href={VALIDATOR_FEEDBACK_WAVE_HREF}>
      {t(LOCALE, "approvals.waveLink")}
    </Link>
  );
}

/** Shown while the source is not public: where to ask and comment. */
function FeedbackSection() {
  return (
    <TDHSection
      id="approvals-feedback"
      title={t(LOCALE, "approvals.feedback.title")}
    >
      <p className={TDH_TEXT}>
        {tRich(LOCALE, "approvals.feedback.body", {
          wave: <WaveLink key="wave" />,
        })}
      </p>
    </TDHSection>
  );
}

/** Shown once the source is public: the guides, and where to report. */
function ReviewSection({ repoUrl }: { readonly repoUrl: string }) {
  return (
    <TDHSection
      id="approvals-review"
      title={t(LOCALE, "approvals.review.title")}
    >
      <p className={`${TDH_TEXT} tw-mb-4`}>
        {t(LOCALE, "approvals.review.body")}
      </p>
      <ul className={LIST}>
        {REVIEW_GUIDES.map(({ key, file }) => (
          <li key={key} className={TDH_TEXT}>
            {tRich(LOCALE, `approvals.review.${key}`, {
              link: (
                <ExternalLink key="link" href={repoFileUrl(repoUrl, file)}>
                  {t(LOCALE, `approvals.review.${key}Link`)}
                </ExternalLink>
              ),
            })}
          </li>
        ))}
      </ul>
      <h3 className="tw-mb-0 tw-mt-8 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-100">
        {t(LOCALE, "approvals.report.title")}
      </h3>
      <p className={`${TDH_TEXT} tw-mt-2`}>
        {tRich(LOCALE, "approvals.report.body", {
          wave: <WaveLink key="wave" />,
          issue: (
            <ExternalLink key="issue" href={`${repoUrl}/issues`}>
              {t(LOCALE, "approvals.report.issueLink")}
            </ExternalLink>
          ),
          policy: (
            <ExternalLink
              key="policy"
              href={repoFileUrl(repoUrl, "SECURITY.md")}
            >
              {t(LOCALE, "approvals.report.policyLink")}
            </ExternalLink>
          ),
        })}
      </p>
    </TDHSection>
  );
}

function ContractTable() {
  const rows: ReadonlyArray<readonly [label: string, value: ReactNode]> = [
    [
      t(LOCALE, "approvals.facts.table.network"),
      t(LOCALE, "approvals.facts.table.networkValue"),
    ],
    [
      t(LOCALE, "approvals.facts.table.address"),
      <code key="address" className={HEX}>
        {SEPOLIA_ADDRESS}
      </code>,
    ],
    [
      t(LOCALE, "approvals.facts.table.codeHash"),
      <code key="code-hash" className={HEX}>
        {SEPOLIA_CODE_HASH}
      </code>,
    ],
    [
      t(LOCALE, "approvals.facts.table.deployed"),
      t(LOCALE, "approvals.facts.table.deployedValue", {
        block: formatInteger(LOCALE, SEPOLIA_DEPLOYMENT_BLOCK),
      }),
    ],
    [
      t(LOCALE, "approvals.facts.table.compiler"),
      t(LOCALE, "approvals.facts.table.compilerValue"),
    ],
    [
      t(LOCALE, "approvals.facts.table.license"),
      t(LOCALE, "approvals.facts.table.licenseValue"),
    ],
  ];

  return (
    <div className={`${TDH_PANEL} tw-mt-6 tw-overflow-hidden`}>
      {/* A fixed layout keeps the table inside its column on a narrow screen. */}
      <table className={TABLE}>
        <caption className="tw-caption-top tw-px-4 tw-py-3 tw-text-left tw-text-sm tw-font-semibold tw-leading-6 tw-text-iron-100">
          {t(LOCALE, "approvals.facts.table.caption")}
        </caption>
        <thead className="tw-bg-iron-900/80">
          <tr>
            <th
              scope="col"
              className={`${TABLE_HEADER} tw-w-[7.5rem] tw-border-t sm:tw-w-44`}
            >
              {t(LOCALE, "approvals.facts.table.item")}
            </th>
            <th scope="col" className={`${TABLE_HEADER} tw-border-t`}>
              {t(LOCALE, "approvals.facts.table.value")}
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

export default function ApprovalsPage() {
  // Read at render, so the two states of the page stay one constant apart.
  const repoUrl = APPROVALS_REPO_URL;

  return (
    <div className={NETWORK_REFERENCE_PAGE_CLASSES}>
      <AboutContentsDropdown
        className={NETWORK_REFERENCE_DROPDOWN_ROW_CLASSES}
        currentHref={PAGE_PATH}
        desktopFlush
        withDivider
      />
      <article className="tw-mx-auto tw-max-w-6xl tw-pb-8 tw-pt-7 sm:tw-pt-10">
        <header className="tw-pb-10">
          <h1 className="tw-m-0 tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-4xl">
            {t(LOCALE, "approvals.pageTitle")}
          </h1>
          <p className="tw-mb-8 tw-mt-4 tw-text-lg tw-leading-8 tw-text-iron-200 sm:tw-text-xl">
            {t(LOCALE, "approvals.lead")}
          </p>
          <ApprovalFlow locale={LOCALE} />
        </header>

        <TDHSection id="approvals-why" title={t(LOCALE, "approvals.why.title")}>
          <p className={TDH_TEXT}>{t(LOCALE, "approvals.why.key")}</p>
          <p className={`${TDH_TEXT} tw-mt-4`}>
            {t(LOCALE, "approvals.why.way")}
          </p>
        </TDHSection>

        <TDHSection
          id="approvals-uses"
          title={t(LOCALE, "approvals.uses.title")}
        >
          <p className={`${TDH_TEXT} tw-mb-4`}>
            {t(LOCALE, "approvals.uses.intro")}
          </p>
          <ul className={LIST}>
            {USES.map((key) => (
              <li key={key} className={TDH_TEXT}>
                {tRich(LOCALE, `approvals.uses.${key}`, {
                  term: (
                    <strong key="term" className={TERM}>
                      {t(LOCALE, `approvals.uses.${key}Term`)}
                    </strong>
                  ),
                })}
              </li>
            ))}
          </ul>
          <p className={`${TDH_TEXT} tw-mt-4`}>
            {t(LOCALE, "approvals.uses.identity")}
          </p>
        </TDHSection>

        <TDHSection
          id="approvals-limits"
          title={t(LOCALE, "approvals.limits.title")}
        >
          <ul className={LIST}>
            {LIMITS.map((key) => (
              <li key={key} className={TDH_TEXT}>
                {t(LOCALE, `approvals.limits.${key}`)}
              </li>
            ))}
          </ul>
        </TDHSection>

        <TDHSection
          id="approvals-status"
          title={t(LOCALE, "approvals.status.title")}
        >
          <p className={`${TDH_TEXT} tw-mb-4`}>
            {t(LOCALE, "approvals.status.asOf")}
          </p>
          <ul className={LIST}>
            <li className={TDH_TEXT}>
              {tRich(LOCALE, "approvals.status.sepolia", {
                link: (
                  <ExternalLink key="link" href={SEPOLIA_CONTRACT_URL}>
                    {t(LOCALE, "approvals.status.sepoliaLink")}
                  </ExternalLink>
                ),
              })}
            </li>
            <li className={TDH_TEXT}>
              {t(LOCALE, "approvals.status.mainnet")}
            </li>
            <li className={TDH_TEXT}>{t(LOCALE, "approvals.status.reader")}</li>
            <li className={TDH_TEXT}>
              {t(LOCALE, "approvals.status.reviews")}
            </li>
            <li className={TDH_TEXT}>
              {repoUrl === null
                ? t(LOCALE, "approvals.status.sourceNotPublic")
                : tRich(LOCALE, "approvals.status.public", {
                    link: (
                      <ExternalLink key="link" href={repoUrl}>
                        {t(LOCALE, "approvals.status.publicLink")}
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
          title={t(LOCALE, "approvals.facts.title")}
        >
          <p className={TDH_TEXT}>{t(LOCALE, "approvals.facts.size")}</p>
          <p className={`${TDH_TEXT} tw-mt-4`}>
            {t(LOCALE, "approvals.facts.caller")}
          </p>
          <ContractTable />
          <p className={`${TDH_TEXT} tw-mt-4`}>
            {t(LOCALE, "approvals.facts.version")}
          </p>
        </TDHSection>
      </article>
    </div>
  );
}
