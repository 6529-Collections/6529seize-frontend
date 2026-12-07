import type { ReactNode } from "react";
import { zeroAddress, type Address } from "viem";
import "@/i18n/namespaces/provenance-explorer";
import type { RegistryView } from "@/lib/provenance-site/explorer";
import { explorerLink, presetFor } from "@/lib/provenance-site/networks";
import { BUTTON, CARD, H2, LINK, MONO, SMALL } from "../../_components/ui";
import { integer, tr, utcTime } from "./explorerText";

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
          {tr("provenance.explorer.summary.viewOn", {
            explorer: preset.explorerName,
          })}
        </a>
      )}
    </span>
  );
}

function ownerText(view: RegistryView): string {
  const { owner } = view;
  if (owner.kind === "safe") {
    return tr("provenance.explorer.summary.ownerSafe", {
      threshold: integer(owner.threshold),
      count: integer(owner.owners.length),
    });
  }
  return tr(
    owner.kind === "contract"
      ? "provenance.explorer.summary.ownerContract"
      : "provenance.explorer.summary.ownerWallet"
  );
}

/** A tag a visitor can check out, such as v1.0.0-beta.3; test builds have none. */
function releaseTag(name: string | undefined): string | null {
  return name !== undefined && /^v\d/u.test(name) ? name : null;
}

/** The registry's identity and state, as read at one block. */
export default function RegistrySummary({
  view,
  rpcUrl,
  onOpenSuccessor,
}: Readonly<{
  view: RegistryView;
  rpcUrl: string;
  onOpenSuccessor: (successor: Address) => void;
}>) {
  const { chainId, registry, block, check, overview } = view;
  const preset = presetFor(chainId);
  const tag = releaseTag(check.build?.name);
  const blockText = integer(block.number);
  const hasSuccessor = overview.successor !== zeroAddress;
  return (
    <section
      aria-labelledby="explorer-summary-heading"
      className={`${CARD} tw-flex tw-flex-col tw-gap-4`}
    >
      <h2 id="explorer-summary-heading" className={H2}>
        {tr("provenance.explorer.summary.heading")}
      </h2>
      <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-3">
        <Row term={tr("provenance.explorer.summary.network")}>
          {preset === undefined
            ? tr("provenance.explorer.summary.networkCustom", { chainId })
            : tr("provenance.explorer.summary.networkValue", {
                name: preset.name,
                chainId,
              })}
        </Row>
        <Row term={tr("provenance.explorer.summary.endpoint")}>
          <span className={MONO}>{rpcUrl}</span>
        </Row>
        <Row term={tr("provenance.explorer.summary.block")}>
          {block.finalized
            ? tr("provenance.explorer.summary.blockFinalized", {
                block: blockText,
              })
            : tr("provenance.explorer.summary.blockLatest", {
                block: blockText,
              })}
        </Row>
        <Row term={tr("provenance.explorer.summary.address")}>
          <AddressValue chainId={chainId} address={registry} />
        </Row>
        <Row term={tr("provenance.explorer.summary.build")}>
          <span className="tw-flex tw-flex-col tw-gap-0.5">
            <span>
              {check.build?.name ??
                tr("provenance.explorer.summary.buildUnknown")}
            </span>
            {tag === null ? null : (
              <a
                href={`${CONTRACT_REPOSITORY}/tree/${tag}`}
                rel="noreferrer"
                target="_blank"
                className={`${LINK} tw-text-xs`}
              >
                {tr("provenance.explorer.summary.source", { tag })}
              </a>
            )}
          </span>
        </Row>
        <Row term={tr("provenance.explorer.summary.codeHash")}>
          <span className={MONO}>{check.codeHash}</span>
        </Row>
        <Row term={tr("provenance.explorer.summary.owner")}>
          <span className="tw-flex tw-flex-col tw-gap-1">
            <span>{ownerText(view)}</span>
            <AddressValue chainId={chainId} address={overview.owner} />
          </span>
        </Row>
        {overview.pendingOwner === zeroAddress ? null : (
          <Row term={tr("provenance.explorer.summary.pendingOwner")}>
            <AddressValue chainId={chainId} address={overview.pendingOwner} />
          </Row>
        )}
        <Row term={tr("provenance.explorer.summary.publishing")}>
          {overview.frozen
            ? tr("provenance.explorer.summary.frozen", {
                date: utcTime(overview.frozenAt),
              })
            : tr("provenance.explorer.summary.open")}
        </Row>
        {hasSuccessor ? (
          <Row term={tr("provenance.explorer.summary.successor")}>
            <span className="tw-flex tw-flex-col tw-items-start tw-gap-2">
              <AddressValue chainId={chainId} address={overview.successor} />
              <button
                type="button"
                className={BUTTON}
                onClick={() => onOpenSuccessor(overview.successor)}
              >
                {tr("provenance.explorer.summary.openSuccessor")}
              </button>
            </span>
          </Row>
        ) : null}
      </dl>
      <dl className="tw-m-0 tw-grid tw-grid-cols-2 tw-gap-4 sm:tw-grid-cols-4">
        {(
          [
            ["provenance.explorer.summary.records", overview.subjectCount],
            ["provenance.explorer.summary.versions", overview.sequenceCount],
            ["provenance.explorer.summary.releases", overview.releaseCount],
            ["provenance.explorer.summary.deletions", overview.deletionCount],
          ] as const
        ).map(([key, value]) => (
          <div key={key} className="tw-flex tw-flex-col-reverse">
            <dt className={SMALL}>{tr(key)}</dt>
            <dd className="tw-m-0 tw-text-2xl tw-font-semibold tw-tabular-nums tw-text-iron-50">
              {integer(value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
