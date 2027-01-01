"use client";
import { useSearchParams } from "next/navigation";
import {
  deliveryKey,
  deliveryProfile,
} from "@/lib/chain-identity/deliveryProfile";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Suspense, useState, useRef, useLayoutEffect } from "react";
import { isAddress, zeroAddress, type Hex } from "viem";
import { useConfig } from "wagmi";
import {
  AIRDROPS_USE_CASE,
  MEMES_COLLECTION,
} from "@/components/delegation/delegation-constants";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { AirdropAddressResult } from "@/components/user/subscriptions/UserPageSubscriptionsAirdropAddress";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDate } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  expiryOfDate,
  termAllowed,
  termDates,
} from "@/lib/chain-identity/delegationTerm";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { delegationSet } from "@/lib/chain-identity/identityOps";
import {
  ChainOperationError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import { commonApiFetch } from "@/services/api/common-api";
import ChainActionStatus from "./ChainActionStatus";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
} from "./chainIdentityUi";
import { useChainAction } from "./useChainAction";
import { useChainClock } from "./useChainClock";

const airdropCase = AIRDROPS_USE_CASE.use_case;

function profileKey(identity: ChainIdentity) {
  return deliveryKey(identity.wallets);
}

function Address({
  label,
  address,
}: {
  readonly label: string;
  readonly address: string;
}) {
  return (
    <div className="tw-min-w-0">
      <div className={CHAIN_LABEL_CLASS}>{label}</div>
      <bdi
        dir="ltr"
        className="tw-block tw-break-all tw-font-mono tw-text-sm tw-text-iron-100"
      >
        {address}
      </bdi>
    </div>
  );
}

interface DeliveryProps {
  readonly wallet: Hex;
  readonly identity: ChainIdentity;
}

export default function MemeDelivery(props: DeliveryProps) {
  const locale = useBrowserLocale();
  return (
    <Suspense
      fallback={<output>{t(locale, "chainIdentity.delivery.loading")}</output>}
    >
      <ProfileDelivery {...props} />
    </Suspense>
  );
}

function ProfileDelivery({ wallet, identity }: DeliveryProps) {
  const locale = useBrowserLocale();
  const targets = useSearchParams().getAll("delivery_for");
  if (
    targets.length &&
    (targets.length !== 1 ||
      targets[0] !== deliveryProfile(profileKey(identity)))
  ) {
    return (
      <p role="alert">{t(locale, "chainIdentity.delivery.wrongProfile")}</p>
    );
  }
  return (
    <DeliveryForm
      key={profileKey(identity)}
      wallet={wallet}
      identity={identity}
    />
  );
}

function DeliveryForm({ wallet, identity }: DeliveryProps) {
  const locale = useBrowserLocale();
  const config = useConfig();
  const client = useQueryClient();
  const key = profileKey(identity);
  const [input, setInput] = useState("");
  const [showError, setShowError] = useState(false);
  const [date, setDate] = useState(() => termDates(Date.now()).start);
  const now = useChainClock();
  const dates = termDates(now);
  const expiry = expiryOfDate(date);
  const validDate = expiry !== null && termAllowed(airdropCase, expiry, now);
  const entered = input.trim();
  const address =
    isAddress(entered) && entered !== zeroAddress ? entered : null;
  const invalid = showError && entered !== "" && !address;
  const refresh = () =>
    void client.invalidateQueries({ queryKey: [QueryKey.CHAIN_DELEGATIONS] });
  const action = useChainAction(refresh, { wallet, onMove: refresh });
  const final = action.state.kind === "done" && action.state.final;
  const locked =
    action.busy ||
    action.state.kind === "confirm" ||
    action.state.kind === "done" ||
    action.state.kind === "unkept" ||
    action.state.kind === "unfollowed";
  const receiveInput = useRef<HTMLTextAreaElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const actionPanel = useRef<HTMLDivElement>(null);
  const statusPanel = useRef<HTMLDivElement>(null);
  const returnToReview = useRef(false);
  useLayoutEffect(() => {
    if (returnToReview.current && !locked) {
      returnToReview.current = false;
      if (input === "") {
        receiveInput.current?.focus();
      } else if (reviewButton.current?.disabled) {
        statusPanel.current?.focus();
      } else {
        reviewButton.current?.focus();
      }
    } else if (final && document.activeElement === actionPanel.current) {
      statusPanel.current?.focus();
    }
  }, [locked, final, input]);

  function editAgain() {
    // Starting over after a confirmed change should not offer the same
    // paid request again. Cancelling a review keeps the draft editable.
    if (final) setInput("");
    returnToReview.current = true;
    action.cancel();
  }

  // Check for a lagging mirror after finality. Limit automatic polling to 20
  // follow-ups. A collector can still refresh manually or refocus the tab.
  const delivery = useQuery({
    queryKey: [
      QueryKey.CHAIN_DELEGATIONS,
      "meme-delivery",
      key,
      final ? address : null,
    ],
    queryFn: ({ signal }) =>
      commonApiFetch<AirdropAddressResult>({
        endpoint: `subscriptions/consolidation/${key}/airdrop-address`,
        signal,
        cache: "no-store",
      }),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: "always",
    refetchInterval: (query) =>
      final &&
      query.state.dataUpdateCount + query.state.errorUpdateCount <= 20 &&
      (query.state.data?.airdrop_address?.address ?? "").toLowerCase() !==
        address?.toLowerCase()
        ? 15000
        : false,
  });
  const current = delivery.data?.airdrop_address?.address;
  const matches =
    address !== null && current?.toLowerCase() === address.toLowerCase();

  function review() {
    if (!address || !validDate || locked || !delivery.isSuccess) return;
    actionPanel.current?.focus();
    void action.prepare(async () => {
      const bound = (await chainGateway.getIdentityByWalletFinalized(wallet))
        ?.data;
      if (
        bound?.principalId !== identity.principalId ||
        profileKey(bound) !== key
      ) {
        throw new ChainOperationError(
          "stated",
          t(locale, "chainIdentity.delivery.changed")
        );
      }
      const operation = delegationSet(
        identity.principalId,
        wallet,
        {
          collection: MEMES_COLLECTION.contract as Hex,
          delegate: address,
          useCase: airdropCase,
          tokenId: null,
        },
        expiry
      );
      return {
        draft: await draftOperation(operation.request, operation.primaryType),
        signer: walletSigner(config, wallet),
        payer: "identity",
      };
    });
  }

  return (
    <div className="tw-max-w-2xl tw-space-y-5 [overflow-wrap:anywhere]">
      <Address
        label={t(locale, "chainIdentity.delivery.wallet")}
        address={wallet}
      />
      <div
        ref={statusPanel}
        tabIndex={-1}
        aria-live="polite"
        className="tw-rounded-lg focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      >
        {delivery.isError && (
          <p>
            {t(
              locale,
              final
                ? "chainIdentity.delivery.unverified"
                : "chainIdentity.delivery.error"
            )}
          </p>
        )}
        {delivery.isPending && (
          <p>{t(locale, "chainIdentity.delivery.loading")}</p>
        )}
        {delivery.isSuccess && (
          <Address
            label={t(locale, "chainIdentity.delivery.current")}
            address={current ?? t(locale, "chainIdentity.delivery.empty")}
          />
        )}
        {final && delivery.isSuccess && (
          <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-200">
            {t(
              locale,
              matches
                ? "chainIdentity.delivery.active"
                : "chainIdentity.delivery.pending"
            )}
          </p>
        )}
      </div>
      {(delivery.isError || final) && (
        <Button
          variant="secondary"
          size="sm"
          disabled={delivery.isFetching}
          onClick={() => {
            statusPanel.current?.focus();
            void delivery.refetch();
          }}
        >
          {t(locale, "chainIdentity.delivery.refresh")}
        </Button>
      )}
      <div>
        <label className={CHAIN_LABEL_CLASS} htmlFor="memes-receive">
          {t(locale, "chainIdentity.delivery.receive")}
        </label>
        <textarea
          ref={receiveInput}
          rows={2}
          id="memes-receive"
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          className={`${CHAIN_INPUT_CLASS} tw-resize-y tw-break-all tw-font-mono`}
          value={input}
          placeholder={t(locale, "chainIdentity.addressPlaceholder")}
          onChange={(e) => {
            setInput(e.target.value);
            setShowError(false);
          }}
          onBlur={() => setShowError(true)}
          readOnly={locked}
          aria-invalid={invalid}
          aria-describedby={
            invalid
              ? "memes-address-error memes-address-help"
              : "memes-address-help"
          }
        />
        <div aria-live="polite">
          {invalid && (
            <p
              id="memes-address-error"
              className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-error"
            >
              {t(locale, "chainIdentity.delivery.invalid")}
            </p>
          )}
        </div>
        <p id="memes-address-help" className={CHAIN_HINT_CLASS}>
          {t(
            locale,
            matches && !locked
              ? "chainIdentity.delivery.same"
              : "chainIdentity.delivery.hint"
          )}
        </p>
      </div>
      <div>
        <label className={CHAIN_LABEL_CLASS} htmlFor="memes-end">
          {t(locale, "chainIdentity.chainDelegations.date")}
        </label>
        <input
          id="memes-end"
          className={`${CHAIN_INPUT_CLASS} [color-scheme:dark]`}
          type="date"
          min={dates.first}
          max={dates.last}
          value={date}
          readOnly={locked}
          onChange={(e) => setDate(e.target.value)}
          aria-invalid={!validDate}
          aria-describedby="memes-end-help"
        />
        <p id="memes-end-help" className={CHAIN_HINT_CLASS}>
          {validDate
            ? t(locale, "chainIdentity.delivery.end")
            : t(locale, "chainIdentity.chainDelegations.termStop", {
                first: formatUtcDate(locale, Date.parse(dates.first)),
                last: formatUtcDate(locale, Date.parse(dates.last)),
              })}
        </p>
      </div>
      {!locked && (
        <Button
          variant="primary"
          size="md"
          disabled={!address || !validDate || !delivery.isSuccess}
          ref={reviewButton}
          onClick={review}
        >
          {t(
            locale,
            matches
              ? "chainIdentity.delivery.renew"
              : "chainIdentity.delivery.review"
          )}
        </Button>
      )}
      <div
        ref={actionPanel}
        tabIndex={-1}
        className="tw-rounded-lg focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      >
        {final && (
          <Button variant="secondary" size="md" onClick={editAgain}>
            {t(locale, "subscriptions.airdrop.change")}
          </Button>
        )}
        {!final && (
          <ChainActionStatus
            state={action.state}
            onCancel={editAgain}
            onConfirm={() => {
              actionPanel.current?.focus();
              void action.confirm();
            }}
            note={t(locale, "chainIdentity.delivery.confirm", {
              address: entered,
            })}
          />
        )}
      </div>
    </div>
  );
}
