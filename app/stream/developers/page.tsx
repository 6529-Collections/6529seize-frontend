import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getAppMetadata } from "@/components/providers/metadata";
import { sepoliaAddressUrl } from "@/components/stream-sepolia/format";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream";
import { getStreamInstance } from "@/lib/stream/instances";
import { STREAM_TOOLS_BASE } from "@/lib/stream/paths";

const LINK =
  "tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400";
const CELL = "tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.07]";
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

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="tw-mt-8">
      <h2 className="tw-m-0 tw-text-lg tw-font-semibold tw-leading-6 tw-text-iron-100">{title}</h2>
      {children}
    </section>
  );
}

/**
 * /stream/developers: the current Sepolia instance's contracts (Etherscan and
 * Sourcify), the contracts and SDK source, and the test tools. Everything is
 * read from the instance config, so a new instance needs no change here.
 */
export default function StreamDevelopersPage() {
  if (publicEnv.STREAM_ENABLED !== true) notFound();
  const locale = DEFAULT_LOCALE;
  const instance = getStreamInstance();
  const contracts = Object.entries(instance.sdk.addresses).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string" && /^0x[0-9a-fA-F]{40}$/.test(entry[1])
  );
  return (
    <article className="tw-max-w-3xl">
      <nav aria-label={t(locale, "stream.nav.label")} className="tw-mb-4 tw-text-sm">
        <Link href="/stream" className={LINK}>
          <span aria-hidden="true">← </span>
          {t(locale, "stream.about.back")}
        </Link>
      </nav>
      <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl">
        {t(locale, "stream.dev.title")}
      </h1>
      <p className="tw-m-0 tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-300">{t(locale, "stream.dev.intro")}</p>

      <Section title={t(locale, "stream.dev.sourceTitle")}>
        <ul className="tw-m-0 tw-mt-2 tw-flex tw-list-none tw-flex-col tw-gap-2 tw-p-0 tw-text-sm tw-text-iron-300">
          <li>
            <a href={`${CONTRACTS_REPO}/tree/${instance.sourceCommit}`} className={LINK} target="_blank" rel="noreferrer">
              {t(locale, "stream.dev.contractsRepo")}
            </a>{" "}
            <span className="tw-text-iron-500">
              {t(locale, "stream.dev.atCommit", { commit: instance.sourceCommit.slice(0, 7) })}
            </span>
          </li>
          <li>
            <a href={`${CONTRACTS_REPO}/blob/${instance.sourceCommit}/${instance.record}`} className={LINK} target="_blank" rel="noreferrer">
              {t(locale, "stream.dev.record")}
            </a>
          </li>
          <li>
            <a href={SDK_NPM} className={LINK} target="_blank" rel="noreferrer">
              {t(locale, "stream.dev.sdk")}
            </a>
            <span aria-hidden="true"> · </span>
            <a href={SDK_REPO} className={LINK} target="_blank" rel="noreferrer">
              {t(locale, "stream.dev.sdkSource")}
            </a>
          </li>
        </ul>
      </Section>

      <Section title={t(locale, "stream.dev.contractsTitle", { instance: instance.name })}>
        <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">
          {t(locale, "stream.dev.contractsIntro", { block: instance.startBlock.toString() })}
        </p>
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, "stream.dev.instanceNote", { instance: instance.name })}</p>
        <table className="tw-mt-3 tw-w-full tw-border-collapse tw-text-sm">
          <thead>
            <tr className="tw-text-left tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500">
              <th scope="col" className={`${CELL} tw-pb-2 tw-pr-3`}>
                {t(locale, "stream.dev.colContract")}
              </th>
              <th scope="col" className={`${CELL} tw-pb-2 tw-pr-3`}>
                {t(locale, "stream.dev.colAddress")}
              </th>
              <th scope="col" className={`${CELL} tw-pb-2`}>
                {t(locale, "stream.dev.colSource")}
              </th>
            </tr>
          </thead>
          <tbody>
            {contracts.map(([name, address]) => (
              <tr key={name} className="tw-text-iron-200">
                <td className={`${CELL} tw-break-all tw-py-2 tw-pr-3 tw-font-mono tw-text-xs`}>{name}</td>
                <td className={`${CELL} tw-py-2 tw-pr-3`}>
                  <a href={sepoliaAddressUrl(address)} className={`${LINK} tw-break-all tw-font-mono tw-text-xs`} target="_blank" rel="noreferrer">
                    {address}
                  </a>
                </td>
                <td className={`${CELL} tw-py-2`}>
                  <a href={sourcifyUrl(address)} className={`${LINK} tw-text-xs`} target="_blank" rel="noreferrer">
                    {t(locale, "stream.dev.sourcify")}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title={t(locale, "stream.dev.toolsTitle")}>
        <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">{t(locale, "stream.dev.toolsIntro")}</p>
        <ul className="tw-m-0 tw-mt-3 tw-flex tw-list-none tw-flex-col tw-gap-3 tw-p-0 tw-text-sm">
          {TOOLS.map(([path, label, help]) => (
            <li key={label}>
              <Link href={`${STREAM_TOOLS_BASE}${path}`} className={LINK}>
                {t(locale, label)}
              </Link>
              <span className="tw-mt-0.5 tw-block tw-text-iron-400">{t(locale, help)}</span>
            </li>
          ))}
        </ul>
      </Section>
    </article>
  );
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "stream.dev.metaTitle"),
      description: t(DEFAULT_LOCALE, "stream.dev.metaDescription"),
    },
    { robots: { index: false, follow: false } }
  );
}
