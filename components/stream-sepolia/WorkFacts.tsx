"use client";

import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import type { Address, Hex } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-money";
import { getStreamInstance } from "@/lib/stream/instances";
import { readWorkPageFacts, type FactSource, type WorkPageFacts } from "@/lib/stream/workPage";

import { formatCount, formatShare, sepoliaAddressUrl, sepoliaTxUrl, shortAddress } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { StreamIdentity } from "./StreamIdentity";
import { EditionHolders, MoneyOwed, RoyaltyRows } from "./WorkMoney";

const LINK = "tw-text-primary-300 tw-underline tw-underline-offset-4 hover:tw-text-primary-400";

function Hash({ value }: { readonly value: Hex }) {
  return (
    <span title={value} className="tw-break-all tw-font-mono tw-text-xs tw-text-iron-200">
      {`${value.slice(0, 10)}…${value.slice(-8)}`}
    </span>
  );
}

function Row({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div className="tw-contents">
      <dt className="tw-text-iron-500">{term}</dt>
      <dd className="tw-m-0 tw-mb-2 tw-min-w-0 tw-break-words tw-text-iron-100 sm:tw-mb-0">{children}</dd>
    </div>
  );
}

/** Bidi controls (LRE…RLO, LRI…PDI, LRM, RLM) that could reorder text around a name. */
function isBidiControl(codePoint: number): boolean {
  return (
    (codePoint >= 0x202a && codePoint <= 0x202e) ||
    (codePoint >= 0x2066 && codePoint <= 0x2069) ||
    codePoint === 0x200e ||
    codePoint === 0x200f
  );
}

/** A name anyone could set on chain, without bidi controls. */
function displayName(name: string): string {
  let out = "";
  for (const char of name) {
    if (!isBidiControl(char.codePointAt(0) ?? 0)) out += char;
  }
  return out;
}

/** One place a card's facts were read: a contract (function, address, Solidity source) or a transaction. */
function SourceLine({ source }: { readonly source: FactSource }) {
  const locale = useBrowserLocale();
  if (source.kind === "transaction") {
    return (
      <span className="tw-block">
        {t(locale, "streamSepolia.facts.payeesFromTx")}{" "}
        <a href={sepoliaTxUrl(source.transactionHash)} target="_blank" rel="noreferrer" className={LINK}>
          {`${source.transactionHash.slice(0, 10)}…${source.transactionHash.slice(-8)}`}
        </a>
      </span>
    );
  }
  return (
    <span className="tw-block">
      {tRich(locale, "streamSepolia.facts.readFrom", {
        contract: source.contract,
        reads: source.reads,
        address: (
          <a key="address" href={sepoliaAddressUrl(source.address)} target="_blank" rel="noreferrer" className={LINK}>
            {shortAddress(source.address)}
          </a>
        ),
      })}
      {" · "}
      <a href={source.url} target="_blank" rel="noreferrer" className={LINK}>
        {t(locale, "streamSepolia.facts.source")}
      </a>
    </span>
  );
}

/** On the /stream product page the "read from" lines fold behind "For developers". */
const SourcesFolded = createContext(false);

function FactCard({
  title,
  sources,
  children,
}: {
  readonly title: string;
  readonly sources: readonly FactSource[];
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  const folded = useContext(SourcesFolded);
  const lines = sources.map((source) => (
    <SourceLine key={source.kind === "contract" ? `${source.address}:${source.reads}` : source.transactionHash} source={source} />
  ));
  return (
    <section className={CARD} aria-label={title}>
      <h3 className={`${LABEL} tw-mb-3`}>{title}</h3>
      {/* Term above value on a phone; side by side from sm, with long terms wrapping in their own column. */}
      <dl className="tw-m-0 tw-grid tw-grid-cols-1 tw-gap-x-4 tw-gap-y-1 tw-text-sm sm:tw-grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:tw-gap-y-2">{children}</dl>
      {folded ? (
        <details className="tw-mt-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-3 tw-text-xs tw-text-iron-500">
          <summary className="tw-cursor-pointer tw-text-iron-400">{t(locale, "streamSepolia.facts.forDevelopers")}</summary>
          <p className="tw-m-0 tw-mt-2 tw-flex tw-flex-col tw-gap-1">{lines}</p>
        </details>
      ) : (
        <p className="tw-m-0 tw-mt-3 tw-flex tw-flex-col tw-gap-1 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-3 tw-text-xs tw-text-iron-500">
          {lines}
        </p>
      )}
    </section>
  );
}

const OUTCOME_KEYS: Record<WorkPageFacts["firstSale"], MessageKey> = {
  none: "streamSepolia.facts.outcome.none",
  sold: "streamSepolia.facts.outcome.sold",
  unsold: "streamSepolia.facts.outcome.unsold",
  rescued: "streamSepolia.facts.outcome.rescued",
  unknown: "streamSepolia.facts.outcome.unknown",
};

const CHECK_KEYS: Record<WorkPageFacts["files"][number]["check"], MessageKey> = {
  verified: "streamSepolia.facts.check.verified",
  notStored: "streamSepolia.facts.check.notStored",
  incomplete: "streamSepolia.facts.check.incomplete",
  mismatch: "streamSepolia.facts.check.mismatch",
  unread: "streamSepolia.facts.check.unread",
};

function percent(value: number, locale: ReturnType<typeof useBrowserLocale>): string {
  return formatShare(value, locale);
}

function licenseText(license: WorkPageFacts["license"], locale: ReturnType<typeof useBrowserLocale>): string {
  if (!license) return t(locale, "streamSepolia.facts.licenseNone");
  const key = license.locked ? "streamSepolia.facts.licenseLocked" : "streamSepolia.facts.licenseOpen";
  return t(locale, key, { spdx: license.spdxId });
}

function AddressLink({ address }: { readonly address: Address }) {
  return (
    <a href={sepoliaAddressUrl(address)} target="_blank" rel="noreferrer" className={LINK}>
      {shortAddress(address)}
    </a>
  );
}

/** A file's type, size, recorded hash and check; a short note when its details could not be read. */
function FileDetails({ file }: { readonly file: WorkPageFacts["files"][number] }) {
  const locale = useBrowserLocale();
  if (file.mimeType === null || file.length === null || file.sha256 === null) {
    return <span className="tw-block tw-text-xs tw-text-iron-400">{t(locale, "streamSepolia.facts.fileUnreadable")}</span>;
  }
  return (
    <>
      <span className="tw-block">
        {file.mimeType} · {t(locale, "streamSepolia.facts.size", { kb: formatCount(Math.ceil(Number(file.length) / 1024), locale) })}
      </span>
      <span className="tw-block">
        {t(locale, "streamSepolia.facts.sha256")} <Hash value={file.sha256} />
      </span>
      <span className={`tw-block tw-text-xs ${file.check === "mismatch" ? "tw-text-red" : "tw-text-iron-400"}`}>
        {t(locale, CHECK_KEYS[file.check])}
      </span>
    </>
  );
}

/**
 * The facts the chain holds about a work: identity, files, record, license and money.
 * Until the artist makes the record final, its title and description can still change.
 */
export function WorkFacts({
  token,
  tokenId,
  firstStartTx,
  curated,
  editionsToken,
  embedded = false,
}: {
  readonly token: Address;
  readonly tokenId: bigint;
  readonly firstStartTx: Hex | null;
  readonly curated: boolean;
  /** The editions token, for a work with editions (supply and holders are shown). */
  readonly editionsToken?: Address | null | undefined;
  /**
   * Inside the /stream work page's "All on-chain facts" disclosure: no heading
   * of its own, no item hash, and the "read from" lines behind "For developers".
   */
  readonly embedded?: boolean;
}) {
  const locale = useBrowserLocale();
  const facts = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "workFacts", token.toLowerCase(), tokenId.toString()],
    queryFn: () => readWorkPageFacts({ token, tokenId, firstStartTx, curated }),
    staleTime: 60_000,
  });
  if (!facts.data) return null;
  const data = facts.data;
  const yes = t(locale, "streamSepolia.facts.yes");
  const no = t(locale, "streamSepolia.facts.no");
  const collectionName = t(locale, "streamSepolia.facts.collectionValue", {
    id: data.collection.id.toString(),
    name: displayName(data.collection.name),
  });
  return (
    <SourcesFolded.Provider value={embedded}>
    <section
      aria-labelledby={embedded ? undefined : "stream-facts"}
      aria-label={embedded ? t(locale, "streamSepolia.facts.title") : undefined}
      className={embedded ? "" : "tw-mt-10"}
    >
      {embedded ? null : (
        <>
          <h2 id="stream-facts" className="tw-m-0 tw-text-xl tw-font-semibold tw-text-iron-50">
            {t(locale, "streamSepolia.facts.title")}
          </h2>
          <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.facts.intro")}</p>
        </>
      )}
      <div className="tw-mt-4 tw-grid tw-items-start tw-gap-4 md:tw-grid-cols-2">
        <FactCard title={t(locale, "streamSepolia.facts.work")} sources={data.sources.work}>
          {embedded ? null : (
            <Row term={t(locale, "streamSepolia.facts.itemHash")}>
              <Hash value={data.itemHash} />
            </Row>
          )}
          <Row term={t(locale, "streamSepolia.facts.collection")}>
            <span className="tw-block tw-truncate" title={collectionName}>
              {collectionName}
            </span>
          </Row>
          <Row term={t(locale, "streamSepolia.facts.kind")}>
            {data.editionMaster ? t(locale, "streamSepolia.facts.kindMaster") : t(locale, "streamSepolia.facts.kindOriginal")}
          </Row>
          <Row term={t(locale, "streamSepolia.facts.firstSale")}>{t(locale, OUTCOME_KEYS[data.firstSale])}</Row>
        </FactCard>
        <FactCard title={t(locale, "streamSepolia.facts.files")} sources={data.sources.files}>
          {data.files.length === 0 ? (
            <Row term="">{t(locale, "streamSepolia.facts.noFiles")}</Row>
          ) : (
            data.files.map((file) => (
              <Row key={file.fileId} term={t(locale, `streamSepolia.facts.role.${file.role}`)}>
                <FileDetails file={file} />
              </Row>
            ))
          )}
        </FactCard>
        <FactCard title={t(locale, "streamSepolia.facts.recordTitle")} sources={data.sources.record}>
          <Row term={t(locale, "streamSepolia.facts.recordOpened")}>{data.record.opened ? yes : no}</Row>
          <Row term={t(locale, "streamSepolia.facts.recordState")}>
            {t(locale, data.record.finalized ? "streamSepolia.facts.recordFinal" : "streamSepolia.facts.recordOpen")}
          </Row>
          <Row term={t(locale, "streamSepolia.facts.onChainComplete")}>{data.record.onChainComplete ? yes : no}</Row>
          <Row term={t(locale, "streamSepolia.facts.license")}>{licenseText(data.license, locale)}</Row>
        </FactCard>
        <FactCard title={t(locale, "streamSepolia.facts.money")} sources={data.sources.money}>
          <Row term={t(locale, "streamSepolia.facts.royalty")}>
            {t(locale, data.royalty.locked ? "streamSepolia.facts.royaltyLocked" : "streamSepolia.facts.royaltyOpen", {
              percent: percent(data.royalty.percent, locale),
            })}
          </Row>
          <Row term={t(locale, "streamSepolia.facts.royaltyTo")}>
            <AddressLink address={data.royalty.receiver} />
          </Row>
          <RoyaltyRows token={token} tokenId={tokenId} />
          {data.split ? (
            <>
              <Row term={t(locale, "streamSepolia.facts.vault")}>
                <AddressLink address={data.split.wallet} />
              </Row>
              {data.split.payees.map((payee) => (
                <Row key={payee.index} term={t(locale, "streamSepolia.facts.payee")}>
                  <span className="tw-block">
                    {tRich(locale, "streamSepolia.facts.payeeValue", {
                      percent: percent(payee.percent, locale),
                      payee:
                        payee.kind === "address" && payee.account ? (
                          <StreamIdentity key="payee" address={payee.account} />
                        ) : (
                          t(locale, "streamSepolia.facts.paidThroughAccount")
                        ),
                    })}
                  </span>
                  {payee.kind === "artist" ? (
                    <span className="tw-block tw-text-xs tw-text-iron-500">
                      {t(locale, "streamSepolia.facts.artistId")}{" "}
                      <Hash value={`0x${payee.artistId.toString(16).padStart(40, "0")}`} />
                    </span>
                  ) : null}
                </Row>
              ))}
            </>
          ) : (
            <Row term={t(locale, "streamSepolia.facts.vault")}>{t(locale, "streamSepolia.facts.splitUnknown")}</Row>
          )}
        </FactCard>
        {data.editionMaster && editionsToken ? <EditionHolders editionsToken={editionsToken} tokenId={tokenId} /> : null}
      </div>
      <MoneyOwed token={token} tokenId={tokenId} split={data.split} />
    </section>
    </SourcesFolded.Provider>
  );
}
