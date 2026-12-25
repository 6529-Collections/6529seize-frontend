"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { keccak256, parseEther, toBytes, type Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-money";
import { getStreamInstance } from "@/lib/stream/instances";
import { economicsAbi, splitLedgerAbi } from "@/lib/stream/abis";
import { getStreamClient } from "@/lib/stream/client";
import { CURRENCY_ETH, ZERO_HASH, type PackageItem } from "@6529-collections/stream-sdk";
import { canRelease, readEditionHolders, readRoyalty, readRoyaltyVault, type Split } from "@/lib/stream/money";
import { findSignedReleases, releaseSignedRequest, signReleaseAuthorization, type ReleaseHolder } from "@/lib/stream/release";
import { streamTx } from "@/lib/stream/streamTx";

import { formatCount, formatEth, formatShare, shortAddress } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { StepRunner, type Step } from "./StepRunner";
import { StreamIdentity } from "./StreamIdentity";
import { TxAction } from "./TxAction";
import { useStreamWallet, WalletGate } from "./WalletGate";

type Payee = PackageItem["payees"][number];

const KEY = [QueryKey.STREAM_SEPOLIA, getStreamInstance().name] as const;
/** The sale price the royalty quote is shown for. */
const QUOTE_PRICE = parseEther("1");

function Row({ term, children }: { readonly term: string; readonly children: React.ReactNode }) {
  return (
    <div className="tw-contents">
      <dt className="tw-text-iron-500">{term}</dt>
      <dd className="tw-m-0 tw-mb-2 tw-min-w-0 tw-break-words tw-text-iron-100 sm:tw-mb-0">{children}</dd>
    </div>
  );
}

function pct(value: number, locale: ReturnType<typeof useBrowserLocale>): string {
  return formatShare(value, locale);
}

/**
 * Where royalties go, as rows for the Money card: the ERC-2981 quote on a
 * 1 ETH resale and the royalty vault's split between the network and the
 * seller vault. What waits to move on is in the Money owed block.
 */
export function RoyaltyRows({ token, tokenId }: { readonly token: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const royalty = useRoyalty(token, tokenId);
  if (!royalty.data) return null;
  const { quote, vault } = royalty.data;
  const seller = vault.sellerShare;
  // By index: react-query's structural sharing can give the same payee two different objects.
  const other = seller ? (vault.split?.payees.find((payee) => payee.index !== seller.index) ?? null) : null;
  // Called the network only when it is the network's fee recipient, read from the chain; otherwise its address is shown.
  const feeRecipient = royalty.data.feeRecipient;
  const isNetwork = !!other?.account && other.account.toLowerCase() === feeRecipient.toLowerCase();
  return (
    <>
      <Row term={t(locale, "streamSepolia.money.quote")}>
        {t(locale, "streamSepolia.money.quoteValue", { amount: formatEth(quote.amount, locale) })}
      </Row>
      {seller && other ? (
        <Row term={t(locale, "streamSepolia.money.royaltySplit")}>
          {isNetwork ? (
            t(locale, "streamSepolia.money.royaltySplitValue", { network: pct(other.percent, locale), seller: pct(seller.percent, locale) })
          ) : (
            <>
              {t(locale, "streamSepolia.money.royaltySplitOther", { other: pct(other.percent, locale), seller: pct(seller.percent, locale) })}{" "}
              {other.account ? <StreamIdentity address={other.account} /> : null}
            </>
          )}
        </Row>
      ) : null}
    </>
  );
}

function useRoyalty(token: Address, tokenId: bigint) {
  return useQuery({
    queryKey: [...KEY, "royalty", token.toLowerCase(), tokenId.toString()],
    queryFn: async () => {
      const [quote, vault, feeRecipient] = await Promise.all([
        readRoyalty(token, tokenId, QUOTE_PRICE),
        readRoyaltyVault(token, tokenId),
        getStreamClient().readContract({
          address: getStreamInstance().addresses.economics,
          abi: economicsAbi,
          functionName: "networkFeeRecipient",
          // The work's own product: the shared 6529 Stream contract, or an Independent contract.
          args: [keccak256(toBytes(token.toLowerCase() === getStreamInstance().addresses.stream.toLowerCase() ? "PRODUCT_STREAM" : "PRODUCT_INDEPENDENT"))],
        }),
      ]);
      return { quote, vault, feeRecipient };
    },
    staleTime: 60_000,
  });
}

/** Royalties waiting in the royalty vault, and the action that moves them on (anyone may). */
function RoyaltiesWaiting({ token, tokenId }: { readonly token: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const royalty = useRoyalty(token, tokenId);
  const vault = royalty.data?.vault;
  const seller = vault?.sellerShare;
  if (!vault?.split || !seller) return null;
  const split = vault.split;
  return (
    <Row term={t(locale, "streamSepolia.money.royaltyWaiting")}>
      {t(locale, "streamSepolia.money.eth", { amount: formatEth(seller.releasable, locale) })}
      {seller.releasable > 0n ? (
        <span className="tw-mt-2 tw-block">
          <WalletGate reason={t(locale, "streamSepolia.one.connectToAct")}>
            <TxAction
              label={t(locale, "streamSepolia.money.collectRoyalties")}
              description={t(locale, "streamSepolia.money.collectRoyaltiesHelp")}
              doneText={t(locale, "streamSepolia.money.collectRoyaltiesDone", { amount: formatEth(seller.releasable, locale) })}
              request={() =>
                // The royalty vault's release of the seller vault's part; anyone may send it.
                streamTx({
                  address: getStreamInstance().addresses.splitLedger,
                  abi: splitLedgerAbi,
                  functionName: "release",
                  args: [split.payees.map((payee) => payee.listed), ZERO_HASH, CURRENCY_ETH, BigInt(seller.index)],
                })
              }
            />
          </WalletGate>
        </span>
      ) : null}
    </Row>
  );
}

/**
 * Money owed, below the permanent facts: what the vaults hold for this work's
 * payees now (the sale proceeds vault is shared by every work with the same
 * payees), why a share is paused, and what anyone can do about it.
 */
export function MoneyOwed({ token, tokenId, split }: { readonly token: Address; readonly tokenId: bigint; readonly split: Split | null }) {
  const locale = useBrowserLocale();
  const viewer = useStreamWallet().address;
  return (
    <section aria-labelledby="stream-money-owed" className={`${CARD} tw-mt-4`}>
      <h3 id="stream-money-owed" className={LABEL}>
        {t(locale, "streamSepolia.money.owedTitle")}
      </h3>
      <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.money.owedIntro")}</p>
      <dl className="tw-m-0 tw-mt-3 tw-grid tw-grid-cols-1 tw-gap-x-4 tw-gap-y-1 tw-text-sm sm:tw-grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:tw-gap-y-2">
        <RoyaltiesWaiting token={token} tokenId={tokenId} />
        {split?.payees.map((payee) => {
          const owner = payee.paidTo ?? payee.heldFor;
          const yours = !!viewer && !!payee.paidTo && payee.paidTo.toLowerCase() === viewer.toLowerCase();
          return (
            <Row key={payee.index} term={t(locale, "streamSepolia.money.payeeShare", { percent: pct(payee.percent, locale) })}>
              <span className="tw-block">
                {owner ? <StreamIdentity address={owner} /> : t(locale, "streamSepolia.facts.noAccountYet")}
              </span>
              <span className="tw-block tw-text-xs tw-text-iron-400">
                {t(locale, "streamSepolia.money.payeeFlow", { released: formatEth(payee.released, locale), releasable: formatEth(payee.releasable, locale) })}
              </span>
              {payee.paused ? (
                <span className="tw-block tw-text-xs tw-font-semibold tw-text-amber-300">
                  {t(locale, payee.paused === "changing" ? "streamSepolia.money.pausedChanging" : "streamSepolia.money.pausedFrozen")}
                </span>
              ) : null}
              {/* Only the wallet this share is paid to is told it can take it out. */}
              {payee.releasable > 0n && yours && canRelease(payee, viewer) ? (
                <span className="tw-block tw-text-xs tw-text-emerald-400">{t(locale, "streamSepolia.money.youCanRelease")}</span>
              ) : null}
              {payee.kind === "address" && payee.releasable > 0n && !yours ? (
                <ReleaseToPayee payees={split.payees.map((entry) => entry.listed)} index={payee.index} amount={payee.releasable} />
              ) : null}
            </Row>
          );
        })}
        {split ? <SignedReleaseRows payees={split.payees.map((payee) => payee.listed)} /> : null}
      </dl>
      {split ? <p className="tw-m-0 tw-mt-3 tw-text-xs tw-text-iron-500">{t(locale, "streamSepolia.money.sharedVault")}</p> : null}
    </section>
  );
}

/**
 * Releases a payee signed for anyone to send (SplitLedger.releaseWithAuthorization),
 * as rows for the Money card: who is paid, where the money goes, and how much.
 * Each was checked: vault, signature, signer, nonce and deadline.
 */
function SignedReleaseRows({ payees }: { readonly payees: readonly Payee[] }) {
  const locale = useBrowserLocale();
  const releases = useQuery({
    queryKey: [...KEY, "signedReleases", payees.map((payee) => `${payee.artistId}:${payee.account}:${payee.share}`).join("|")],
    queryFn: () => findSignedReleases(payees),
    refetchInterval: 60_000,
  });
  if (!releases.data || (releases.data.releases.length === 0 && !releases.data.cut)) return null;
  return (
    <>
      {releases.data.cut ? (
        <Row term={t(locale, "streamSepolia.money.signedRelease")}>
          <span className="tw-text-xs tw-text-iron-400">{t(locale, "streamSepolia.money.releasesCut")}</span>
        </Row>
      ) : null}
      {releases.data.releases.map((release) => (
        <Row key={`${release.authorization.account}-${release.authorization.nonce}`} term={t(locale, "streamSepolia.money.signedRelease")}>
          <span className="tw-block">
            {tRich(locale, "streamSepolia.money.signedReleaseValue", {
              amount: formatEth(release.releasable, locale),
              recipient: <StreamIdentity key="recipient" address={release.authorization.recipient} />,
            })}
          </span>
          <span className="tw-block tw-text-xs tw-text-iron-400">
            {tRich(locale, "streamSepolia.money.signedBy", {
              signer: <StreamIdentity key="signer" address={release.authorization.account} />,
            })}
          </span>
          <span className="tw-mt-2 tw-block">
            <WalletGate reason={t(locale, "streamSepolia.one.connectToAct")}>
              <TxAction
                label={t(locale, "streamSepolia.money.sendRelease")}
                description={t(locale, "streamSepolia.money.sendReleaseHelp")}
                doneText={t(locale, "streamSepolia.money.sendReleaseDone", { amount: formatEth(release.releasable, locale) })}
                request={() => streamTx(releaseSignedRequest(release))}
              />
            </WalletGate>
          </span>
        </Row>
      ))}
    </>
  );
}

/**
 * A payee paid at a fixed address (a collaborator) can be paid out by anyone:
 * the money goes to that address, the caller pays only the fee.
 */
function ReleaseToPayee({ payees, index, amount }: { readonly payees: readonly Payee[]; readonly index: number; readonly amount: bigint }) {
  const locale = useBrowserLocale();
  return (
    <span className="tw-mt-2 tw-block">
      <WalletGate reason={t(locale, "streamSepolia.one.connectToAct")}>
        <TxAction
          label={t(locale, "streamSepolia.money.releaseToPayee")}
          description={t(locale, "streamSepolia.money.releaseToPayeeHelp")}
          doneText={t(locale, "streamSepolia.money.releaseToPayeeDone", { amount: formatEth(amount, locale) })}
          request={() =>
            streamTx({
              address: getStreamInstance().addresses.splitLedger,
              abi: splitLedgerAbi,
              functionName: "release",
              args: [[...payees], ZERO_HASH, CURRENCY_ETH, BigInt(index)],
            })
          }
        />
      </WalletGate>
    </span>
  );
}

/**
 * The wallet a share is paid to signs that anyone may send the whole share to
 * it, and the signature is stored as a public release file. Another wallet (a
 * helper, a relayer) then sends it from the work page and pays the fee.
 */
export function SignRelease({ payees, index, recipient }: { readonly payees: readonly Payee[]; readonly index: number; readonly recipient: Address }) {
  const locale = useBrowserLocale();
  const [context] = useState<ReleaseHolder>(() => ({}));
  const steps: Step<ReleaseHolder>[] = [
    {
      id: "signRelease",
      label: t(locale, "streamSepolia.money.signRelease"),
      help: t(locale, "streamSepolia.money.signReleaseHelp"),
      run: (ctx, io) => signReleaseAuthorization({ payees, index, recipient, io, keep: ctx }),
    },
  ];
  return (
    <>
      <p className="tw-m-0 tw-mb-2 tw-text-sm tw-text-iron-300">
        {t(locale, "streamSepolia.money.signReleaseTo", { recipient: shortAddress(recipient) })}
      </p>
      <StepRunner steps={steps} context={context} startLabel={t(locale, "streamSepolia.money.signReleaseButton")} />
    </>
  );
}

/** For a work with editions: how many are in circulation and who holds them. */
export function EditionHolders({ editionsToken, tokenId }: { readonly editionsToken: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const holders = useQuery({
    queryKey: [...KEY, "editionHolders", editionsToken.toLowerCase(), tokenId.toString()],
    queryFn: () => readEditionHolders(editionsToken, tokenId),
    staleTime: 60_000,
  });
  if (!holders.data || holders.data.supply === 0n) return null;
  const { supply, holders: list } = holders.data;
  return (
    <section className={CARD} aria-labelledby="stream-edition-holders">
      <h3 id="stream-edition-holders" className={`${LABEL} tw-mb-3`}>
        {t(locale, "streamSepolia.money.holdersTitle")}
      </h3>
      <p className="tw-m-0 tw-text-sm tw-text-iron-100">
        {t(locale, "streamSepolia.money.holdersSummary", {
          supply: t(locale, supply === 1n ? "streamSepolia.money.copiesOne" : "streamSepolia.money.copies", { count: formatCount(supply, locale) }),
          holders: t(locale, list.length === 1 ? "streamSepolia.money.walletsOne" : "streamSepolia.money.wallets", { count: formatCount(list.length, locale) }),
        })}
      </p>
      <ul className="tw-m-0 tw-mt-3 tw-flex tw-list-none tw-flex-col tw-gap-2 tw-p-0 tw-text-sm">
        {list.map((entry) => (
          <li key={entry.holder} className="tw-flex tw-items-center tw-justify-between tw-gap-3">
            <StreamIdentity address={entry.holder} />
            <span className="tw-tabular-nums tw-text-iron-300">{formatCount(entry.count, locale)}</span>
          </li>
        ))}
      </ul>
      <p className="tw-m-0 tw-mt-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-3 tw-text-xs tw-text-iron-500">
        {t(locale, "streamSepolia.money.holdersSource")}
      </p>
    </section>
  );
}
