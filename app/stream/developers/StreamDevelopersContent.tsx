"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { sepoliaAddressUrl } from "@/components/stream-sepolia/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream";
import type {
  groupStreamContracts,
  StreamContractGroup,
} from "@/lib/stream/contractGroups";
import { STREAM_TOOLS_BASE } from "@/lib/stream/paths";

const LINK =
  "tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400";
const CELL = "tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.07]";
/** Contract, address, links: one column on a phone, three from the sm breakpoint. */
const ROW_GRID = "sm:tw-grid-cols-[minmax(0,2fr)_minmax(0,3fr)_7rem]";
const CONTRACTS_REPO = "https://github.com/6529-Collections/6529-stream";
const SDK_REPO = "https://github.com/6529-Collections/6529-stream-sdk";
const SDK_NPM = "https://www.npmjs.com/package/@6529-collections/stream-sdk";

/** The test tools, under /stream/developers/tools. */
const TOOLS: readonly (readonly [string, MessageKey, MessageKey])[] = [
  ["", "stream.dev.tools.works", "stream.dev.tools.worksHelp"],
  ["/create", "stream.dev.tools.create", "stream.dev.tools.createHelp"],
  ["/contract", "stream.dev.tools.contract", "stream.dev.tools.contractHelp"],
  ["/me", "stream.dev.tools.me", "stream.dev.tools.meHelp"],
  ["/network", "stream.dev.tools.network", "stream.dev.tools.networkHelp"],
  ["/how-it-works", "stream.dev.tools.how", "stream.dev.tools.howHelp"],
];

function sourcifyUrl(address: string): string {
  return `https://sourcify.dev/#/lookup/${address}`;
}

const GROUP_TITLE: Readonly<
  Record<StreamContractGroup, readonly [MessageKey, MessageKey]>
> = {
  permanent: ["stream.dev.group.permanent", "stream.dev.group.permanentHelp"],
  governance: [
    "stream.dev.group.governance",
    "stream.dev.group.governanceHelp",
  ],
  modules: ["stream.dev.group.modules", "stream.dev.group.modulesHelp"],
  sales: ["stream.dev.group.sales", "stream.dev.group.salesHelp"],
  independent: [
    "stream.dev.group.independent",
    "stream.dev.group.independentHelp",
  ],
  supporting: [
    "stream.dev.group.supporting",
    "stream.dev.group.supportingHelp",
  ],
};

/** A contract name with break points between its words, so it wraps on a phone without splitting a word. */
function Breakable({ name }: { readonly name: string }) {
  const parts = name.split(/(?<=[a-z0-9])(?=[A-Z(])/);
  return (
    <>
      {parts.map((part, index) => (
        <span key={`${index}-${part}`}>
          {index > 0 ? <wbr /> : null}
          {part}
        </span>
      ))}
    </>
  );
}

function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <section className="tw-mt-8">
      <h2 className="tw-m-0 tw-text-lg tw-font-semibold tw-leading-6 tw-text-iron-100">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function StreamDevelopersContent({
  groups,
  instance,
}: {
  readonly groups: ReturnType<typeof groupStreamContracts>;
  readonly instance: {
    readonly name: string;
    readonly sourceCommit: string;
    readonly recordCommit: string;
    readonly record: string;
    readonly startBlock: string;
  };
}) {
  const locale = useBrowserLocale();
  const abiBase = `${CONTRACTS_REPO}/blob/${instance.sourceCommit}/abi`;
  return (
    <article className="tw-max-w-3xl">
      <nav
        aria-label={t(locale, "stream.nav.label")}
        className="tw-mb-4 tw-text-sm"
      >
        <Link href="/stream" className={LINK}>
          <span aria-hidden="true">← </span>
          {t(locale, "stream.about.back")}
        </Link>
      </nav>
      <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl">
        {t(locale, "stream.dev.title")}
      </h1>
      <p className="tw-m-0 tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-300">
        {t(locale, "stream.dev.intro")}
      </p>

      <Section title={t(locale, "stream.dev.sourceTitle")}>
        <ul className="tw-m-0 tw-mt-2 tw-flex tw-list-none tw-flex-col tw-gap-2 tw-p-0 tw-text-sm tw-text-iron-300">
          <li>
            <a
              href={`${CONTRACTS_REPO}/tree/${instance.sourceCommit}`}
              className={LINK}
              target="_blank"
              rel="noreferrer"
            >
              {t(locale, "stream.dev.contractsRepo")}
            </a>{" "}
            <span className="tw-text-iron-500">
              {t(locale, "stream.dev.atCommit", {
                commit: instance.sourceCommit.slice(0, 7),
              })}
            </span>
          </li>
          <li>
            <a
              href={`${CONTRACTS_REPO}/blob/${instance.recordCommit}/${instance.record}`}
              className={LINK}
              target="_blank"
              rel="noreferrer"
            >
              {t(locale, "stream.dev.record")}
            </a>
          </li>
          <li>
            <a href={SDK_NPM} className={LINK} target="_blank" rel="noreferrer">
              {t(locale, "stream.dev.sdk")}
            </a>
            <span aria-hidden="true"> · </span>
            <a
              href={SDK_REPO}
              className={LINK}
              target="_blank"
              rel="noreferrer"
            >
              {t(locale, "stream.dev.sdkSource")}
            </a>
          </li>
        </ul>
      </Section>

      <Section
        title={t(locale, "stream.dev.contractsTitle", {
          instance: instance.name,
        })}
      >
        <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">
          {t(locale, "stream.dev.contractsIntro", {
            block: instance.startBlock,
          })}
        </p>
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">
          {t(locale, "stream.dev.instanceNote", { instance: instance.name })}
        </p>
        {groups.map(([group, rows]) => (
          <div key={group} className="tw-mt-6">
            <h3 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
              {t(locale, GROUP_TITLE[group][0])}
            </h3>
            <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">
              {t(locale, GROUP_TITLE[group][1])}
            </p>
            <div
              aria-hidden="true"
              className={`${CELL} tw-mt-2 tw-hidden tw-gap-3 tw-pb-2 tw-text-left tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500 sm:tw-grid ${ROW_GRID}`}
            >
              <span>{t(locale, "stream.dev.colContract")}</span>
              <span>{t(locale, "stream.dev.colAddress")}</span>
              <span>{t(locale, "stream.dev.colSource")}</span>
            </div>
            <ul className="tw-m-0 tw-list-none tw-p-0 tw-text-sm">
              {rows.map((row) => (
                <li
                  key={row.key}
                  className={`${CELL} tw-grid tw-gap-1 tw-py-2.5 tw-text-iron-200 sm:tw-gap-3 ${ROW_GRID}`}
                >
                  <span className="tw-min-w-0 tw-break-words">
                    <span className="tw-font-medium tw-text-iron-100">
                      <Breakable name={row.name} />
                    </span>{" "}
                    <span className="tw-block tw-font-mono tw-text-xs tw-text-iron-500">
                      <Breakable name={row.key} />
                    </span>
                  </span>
                  <a
                    href={sepoliaAddressUrl(row.address)}
                    className={`${LINK} tw-min-w-0 tw-break-all tw-font-mono tw-text-xs`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {row.address}
                  </a>
                  <span className="tw-flex tw-gap-4 tw-text-xs sm:tw-gap-3">
                    <a
                      href={sourcifyUrl(row.address)}
                      className={LINK}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t(locale, "stream.dev.sourcify")}
                    </a>
                    {row.abi ? (
                      <a
                        href={`${abiBase}/${row.abi}.json`}
                        className={LINK}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t(locale, "stream.dev.abi")}
                      </a>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Section>

      <Section title={t(locale, "stream.dev.toolsTitle")}>
        <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">
          {t(locale, "stream.dev.toolsIntro")}
        </p>
        <ul className="tw-m-0 tw-mt-3 tw-flex tw-list-none tw-flex-col tw-gap-3 tw-p-0 tw-text-sm">
          {TOOLS.map(([path, label, help]) => (
            <li key={label}>
              <Link href={`${STREAM_TOOLS_BASE}${path}`} className={LINK}>
                {t(locale, label)}
              </Link>
              <span className="tw-mt-0.5 tw-block tw-text-iron-400">
                {t(locale, help)}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </article>
  );
}
