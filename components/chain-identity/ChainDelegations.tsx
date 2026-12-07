"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { isAddress, type Hex } from "viem";
import { useAccount, useConfig } from "wagmi";
import {
  DELEGATION_USE_CASES,
  PRIMARY_ADDRESS_USE_CASE,
  SUB_DELEGATION_USE_CASE,
  SUPPORTED_COLLECTIONS,
} from "@/components/delegation/delegation-constants";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useScrollToHashOnMount } from "@/hooks/useScrollToHashOnMount";
import { formatDate } from "@/i18n/format";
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
  ChainOperationError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import ChainActionStatus from "./ChainActionStatus";
import {
  ChainRuleVersionContext,
  useChainRuleVersionQuery,
} from "./chainRuleVersion";
import { chainErrorMessage } from "./chainErrorMessage";
import {
  delegationDateBounds,
  delegationExpiryOk,
  delegationNeedsTerm,
  draftDeadlineMs,
  expiryFromDate,
} from "./delegationTerm";
import {
  CHAIN_HINT_CLASS,
  CHAIN_HINT_ERROR_CLASS,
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

type Scope = "identity" | "wallet";

const nameOfUseCase = (number: number): string | null =>
  USE_CASES.find((item) => item.use_case === number)?.display ?? null;

const collectionName = (address: string): string | null =>
  SUPPORTED_COLLECTIONS.find(
    (item) => item.contract.toLowerCase() === address.toLowerCase()
  )?.title ?? null;

/** This site's refusal of an end date the 6529 Network would refuse. */
const termRefusal = () =>
  new ChainOperationError(
    "rejected",
    "That end date is outside the 6529 Network's term. Nothing was signed.",
    "DELEGATION_TERM"
  );

/**
 * The Delegation Center on the 6529 Network: DELEGATION_SET and
 * DELEGATION_REVOKE with NFTDelegation's collections and use cases, for the
 * connected wallet alone or for its whole identity.
 */
export default function ChainDelegations() {
  const locale = useBrowserLocale();
  // Links such as /safe-collecting#chain-delegations can arrive before this
  // lazily loaded panel mounts, so it scrolls to itself once it is here.
  useScrollToHashOnMount("chain-delegations");
  const config = useConfig();
  const { address } = useAccount();
  const wallet = address;
  const nowMs = useChainClock();
  const dateRangeId = useId();
  const ruleVersion = useChainRuleVersionQuery(!!wallet);
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: [QueryKey.CHAIN_DELEGATIONS] });

  const identity = useQuery({
    queryKey: [QueryKey.CHAIN_DELEGATIONS, "identity", wallet?.toLowerCase()],
    queryFn: ({ signal }) =>
      chainGateway.getIdentityByWallet(wallet as Hex, signal),
    enabled: !!wallet,
  });
  const records = useQuery({
    queryKey: [QueryKey.CHAIN_DELEGATIONS, "of-wallet", wallet?.toLowerCase()],
    queryFn: ({ signal }) =>
      chainGateway.getDelegationsOfWallet(wallet as Hex, signal),
    enabled: !!wallet,
  });

  const [scope, setScope] = useState<Scope>("identity");
  const [collection, setCollection] = useState(
    SUPPORTED_COLLECTIONS[0]?.contract ?? ""
  );
  const [useCase, setUseCase] = useState(USE_CASES[0]?.use_case ?? 1);
  const [delegate, setDelegate] = useState("");
  const [never, setNever] = useState(true);
  const [date, setDate] = useState("");
  const [allTokens, setAllTokens] = useState(true);
  const [tokenId, setTokenId] = useState("");
  // Each move of a followed change re-reads the delegations.
  const followed = { onMove: () => void refresh(), wallet };
  const setAction = useChainAction(() => {
    setDelegate("");
    void refresh();
  }, followed);
  const revokeAction = useChainAction(() => void refresh(), followed);

  const principalId = identity.data?.principalId ?? null;
  const useIdentity = scope === "identity" && principalId !== null;
  // Expiry 0 is "never", which the 6529 Network takes for Primary Address
  // (997) alone: every other use case needs an end date within its term, so
  // a "never" picked before the use case changed is not sent.
  const termNeeded = delegationNeedsTerm(useCase);
  const neverChosen = never && !termNeeded;
  const expiry = neverChosen ? 0n : expiryFromDate(date);
  const dateBounds = delegationDateBounds(nowMs);
  const expiryOk =
    expiry !== null && delegationExpiryOk(useCase, expiry, nowMs);
  // A date typed outside the bounds: the field says so, and its range hint
  // says so in words too, with the days to pick.
  const dateInvalid = !neverChosen && date !== "" && !expiryOk;
  const formOk =
    isAddress(delegate.trim()) &&
    expiryOk &&
    (allTokens || DIGITS.test(tokenId.trim()));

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
    if (expiry === null || !formOk || identity.isPending) {
      return;
    }
    void setAction.prepare(async () => {
      // Checked again with the time now, as a page left open can hold a date
      // that no longer fits, and on the draft: the change can run until its
      // expiresAt.
      if (!delegationExpiryOk(useCase, expiry, Date.now())) {
        throw termRefusal();
      }
      const operation = delegationSet(
        useIdentity ? principalId : null,
        wallet,
        {
          collection: collection as Hex,
          delegate: delegate.trim() as Hex,
          useCase,
          tokenId: allTokens ? null : BigInt(tokenId.trim()),
        },
        expiry
      );
      const draft = await draftOperation(
        operation.request,
        operation.primaryType
      );
      if (
        !delegationExpiryOk(useCase, expiry, Date.now(), draftDeadlineMs(draft))
      ) {
        throw termRefusal();
      }
      return {
        draft,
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
            className={CHAIN_INPUT_CLASS}
            value={collection}
            onChange={(event) => setCollection(event.target.value)}
          >
            {SUPPORTED_COLLECTIONS.map((item) => (
              <option key={item.contract} value={item.contract}>
                {item.title}
              </option>
            ))}
          </select>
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
            onChange={(event) => setUseCase(Number(event.target.value))}
          >
            {USE_CASES.map((item) => (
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
          <input
            id="chain-delegation-delegate"
            className={`${CHAIN_INPUT_CLASS} tw-font-mono`}
            value={delegate}
            placeholder={t(locale, "chainIdentity.addressPlaceholder")}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setDelegate(event.target.value)}
          />
        </div>
        <fieldset className="tw-m-0 tw-border-0 tw-p-0">
          <legend className={CHAIN_LABEL_CLASS}>
            {t(locale, "chainIdentity.chainDelegations.expiry")}
          </legend>
          {!termNeeded && (
            <div className="tw-flex tw-flex-wrap tw-gap-4 tw-text-sm tw-text-iron-200">
              <label className="tw-flex tw-items-center tw-gap-2">
                <input
                  type="radio"
                  name="chain-delegation-expiry"
                  checked={neverChosen}
                  onChange={() => setNever(true)}
                />
                {t(locale, "chainIdentity.chainDelegations.never")}
              </label>
              <label className="tw-flex tw-items-center tw-gap-2">
                <input
                  type="radio"
                  name="chain-delegation-expiry"
                  checked={!neverChosen}
                  onChange={() => setNever(false)}
                />
                {t(locale, "chainIdentity.chainDelegations.onDate")}
              </label>
            </div>
          )}
          {!neverChosen && (
            <>
              <input
                type="date"
                aria-label={t(locale, "chainIdentity.chainDelegations.date")}
                aria-describedby={dateRangeId}
                aria-invalid={dateInvalid || undefined}
                className={
                  termNeeded
                    ? CHAIN_INPUT_CLASS
                    : `${CHAIN_INPUT_CLASS} tw-mt-2`
                }
                min={dateBounds.min}
                max={dateBounds.max}
                value={date}
                onChange={(event) => {
                  // Typing a date chooses "On a date", so a switch to Primary
                  // Address keeps the date the person typed.
                  setNever(false);
                  setDate(event.target.value);
                }}
              />
              <p
                id={dateRangeId}
                className={
                  dateInvalid ? CHAIN_HINT_ERROR_CLASS : CHAIN_HINT_CLASS
                }
              >
                {t(
                  locale,
                  dateInvalid
                    ? "chainIdentity.chainDelegations.dateOutOfRange"
                    : "chainIdentity.chainDelegations.dateRange",
                  {
                    from: formatDate(locale, dateBounds.min),
                    to: formatDate(locale, dateBounds.max),
                  }
                )}
              </p>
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
                checked={allTokens}
                onChange={() => setAllTokens(true)}
              />
              {t(locale, "chainIdentity.chainDelegations.allTokens")}
            </label>
            <label className="tw-flex tw-items-center tw-gap-2">
              <input
                type="radio"
                name="chain-delegation-tokens"
                checked={!allTokens}
                onChange={() => setAllTokens(false)}
              />
              {t(locale, "chainIdentity.chainDelegations.oneToken")}
            </label>
          </div>
          {!allTokens && (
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
            identity.isPending ||
            setAction.busy ||
            setAction.state.kind === "confirm"
          }
          onClick={register}
        >
          {t(locale, "chainIdentity.chainDelegations.set")}
        </Button>
        {delegate !== "" && !formOk && (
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
