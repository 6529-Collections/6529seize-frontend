import { useState, type ReactNode } from "react";
import { zeroAddress, type Address } from "viem";
import "@/i18n/namespaces/provenance-explorer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { RegistryView } from "@/lib/provenance-site/explorer";
import { explorerLink, presetFor } from "@/lib/provenance-site/networks";
import { DISCLOSURE, listedRegistry } from "./KnownRegistries";
import {
  ClipboardDocumentIcon,
  CheckIcon,
  ArrowUpRightIcon,
} from "@heroicons/react/24/outline";
import { BUTTON, CAUTION, H2, LINK, MONO, SMALL } from "../../_components/ui";
import { hostOf, integer, pluralKey, utcTime } from "./explorerText";

const CONTRACT_REPOSITORY =
  "https://github.com/6529-Collections/6529-provenance";

function Row({
  term,
  children,
}: Readonly<{ term: string; children: ReactNode }>) {
  return (
    <div className="tw-grid tw-gap-1 sm:tw-grid-cols-[11rem_minmax(0,1fr)] sm:tw-gap-4">
      <dt className="tw-text-sm tw-font-medium tw-text-iron-400">{term}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-text-sm tw-leading-6 tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}

function AddressValue({
  chainId,
  address,
}: Readonly<{ chainId: number; address: Address }>) {
  const locale = useBrowserLocale();
  const link = explorerLink(chainId, "address", address);
  const preset = presetFor(chainId);
  return (
    <span className="tw-flex tw-flex-col tw-gap-0.5">
      <span className={MONO}>{address}</span>
      {link === null || preset === undefined ? null : (
        <a
          href={link}
          rel="noreferrer"
          target="_blank"
          className={`${LINK} tw-text-xs`}
        >
          {t(locale, "provenance.explorer.summary.viewOn", {
            explorer: preset.explorerName,
          })}
        </a>
      )}
    </span>
  );
}

function ownerText(locale: SupportedLocale, view: RegistryView): string {
  const { owner } = view;
  if (owner.kind === "safe") {
    return t(locale, "provenance.explorer.summary.ownerSafe", {
      threshold: integer(locale, owner.threshold),
      count: integer(locale, owner.owners.length),
    });
  }
  return t(
    locale,
    owner.kind === "contract"
      ? "provenance.explorer.summary.ownerContract"
      : "provenance.explorer.summary.ownerWallet"
  );
}

/** A tag a visitor can check out, such as v1.0.0-beta.3; test builds have none. */
function releaseTag(name: string | undefined): string | null {
  return name !== undefined && /^v\d/u.test(name) ? name : null;
}

function RegistryAddress({ view }: Readonly<{ view: RegistryView }>) {
  const locale = useBrowserLocale();
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  const { chainId, registry } = view;
  const link = explorerLink(chainId, "address", registry);
  const preset = presetFor(chainId);
  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(registry);
      setCopy("done");
    } catch {
      setCopy("failed");
    }
  };
  const Icon = copy === "done" ? CheckIcon : ClipboardDocumentIcon;
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-2">
      <code className={`${MONO} tw-select-all`}>{registry}</code>
      <button
        type="button"
        onClick={() => void copyAddress()}
        className="tw-inline-flex tw-min-h-9 tw-items-center tw-gap-1 tw-rounded tw-border-0 tw-bg-transparent tw-px-1 tw-text-xs tw-text-iron-300 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-primary-400"
      >
        <Icon className="tw-size-4" aria-hidden="true" />
        {t(locale, "provenance.explorer.summary.copy")}
      </button>
      {link && preset && (
        <a
          href={link}
          className={`${LINK} tw-inline-flex tw-min-h-9 tw-items-center tw-gap-1 tw-text-xs`}
          rel="noreferrer"
          target="_blank"
        >
          {t(locale, "provenance.explorer.summary.viewOn", {
            explorer: preset.explorerName,
          })}
          <ArrowUpRightIcon aria-hidden="true" className="tw-size-3" />
        </a>
      )}
      <output className="tw-text-xs tw-text-iron-200">
        {copy === "done" && t(locale, "provenance.explorer.summary.copied")}
        {copy === "failed" &&
          t(locale, "provenance.explorer.summary.copyError")}
      </output>
    </div>
  );
}

/** The registry's identity and state, as read at one block. */
export default function RegistrySummary({
  view,
  rpcUrl,
  children,
  onOpenSuccessor,
}: Readonly<{
  view: RegistryView;
  rpcUrl: string;
  children: ReactNode;
  onOpenSuccessor: (successor: Address) => void;
}>) {
  const locale = useBrowserLocale();
  const { chainId, registry, block, check, overview } = view;
  const preset = presetFor(chainId);
  const tag = releaseTag(check.build?.name);
  const blockText = integer(locale, block.number);
  const hasSuccessor = overview.successor !== zeroAddress;
  const customEndpoint = rpcUrl !== preset?.rpcUrl;
  const selected = customEndpoint
    ? undefined
    : listedRegistry(chainId, registry);
  return (
    <section
      aria-label={t(locale, "provenance.explorer.summary.heading")}
      className="tw-min-w-0"
    >
      <div className="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-3">
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
          <h2 className={H2}>
            {t(locale, selected?.name ?? "provenance.explorer.summary.custom")}
          </h2>
          <p className={SMALL}>
            {t(
              locale,
              block.finalized
                ? "provenance.explorer.summary.finalized"
                : "provenance.explorer.summary.blockLatest",
              {
                network:
                  preset?.name ??
                  t(locale, "provenance.explorer.known.chain", { chainId }),
                block: blockText,
              }
            )}
          </p>
          {customEndpoint && (
            <p className={`${CAUTION} tw-[overflow-wrap:anywhere]`}>
              {t(locale, "provenance.explorer.summary.customEndpoint", {
                host: hostOf(rpcUrl),
              })}
            </p>
          )}
          <RegistryAddress key={registry} view={view} />
        </div>
        <dl className="tw-m-0 tw-flex tw-flex-wrap tw-gap-x-3 tw-gap-y-2 sm:tw-gap-x-6">
          {(
            [
              [
                "provenance.explorer.summary.records",
                "provenance.explorer.summary.record",
                overview.subjectCount,
              ],
              [
                "provenance.explorer.summary.versions",
                "provenance.explorer.summary.version",
                overview.sequenceCount,
              ],
              [
                "provenance.explorer.summary.releases",
                "provenance.explorer.summary.release",
                overview.releaseCount,
              ],
              [
                "provenance.explorer.summary.deletions",
                "provenance.explorer.summary.deletion",
                overview.deletionCount,
              ],
            ] as const
          ).map(([key, one, value]) => (
            <div key={key} className="tw-flex tw-flex-col-reverse">
              <dt className="tw-text-xs tw-text-iron-300">
                {t(locale, pluralKey(locale, value, { one, other: key }))}
              </dt>
              <dd className="tw-m-0 tw-text-xl tw-font-semibold tw-tabular-nums tw-text-iron-50">
                {integer(locale, value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="tw-flex tw-flex-wrap tw-gap-x-6">
        <details
          className="tw-min-w-0 open:tw-basis-full"
          open={hasSuccessor || overview.frozen}
        >
          <summary className={DISCLOSURE}>
            {t(locale, "provenance.explorer.summary.details")}
          </summary>
          <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-py-3">
            <Row term={t(locale, "provenance.explorer.summary.network")}>
              {preset === undefined
                ? t(locale, "provenance.explorer.summary.networkCustom", {
                    chainId,
                  })
                : t(locale, "provenance.explorer.summary.networkValue", {
                    name: preset.name,
                    chainId,
                  })}
            </Row>
            <Row term={t(locale, "provenance.explorer.summary.endpoint")}>
              <span className={MONO}>{rpcUrl}</span>
            </Row>
            <Row term={t(locale, "provenance.explorer.summary.build")}>
              <span className="tw-flex tw-flex-col tw-gap-0.5">
                <span>
                  {check.build?.name ??
                    t(locale, "provenance.explorer.summary.buildUnknown")}
                </span>
                {tag === null ? null : (
                  <a
                    href={`${CONTRACT_REPOSITORY}/tree/${tag}`}
                    rel="noreferrer"
                    target="_blank"
                    className={`${LINK} tw-text-xs`}
                  >
                    {t(locale, "provenance.explorer.summary.source", { tag })}
                  </a>
                )}
              </span>
            </Row>
            <Row term={t(locale, "provenance.explorer.summary.codeHash")}>
              <span className={MONO}>{check.codeHash}</span>
            </Row>
            <Row term={t(locale, "provenance.explorer.summary.owner")}>
              <span className="tw-flex tw-flex-col tw-gap-1">
                <span>{ownerText(locale, view)}</span>
                <AddressValue chainId={chainId} address={overview.owner} />
              </span>
            </Row>
            {overview.pendingOwner === zeroAddress ? null : (
              <Row term={t(locale, "provenance.explorer.summary.pendingOwner")}>
                <AddressValue
                  chainId={chainId}
                  address={overview.pendingOwner}
                />
              </Row>
            )}
            <Row term={t(locale, "provenance.explorer.summary.publishing")}>
              {overview.frozen
                ? t(locale, "provenance.explorer.summary.frozen", {
                    date: utcTime(locale, overview.frozenAt),
                  })
                : t(locale, "provenance.explorer.summary.open")}
            </Row>
            {hasSuccessor ? (
              <Row term={t(locale, "provenance.explorer.summary.successor")}>
                <span className="tw-flex tw-flex-col tw-items-start tw-gap-2">
                  <AddressValue
                    chainId={chainId}
                    address={overview.successor}
                  />
                  <button
                    type="button"
                    className={BUTTON}
                    onClick={() => onOpenSuccessor(overview.successor)}
                  >
                    {t(locale, "provenance.explorer.summary.openSuccessor")}
                  </button>
                </span>
              </Row>
            ) : null}
          </dl>
        </details>
        {children}
      </div>
    </section>
  );
}
