"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { isAddress, type Hex } from "viem";
import { useAccount, useConfig } from "wagmi";
import {
  ANY_COLLECTION,
  DELEGATION_USE_CASES,
  PRIMARY_ADDRESS_USE_CASE,
  SUB_DELEGATION_USE_CASE,
  SUPPORTED_COLLECTIONS,
} from "@/components/delegation/delegation-constants";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useScrollToHashOnMount } from "@/hooks/useScrollToHashOnMount";
import { formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  chainGateway,
  type ChainDelegationRecord,
} from "@/lib/chain-identity/gateway";
import {
  DELEGATION_SCOPE,
  delegationRevoke,
  delegationSet,
} from "@/lib/chain-identity/identityOps";
import {
  NO_TERM_USE_CASE,
  expiryOfDate,
  termAllowed,
  termDates,
} from "@/lib/chain-identity/delegationTerm";
import {
  ChainOperationError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import MemeDelivery from "./MemeDelivery";
import ChainActionStatus from "./ChainActionStatus";
import {
  ChainRuleVersionContext,
  useChainRuleVersionQuery,
} from "./chainRuleVersion";
import { chainErrorMessage } from "./chainErrorMessage";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  ChainSection,
  shortHex,
} from "./chainIdentityUi";
import { useChainAction } from "./useChainAction";
import { useChainClock } from "./useChainClock";

/** The use cases the Delegation Center offers today, the chain's too. */
const USE_CASES = [
  ...DELEGATION_USE_CASES,
  PRIMARY_ADDRESS_USE_CASE,
  SUB_DELEGATION_USE_CASE,
];
const DIGITS = /^\d{1,78}$/;
/** The term's line when the date chosen is one the chain refuses. */
const TERM_STOP_CLASS = "tw-mb-0 tw-mt-1.5 tw-text-xs tw-text-error";

type Scope = "identity" | "wallet";

const nameOfUseCase = (number: number): string | null =>
  USE_CASES.find((item) => item.use_case === number)?.display ?? null;

const collectionName = (address: string): string | null =>
  SUPPORTED_COLLECTIONS.find(
    (item) => item.contract.toLowerCase() === address.toLowerCase()
  )?.title ?? null;

/** A yyyy-mm-dd date at 00:00 UTC, in the page's words. */
const dateWords = (locale: SupportedLocale, date: string) =>
  formatUtcDate(locale, Date.parse(`${date}T00:00:00Z`));

function useDelegationForm(principalId: string | null, identityWallets: Hex[]) {
  const [scope, setScope] = useState<Scope>("identity");
  const [collection, setCollection] = useState(
    SUPPORTED_COLLECTIONS[0]?.contract ?? ""
  );
  const [chosenUseCase, setChosenUseCase] = useState(
    USE_CASES[0]?.use_case ?? 1
  );
  const [delegate, setDelegate] = useState("");
  // The primary address may have no end; every other use case lasts a
  // term, 366 days at most (delegationTerm.ts), and starts at a year.
  const [never, setNever] = useState(true);
  const [date, setDate] = useState(() => termDates(Date.now()).start);
  const nowMs = useChainClock();
  const [allTokens, setAllTokens] = useState(true);
  const [tokenId, setTokenId] = useState("");
  const useIdentity = scope === "identity" && principalId !== null;
  const useCases =
    principalId === null
      ? USE_CASES.filter((item) => item.use_case !== NO_TERM_USE_CASE)
      : USE_CASES;
  // A use case the list no longer offers (its identity read gone) gives way
  // to the first one.
  const useCase = useCases.some((item) => item.use_case === chosenUseCase)
    ? chosenUseCase
    : (useCases[0]?.use_case ?? 1);
  // 0 never expires on the 6529 Network: the primary address only.
  const noTerm = useCase === NO_TERM_USE_CASE;
  // Readers take a primary address only from a record for every collection
  // and all tokens; one for a single collection or token the chain still
  // charges for, and it does nothing. So the primary address holds both.
  const shownCollection = noTerm ? ANY_COLLECTION.contract : collection;
  const shownAllTokens = noTerm || allTokens;
  const primaryOk =
    !noTerm ||
    (useIdentity &&
      identityWallets.includes(delegate.trim().toLowerCase() as Hex));
  const expiry = noTerm && never ? 0n : expiryOfDate(date);
  const dates = termDates(nowMs);
  // The chain refuses any other end in the block, fee charged: stop here.
  const termOk = expiry !== null && termAllowed(useCase, expiry, nowMs);
  const formOk =
    isAddress(delegate.trim()) &&
    primaryOk &&
    (shownAllTokens || DIGITS.test(tokenId.trim()));

  return {
    scope,
    setScope,
    setCollection,
    setChosenUseCase,
    delegate,
    setDelegate,
    never,
    setNever,
    date,
    setDate,
    setAllTokens,
    tokenId,
    setTokenId,
    useCases,
    useCase,
    noTerm,
    shownCollection,
    shownAllTokens,
    expiry,
    dates,
    termOk,
    formOk,
    useIdentity,
  };
}

/**
 * The Delegation Center on the 6529 Network: DELEGATION_SET and
 * DELEGATION_REVOKE with NFTDelegation's collections and use cases, for the
 * connected wallet alone or for its whole identity.
 */
export default function ChainDelegations({
  memesAirdrop = false,
}: Readonly<{ memesAirdrop?: boolean }>) {
  // Links such as /safe-collecting#chain-delegations can arrive before this
  // lazily loaded panel mounts, so it scrolls to itself once it is here.
  useScrollToHashOnMount("chain-delegations");
  return memesAirdrop ? <DeliverySection /> : <DelegationCenter />;
}

function useDelegationIdentity(wallet: Hex | undefined) {
  return useQuery({
    queryKey: [QueryKey.CHAIN_DELEGATIONS, "identity", wallet?.toLowerCase()],
    queryFn: ({ signal }) =>
      chainGateway.getIdentityByWallet(wallet as Hex, signal),
    enabled: !!wallet,
  });
}

function DeliverySection() {
  const locale = useBrowserLocale();
  const { address } = useAccount();
  const wallet = address;
  const ruleVersion = useChainRuleVersionQuery(!!wallet);
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: [QueryKey.CHAIN_DELEGATIONS] });

  const identity = useDelegationIdentity(wallet);

  const account = identity.data;
  let content;
  if (!wallet) {
    content = <p>{t(locale, "chainIdentity.delivery.connect")}</p>;
  } else if (identity.isPending) {
    content = <output>{t(locale, "chainIdentity.loading")}</output>;
  } else if (
    identity.isError ||
    !account?.wallets.some((w) => w.toLowerCase() === wallet.toLowerCase())
  ) {
    content = (
      <>
        <p role="alert">
          {t(
            locale,
            identity.isError
              ? "chainIdentity.readError"
              : "chainIdentity.delivery.connect"
          )}
        </p>
        <Button variant="secondary" size="sm" onClick={refresh}>
          {t(locale, "chainIdentity.retry")}
        </Button>
      </>
    );
  } else {
    content = (
      <MemeDelivery
        key={wallet + account.principalId}
        wallet={wallet}
        identity={account}
      />
    );
  }
  return (
    <ChainRuleVersionContext value={ruleVersion}>
      <ChainSection
        id="chain-delegations"
        heading={t(locale, "chainIdentity.delivery.heading")}
        body={t(locale, "chainIdentity.delivery.body")}
      >
        {content}
      </ChainSection>
    </ChainRuleVersionContext>
  );
}

function DelegationCenter() {
  const locale = useBrowserLocale();
  const config = useConfig();
  const { address } = useAccount();
  const wallet = address;
  const ruleVersion = useChainRuleVersionQuery(!!wallet);
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: [QueryKey.CHAIN_DELEGATIONS] });

  const identity = useDelegationIdentity(wallet);
  const records = useQuery({
    queryKey: [QueryKey.CHAIN_DELEGATIONS, "of-wallet", wallet?.toLowerCase()],
    queryFn: ({ signal }) =>
      chainGateway.getDelegationsOfWallet(wallet as Hex, signal),
    enabled: !!wallet,
  });

  const principalId = identity.data?.principalId ?? null;
  // The chain takes a primary address only for the whole identity, to one
  // of its own wallets; any other it refuses in the block, fee charged
  // (PRIMARY_NOT_BOUND). So it is offered only with an identity, and its
  // delegate is picked from the identity's wallets.
  const identityWallets = (identity.data?.wallets ?? []).map(
    (item) => item.toLowerCase() as Hex
  );
  const {
    scope,
    setScope,
    setCollection,
    setChosenUseCase,
    delegate,
    setDelegate,
    never,
    setNever,
    date,
    setDate,
    setAllTokens,
    tokenId,
    setTokenId,
    useCases,
    useCase,
    noTerm,
    shownCollection,
    shownAllTokens,
    expiry,
    dates,
    termOk,
    formOk,
    useIdentity,
  } = useDelegationForm(principalId, identityWallets);
  // Each move of a followed change re-reads the delegations.
  const followed = { onMove: () => void refresh(), wallet };
  const setAction = useChainAction(() => {
    setDelegate("");
    void refresh();
  }, followed);
  const revokeAction = useChainAction(() => void refresh(), followed);

  if (!wallet) {
    return (
      <ChainSection
        id="chain-delegations"
        heading={t(locale, "chainIdentity.chainDelegations.heading")}
        body={t(locale, "chainIdentity.chainDelegations.connect")}
      />
    );
  }

  // A failed read isn't "no delegations": registering again would pay a
  // fee for a record that may exist, and without the identity a new record
  // would silently be the wallet's alone.
  if (records.isError || identity.isError) {
    return (
      <ChainSection
        id="chain-delegations"
        heading={t(locale, "chainIdentity.chainDelegations.heading")}
        body={t(locale, "chainIdentity.chainDelegations.body")}
      >
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {chainErrorMessage(locale, records.error ?? identity.error) ??
            t(locale, "chainIdentity.readError")}
        </p>
        <div className="tw-mt-3">
          <Button variant="secondary" size="sm" onClick={() => void refresh()}>
            {t(locale, "chainIdentity.retry")}
          </Button>
        </div>
      </ChainSection>
    );
  }

  const register = () => {
    if (
      expiry === null ||
      !termAllowed(useCase, expiry, Date.now()) ||
      !formOk ||
      identity.isPending
    ) {
      return;
    }
    void setAction.prepare(async () => {
      if (noTerm) {
        // Still one of the identity's wallets now, not only when the page
        // read them.
        const bound = await chainGateway.getIdentityByWallet(
          delegate.trim() as Hex
        );
        if (
          principalId === null ||
          bound?.principalId.toLowerCase() !== principalId.toLowerCase()
        ) {
          throw new ChainOperationError(
            "rejected",
            t(locale, "chainIdentity.chainDelegations.primaryNotBound")
          );
        }
      }
      const operation = delegationSet(
        useIdentity ? principalId : null,
        wallet,
        {
          collection: shownCollection as Hex,
          delegate: delegate.trim() as Hex,
          useCase,
          tokenId: shownAllTokens ? null : BigInt(tokenId.trim()),
        },
        expiry
      );
      return {
        draft: await draftOperation(operation.request, operation.primaryType),
        signer: walletSigner(config, wallet),
        payer: useIdentity ? "identity" : "wallet",
      };
    });
  };

  const revoke = (record: ChainDelegationRecord) => {
    const identityRecord = record.scope === "identity";
    // An identity's record is revoked for the identity; this wallet's own
    // record by the wallet itself, from its own account.
    const signerPrincipal = identityRecord ? principalId : null;
    void revokeAction.prepare(async () => {
      const operation = delegationRevoke(signerPrincipal, wallet, {
        scope: identityRecord
          ? DELEGATION_SCOPE.IDENTITY
          : DELEGATION_SCOPE.WALLET,
        holder: record.holder,
        collection: record.collection,
        delegate: record.delegate,
        useCase: record.useCase,
        tokenId: record.allTokens === 1 ? null : BigInt(record.tokenId),
      });
      return {
        draft: await draftOperation(operation.request, operation.primaryType),
        signer: walletSigner(config, wallet),
        payer: signerPrincipal ? "identity" : "wallet",
      };
    });
  };

  const rows = (records.data ?? []).flatMap((group) => group.records);

  const section = (
    <ChainSection
      id="chain-delegations"
      heading={t(locale, "chainIdentity.chainDelegations.heading")}
      body={t(locale, "chainIdentity.chainDelegations.body")}
    >
      {rows.length === 0 ? (
        <p className="tw-m-0 tw-text-sm tw-text-iron-400">
          {records.isPending
            ? t(locale, "chainIdentity.loading")
            : t(locale, "chainIdentity.chainDelegations.none")}
        </p>
      ) : (
        <ul className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0">
          {rows.map((record) => {
            const useCaseLabel =
              nameOfUseCase(record.useCase) ??
              t(locale, "chainIdentity.chainDelegations.unknownUseCase", {
                number: record.useCase,
              });
            return (
              <li
                key={`${record.scope}-${record.holder}-${record.collection}-${record.delegate}-${record.useCase}-${record.tokenId}`}
                className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-px-3 tw-py-2 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between"
              >
                <div className="tw-min-w-0 tw-text-sm tw-text-iron-200">
                  <span className="tw-font-semibold">{useCaseLabel}</span>
                  <span className="tw-text-iron-400">
                    {" · "}
                    {collectionName(record.collection) ??
                      t(
                        locale,
                        "chainIdentity.chainDelegations.unknownCollection",
                        {
                          address: shortHex(record.collection),
                        }
                      )}
                    {" · "}
                    {t(locale, "chainIdentity.chainDelegations.to", {
                      delegate: shortHex(record.delegate),
                    })}
                    {" · "}
                    {t(
                      locale,
                      record.scope === "identity"
                        ? "chainIdentity.chainDelegations.identityRecord"
                        : "chainIdentity.chainDelegations.walletRecord"
                    )}
                    {record.expired &&
                      ` · ${t(locale, "chainIdentity.chainDelegations.expired")}`}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    revokeAction.busy || revokeAction.state.kind === "confirm"
                  }
                  aria-label={t(
                    locale,
                    "chainIdentity.chainDelegations.revokeLabel",
                    {
                      useCase: useCaseLabel,
                      delegate: shortHex(record.delegate),
                    }
                  )}
                  onClick={() => revoke(record)}
                >
                  {t(locale, "chainIdentity.chainDelegations.revoke")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <ChainActionStatus
        state={revokeAction.state}
        onConfirm={() => void revokeAction.confirm()}
        onCancel={revokeAction.cancel}
      />

      <div className="tw-mt-5 tw-grid tw-gap-4 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-4 sm:tw-grid-cols-2">
        {principalId !== null && (
          <fieldset className="tw-m-0 tw-border-0 tw-p-0 sm:tw-col-span-2">
            <legend className={CHAIN_LABEL_CLASS}>
              {t(locale, "chainIdentity.chainDelegations.scope")}
            </legend>
            <div className="tw-flex tw-flex-wrap tw-gap-4 tw-text-sm tw-text-iron-200">
              {(["identity", "wallet"] as const).map((value) => (
                <label key={value} className="tw-flex tw-items-center tw-gap-2">
                  <input
                    type="radio"
                    name="chain-delegation-scope"
                    checked={scope === value}
                    disabled={value === "wallet" && noTerm}
                    onChange={() => setScope(value)}
                  />
                  {t(
                    locale,
                    value === "identity"
                      ? "chainIdentity.chainDelegations.identityScope"
                      : "chainIdentity.chainDelegations.walletScope"
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div>
          <label
            htmlFor="chain-delegation-collection"
            className={CHAIN_LABEL_CLASS}
          >
            {t(locale, "chainIdentity.chainDelegations.collection")}
          </label>
          <select
            id="chain-delegation-collection"
            aria-describedby={
              noTerm ? "chain-delegation-primary-all" : undefined
            }
            className={CHAIN_INPUT_CLASS}
            value={shownCollection}
            disabled={noTerm}
            onChange={(event) => setCollection(event.target.value)}
          >
            {SUPPORTED_COLLECTIONS.map((item) => (
              <option key={item.contract} value={item.contract}>
                {item.title}
              </option>
            ))}
          </select>
          {noTerm && (
            <p id="chain-delegation-primary-all" className={CHAIN_HINT_CLASS}>
              {t(locale, "chainIdentity.chainDelegations.primaryAll")}
            </p>
          )}
        </div>
        <div>
          <label
            htmlFor="chain-delegation-use-case"
            className={CHAIN_LABEL_CLASS}
          >
            {t(locale, "chainIdentity.chainDelegations.useCase")}
          </label>
          <select
            id="chain-delegation-use-case"
            className={CHAIN_INPUT_CLASS}
            value={useCase}
            onChange={(event) => {
              const next = Number(event.target.value);
              setChosenUseCase(next);
              if (next === NO_TERM_USE_CASE) {
                setScope("identity");
                if (
                  !identityWallets.includes(
                    delegate.trim().toLowerCase() as Hex
                  )
                ) {
                  setDelegate("");
                }
              }
            }}
          >
            {useCases.map((item) => (
              <option key={item.use_case} value={item.use_case}>
                {item.display}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:tw-col-span-2">
          <label
            htmlFor="chain-delegation-delegate"
            className={CHAIN_LABEL_CLASS}
          >
            {t(locale, "chainIdentity.chainDelegations.delegate")}
          </label>
          {noTerm ? (
            <>
              <select
                id="chain-delegation-delegate"
                aria-describedby="chain-delegation-primary"
                className={`${CHAIN_INPUT_CLASS} tw-font-mono`}
                value={delegate.trim().toLowerCase()}
                onChange={(event) => setDelegate(event.target.value)}
              >
                <option value="">
                  {t(locale, "chainIdentity.chainDelegations.primaryChoose")}
                </option>
                {identityWallets.map((item) => (
                  <option key={item} value={item}>
                    {item === wallet.toLowerCase()
                      ? t(
                          locale,
                          "chainIdentity.chainDelegations.primaryThisWallet",
                          { wallet: item }
                        )
                      : item}
                  </option>
                ))}
              </select>
              <p id="chain-delegation-primary" className={CHAIN_HINT_CLASS}>
                {t(locale, "chainIdentity.chainDelegations.primaryHint")}
              </p>
            </>
          ) : (
            <input
              id="chain-delegation-delegate"
              className={`${CHAIN_INPUT_CLASS} tw-font-mono`}
              value={delegate}
              placeholder={t(locale, "chainIdentity.addressPlaceholder")}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setDelegate(event.target.value)}
            />
          )}
        </div>
        <fieldset className="tw-m-0 tw-border-0 tw-p-0">
          <legend className={CHAIN_LABEL_CLASS}>
            {t(locale, "chainIdentity.chainDelegations.expiry")}
          </legend>
          {noTerm && (
            <div className="tw-mb-2 tw-flex tw-flex-wrap tw-gap-4 tw-text-sm tw-text-iron-200">
              <label className="tw-flex tw-items-center tw-gap-2">
                <input
                  type="radio"
                  name="chain-delegation-expiry"
                  checked={never}
                  onChange={() => setNever(true)}
                />
                {t(locale, "chainIdentity.chainDelegations.never")}
              </label>
              <label className="tw-flex tw-items-center tw-gap-2">
                <input
                  type="radio"
                  name="chain-delegation-expiry"
                  checked={!never}
                  onChange={() => setNever(false)}
                />
                {t(locale, "chainIdentity.chainDelegations.onDate")}
              </label>
            </div>
          )}
          {!(noTerm && never) && (
            <>
              <input
                type="date"
                aria-label={t(locale, "chainIdentity.chainDelegations.date")}
                aria-describedby={noTerm ? undefined : "chain-delegation-term"}
                aria-invalid={!termOk}
                className={CHAIN_INPUT_CLASS}
                min={dates.first}
                max={noTerm ? undefined : dates.last}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
              {!noTerm && (
                <p
                  id="chain-delegation-term"
                  className={termOk ? CHAIN_HINT_CLASS : TERM_STOP_CLASS}
                >
                  {t(
                    locale,
                    termOk
                      ? "chainIdentity.chainDelegations.termHint"
                      : "chainIdentity.chainDelegations.termStop",
                    {
                      first: dateWords(locale, dates.first),
                      last: dateWords(locale, dates.last),
                    }
                  )}
                </p>
              )}
            </>
          )}
        </fieldset>
        <fieldset className="tw-m-0 tw-border-0 tw-p-0">
          <legend className={CHAIN_LABEL_CLASS}>
            {t(locale, "chainIdentity.chainDelegations.tokens")}
          </legend>
          <div className="tw-flex tw-flex-wrap tw-gap-4 tw-text-sm tw-text-iron-200">
            <label className="tw-flex tw-items-center tw-gap-2">
              <input
                type="radio"
                name="chain-delegation-tokens"
                checked={shownAllTokens}
                onChange={() => setAllTokens(true)}
              />
              {t(locale, "chainIdentity.chainDelegations.allTokens")}
            </label>
            <label className="tw-flex tw-items-center tw-gap-2">
              <input
                type="radio"
                name="chain-delegation-tokens"
                checked={!shownAllTokens}
                disabled={noTerm}
                onChange={() => setAllTokens(false)}
              />
              {t(locale, "chainIdentity.chainDelegations.oneToken")}
            </label>
          </div>
          {!shownAllTokens && (
            <input
              inputMode="numeric"
              aria-label={t(locale, "chainIdentity.chainDelegations.tokenId")}
              className={`${CHAIN_INPUT_CLASS} tw-mt-2`}
              value={tokenId}
              onChange={(event) => setTokenId(event.target.value)}
            />
          )}
        </fieldset>
      </div>
      <div className="tw-mt-4">
        <Button
          variant="primary"
          size="md"
          disabled={
            !formOk ||
            !termOk ||
            identity.isPending ||
            setAction.busy ||
            setAction.state.kind === "confirm"
          }
          onClick={register}
        >
          {t(locale, "chainIdentity.chainDelegations.set")}
        </Button>
        {delegate !== "" && (!formOk || (noTerm && !termOk)) && (
          <p className={CHAIN_HINT_CLASS}>
            {t(locale, "chainIdentity.chainDelegations.invalid")}
          </p>
        )}
      </div>
      <ChainActionStatus
        state={setAction.state}
        onConfirm={() => void setAction.confirm()}
        onCancel={setAction.cancel}
      />
    </ChainSection>
  );
  // Fee lines follow the chain's rule version.
  return (
    <ChainRuleVersionContext value={ruleVersion}>
      {section}
    </ChainRuleVersionContext>
  );
}
