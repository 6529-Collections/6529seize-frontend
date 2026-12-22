"use client";

import { useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { requestDrip, type DripOutcome } from "@/lib/chain-identity/drip";
import { identityHoldsMoney } from "@/lib/chain-identity/feePayer";
import { fundIdentity } from "@/lib/chain-identity/identityOps";
import {
  ChainOperationError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import { fake6529Input, formatFake6529, parseFake6529 } from "./chainAmount";
import ChainActionStatus from "./ChainActionStatus";
import { chainErrorMessage } from "./chainErrorMessage";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  WALLET_TOOL_BUTTON_CLASS,
  ChainSection,
} from "./chainIdentityUi";
import { useChainAction, type ChainActionState } from "./useChainAction";

const IDLE: ChainActionState = { kind: "idle" };

const EMPTY_NOTICE_CLASS =
  "tw-mb-4 tw-mt-0 tw-max-w-3xl tw-rounded-lg tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/5 tw-px-3 tw-py-2 tw-text-sm tw-leading-6 tw-text-iron-100";

const DRIP_COPY: Record<DripOutcome["kind"], MessageKey> = {
  sent: "chainIdentity.fees.dripSent",
  already: "chainIdentity.fees.dripAlready",
  limited: "chainIdentity.fees.dripLimited",
  unavailable: "chainIdentity.fees.dripUnavailable",
};

/**
 * The drip, and, while the chain keeps money on identities, moving
 * $fake6529 from the wallet to its identity. Once identities hold no money
 * the chain refuses that move, and changes are paid by what is left on the
 * identity when it covers the whole fee, otherwise by the signing wallet.
 */
export default function ChainIdentityFees({
  wallet,
  config,
  principalId,
  currencyAsset,
  walletBalance,
  identityBalance,
  walletTools = false,
  ruleVersion,
  onChanged,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly principalId: Hex | null;
  readonly currencyAsset: Hex | null;
  readonly walletBalance: bigint | null;
  readonly identityBalance: bigint | null;
  readonly walletTools?: boolean;
  /** The chain's rule version; null while unknown hides the move. */
  readonly ruleVersion: number | null;
  readonly onChanged: () => void;
}) {
  const locale = useBrowserLocale();
  const holdsMoney = identityHoldsMoney(ruleVersion);
  const nothingToPay =
    walletBalance === 0n &&
    (identityBalance === null || identityBalance === 0n);
  const [dripping, setDripping] = useState(false);
  const [dripMessage, setDripMessage] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const move = useChainAction(
    () => {
      setAmount("");
      onChanged();
    },
    { onMove: onChanged, wallet }
  );
  const parsed = parseFake6529(amount);
  const moveOffered = holdsMoney === true && principalId !== null;
  // If the rules change mid-way, a move already sent keeps its outcome in
  // view; one still waiting to be confirmed is dropped, since the chain now
  // refuses it.
  const moveState: ChainActionState =
    moveOffered || move.state.kind !== "confirm" ? move.state : IDLE;
  const showMove = moveOffered || moveState.kind !== "idle";
  const [moveNote, setMoveNote] = useState<string | undefined>(undefined);
  const amountOk =
    parsed !== null &&
    parsed > 0n &&
    (walletBalance === null || parsed <= walletBalance);

  const drip = async () => {
    setDripping(true);
    setDripMessage(null);
    try {
      const outcome = await requestDrip(config, wallet);
      setDripMessage(t(locale, DRIP_COPY[outcome.kind]));
      if (outcome.kind === "sent") {
        globalThis.setTimeout(onChanged, 15_000);
      }
    } catch (error) {
      setDripMessage(
        chainErrorMessage(locale, error) ??
          t(locale, "chainIdentity.action.declined")
      );
    } finally {
      setDripping(false);
    }
  };

  // The wallet pays the move's fee too, so the fee is held back from it.
  const startMove = () => {
    if (!amountOk || principalId === null || currencyAsset === null) {
      return;
    }
    setMoveNote(undefined);
    const draftMove = (value: bigint) => {
      const operation = fundIdentity(wallet, principalId, currencyAsset, value);
      return draftOperation(operation.request, operation.primaryType);
    };
    void move.prepare(async () => {
      let value = parsed;
      let draft = await draftMove(value);
      const fits = (fee: string) =>
        walletBalance === null || value + BigInt(fee) <= walletBalance;
      if (!fits(draft.fee.maxFee) && walletBalance !== null) {
        value = walletBalance - BigInt(draft.fee.maxFee);
        if (value <= 0n) {
          throw new ChainOperationError(
            "stated",
            t(locale, "chainIdentity.fees.moveNoRoom")
          );
        }
        draft = await draftMove(value);
        if (!fits(draft.fee.maxFee)) {
          throw new ChainOperationError(
            "stated",
            t(locale, "chainIdentity.fees.moveNoRoom")
          );
        }
        setMoveNote(
          t(locale, "chainIdentity.fees.moveAdjusted", {
            amount: formatFake6529(locale, value),
          })
        );
      }
      return {
        draft,
        signer: walletSigner(config, wallet),
        payer: "wallet",
      };
    });
  };

  const heading = t(locale, "chainIdentity.fees.heading");
  const body = t(locale, "chainIdentity.fees.body");
  const dripButton = (
    <Button
      variant="secondary"
      size={walletTools ? "sm" : "md"}
      className={walletTools ? WALLET_TOOL_BUTTON_CLASS : undefined}
      disabled={dripping}
      onClick={() => void drip()}
    >
      {t(locale, "chainIdentity.fees.drip")}
    </Button>
  );
  const content = (
    <>
      {holdsMoney === true &&
        principalId !== null &&
        identityBalance === 0n && (
          <p className={EMPTY_NOTICE_CLASS}>
            {t(locale, "chainIdentity.fees.empty")}
          </p>
        )}
      {holdsMoney === false && nothingToPay && (
        <p className={EMPTY_NOTICE_CLASS}>
          {t(locale, "chainIdentity.fees.emptyWallet")}
        </p>
      )}
      {walletTools ? (
        <div className="tw-grid tw-grid-cols-1 tw-gap-3 @lg/tools:tw-grid-cols-[minmax(0,1fr)_auto] @lg/tools:tw-items-center @lg/tools:tw-gap-x-8">
          <div className="tw-min-w-0">
            <h3
              id="chain-identity-fees-heading"
              tabIndex={-1}
              className="tw-m-0 tw-text-sm tw-font-medium tw-text-iron-100"
            >
              {heading}
            </h3>
            <p className="tw-mb-0 tw-mt-0.5 tw-max-w-[72ch] tw-text-pretty tw-text-xxs tw-text-iron-400">
              {body}
            </p>
          </div>
          {dripButton}
        </div>
      ) : (
        dripButton
      )}
      {dripMessage && (
        <p
          role="status"
          className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300"
        >
          {dripMessage}
        </p>
      )}
      {showMove && (
        <div className="tw-mt-5 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-4">
          {moveOffered && (
            <>
              <p className="tw-mb-3 tw-mt-0 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300">
                {t(locale, "chainIdentity.fees.moveBody")}
              </p>
              <label
                htmlFor="chain-identity-move-amount"
                className={CHAIN_LABEL_CLASS}
              >
                {t(locale, "chainIdentity.fees.moveAmount")}
              </label>
              <div className="tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-items-center">
                <input
                  id="chain-identity-move-amount"
                  className={`${CHAIN_INPUT_CLASS} sm:tw-max-w-[12rem]`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  disabled={move.busy}
                  aria-invalid={amount !== "" && !amountOk}
                  aria-describedby="chain-identity-move-hint"
                  onChange={(event) => setAmount(event.target.value)}
                />
                {walletBalance !== null && walletBalance > 0n && (
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={move.busy || move.state.kind === "confirm"}
                    onClick={() => setAmount(fake6529Input(walletBalance))}
                  >
                    {t(locale, "chainIdentity.fees.moveAll")}
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="md"
                  disabled={
                    !amountOk || move.busy || move.state.kind === "confirm"
                  }
                  onClick={startMove}
                >
                  {t(locale, "chainIdentity.fees.moveAction")}
                </Button>
              </div>
              {amount !== "" && !amountOk && (
                <p id="chain-identity-move-hint" className={CHAIN_HINT_CLASS}>
                  {t(locale, "chainIdentity.fees.moveInvalid")}
                </p>
              )}
            </>
          )}
          <ChainActionStatus
            state={moveState}
            note={moveNote}
            onConfirm={() => void move.confirm()}
            onCancel={move.cancel}
          />
        </div>
      )}
    </>
  );
  return walletTools ? (
    <section
      id="chain-identity-fees"
      aria-labelledby="chain-identity-fees-heading"
      className="tw-scroll-mt-24 tw-border-0 tw-py-4"
    >
      {content}
    </section>
  ) : (
    <ChainSection id="chain-identity-fees" heading={heading} body={body}>
      {content}
    </ChainSection>
  );
}
