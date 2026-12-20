"use client";
import { t as translateUi } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/nextgen-gallery";
import "@/i18n/namespaces/nextgen-actions";

import DesktopWalletTransactionGate from "@/components/desktop/DesktopWalletTransactionGate";
import { isWalletConnectionResolving } from "@/components/auth/authResolution";
import AuthLoadingPlaceholder from "@/components/auth/AuthLoadingPlaceholder";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import NextGenContractWriteStatus from "@/components/nextGen/NextGenContractWriteStatus";
import NextGenLoadError from "@/components/nextGen/NextGenLoadError";
import Button from "@/components/utils/button/Button";
import {
  NEXTGEN_CHAIN_ID,
  NEXTGEN_CORE,
  NEXTGEN_MINTER,
} from "@/components/nextGen/nextgen_contracts";
import type {
  CollectionWithMerkle,
  TokensPerAddress,
} from "@/components/nextGen/nextgen_entities";
import type { ApiNextgenBurnProofResponse } from "@/generated/models/ApiNextgenBurnProofResponse";
import { Status } from "@/components/nextGen/nextgen_entities";
import {
  getStatusFromDates,
  useMintSharedState,
} from "@/components/nextGen/nextgen_helpers";
import { apiUrl } from "@/services/api/api-endpoints";
import type { NextGenCollection } from "@/entities/INextgen";
import { areEqualAddresses, getNetworkName } from "@/helpers/Helpers";
import { fetchOwnerNfts } from "@/hooks/useAlchemyNftQueries";
import { fetchUrl } from "@/services/6529api";
import type { OwnerNft } from "@/services/alchemy/types";
import { useEffect, useState } from "react";
import { useChainId, useWriteContract } from "wagmi";
import { Spinner } from "./NextGenMint";
import {
  MINT_SELECT_CLASSNAME,
  MintInfoTooltip,
  NextGenMintErrors,
  NextGenMintingFor,
} from "./NextGenMintShared";

interface Props {
  collection: NextGenCollection;
  collection_merkle: CollectionWithMerkle;
  available_supply: number;
  mint_price: bigint;
  mint_counts: TokensPerAddress;
  delegators: string[];
  mintForAddress: (mintForAddress: string) => void;
  fetchingMintCounts: boolean;
  refreshMintCounts: () => void;
}

export default function NextGenMintBurnWidget(props: Readonly<Props>) {
  const locale = useBrowserLocale();

  const account = useSeizeConnectContext();
  const chainId = useChainId();
  const { seizeConnect } = useSeizeConnectContext();

  const alStatus = getStatusFromDates(
    props.collection.allowlist_start,
    props.collection.allowlist_end
  );

  const publicStatus = getStatusFromDates(
    props.collection.public_start,
    props.collection.public_end
  );

  const {
    burnProofResponse,
    setBurnProofResponse,
    mintForAddress,
    setMintForAddress,
    tokenId,
    setTokenId,
    salt,
    isMinting,
    setIsMinting,
    fetchingProofs,
    setFetchingProofs,
    errors,
    setErrors,
  } = useMintSharedState();

  const [burnProofFailedFor, setBurnProofFailedFor] = useState<string>();
  const burnProofFailed =
    !fetchingProofs && tokenId !== "" && burnProofFailedFor === tokenId;

  const [tokensOwnedForBurnAddressLoaded, setTokensOwnedForBurnAddressLoaded] =
    useState(false);
  const [tokensOwnedForBurnAddress, setTokensOwnedForBurnAddress] = useState<
    OwnerNft[]
  >([]);
  const { min_token_index: minTokenIndex, max_token_index: maxTokenIndex } =
    props.collection_merkle;

  function filterTokensOwnedForBurnAddress(r: OwnerNft[]) {
    if (maxTokenIndex !== null && maxTokenIndex > 0) {
      r = r.filter((t) => {
        const tokenIdNum = Number(t.tokenId);
        return (
          tokenIdNum >= (minTokenIndex ?? 0) && tokenIdNum <= maxTokenIndex
        );
      });
    }
    if (
      areEqualAddresses(
        props.collection_merkle.burn_collection,
        NEXTGEN_CORE[NEXTGEN_CHAIN_ID]
      )
    ) {
      r = r.filter((t) =>
        t.tokenId.startsWith(String(props.collection_merkle.burn_collection_id))
      );
    }
    return r;
  }

  useEffect(() => {
    const burnAddress = mintForAddress;
    if (!burnAddress) {
      return;
    }
    const controller = new AbortController();

    fetchOwnerNfts(
      NEXTGEN_CHAIN_ID,
      NEXTGEN_CORE[NEXTGEN_CHAIN_ID],
      burnAddress,
      controller.signal
    )
      .then((r) => {
        setTokensOwnedForBurnAddressLoaded(true);
        const filteredTokens = filterTokensOwnedForBurnAddress(r);
        setTokensOwnedForBurnAddress(filteredTokens);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setTokensOwnedForBurnAddressLoaded(true);
          setTokensOwnedForBurnAddress([]);
        }
      });

    return () => controller.abort();
  }, [account.address, mintForAddress]);

  useEffect(() => {
    setTokenId("");
    setTokensOwnedForBurnAddressLoaded(false);
    setTokensOwnedForBurnAddress([]);
  }, [mintForAddress]);

  useEffect(() => {
    props.mintForAddress(mintForAddress);
  }, [mintForAddress]);

  // A burn proof belongs to one token. When the token changes (or on unmount)
  // the in-flight request is aborted and the previous token's proof is dropped,
  // so a late response can never be applied to (or used for) a different token.
  useEffect(() => {
    mintWrite.reset();
    if (tokenId) {
      const controller = new AbortController();
      setFetchingProofs(true);
      const url = apiUrl(
        `/api/nextgen/burn_proofs/${props.collection_merkle.merkle_root}/${tokenId}`
      );
      fetchUrl<ApiNextgenBurnProofResponse>(url, { signal: controller.signal })
        .then((response) => {
          if (controller.signal.aborted) {
            return;
          }
          setBurnProofResponse(response);
          setBurnProofFailedFor(undefined);
          setFetchingProofs(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setBurnProofFailedFor(tokenId);
            setFetchingProofs(false);
          }
        });
      return () => {
        controller.abort();
        setBurnProofResponse(undefined);
        setFetchingProofs(false);
      };
    }
    return undefined;
  }, [tokenId]);

  const mintWrite = useWriteContract();

  useEffect(() => {
    setIsMinting(false);
  }, [mintWrite.isSuccess || mintWrite.isError]);

  function validate() {
    let e: string[] = [];
    if (!burnProofResponse?.proof) {
      e.push(translateUi(locale, "nextgenActions.notAllowlisted"));
    }
    return e;
  }

  const handleMintClick = () => {
    if (account.isConnected) {
      if (chainId === NEXTGEN_CHAIN_ID) {
        const e = validate();
        if (e.length > 0) {
          setErrors(e);
        } else {
          setIsMinting(true);
        }
      } else {
        seizeConnect();
      }
    } else {
      seizeConnect();
    }
  };

  function disableMint() {
    if (!account.isConnected || chainId !== NEXTGEN_CHAIN_ID) {
      return false;
    }
    if (!props.collection_merkle.status) {
      return true;
    }
    return (
      !props.mint_counts ||
      props.fetchingMintCounts ||
      (alStatus == Status.LIVE && !burnProofResponse) ||
      (alStatus != Status.LIVE && publicStatus != Status.LIVE) ||
      (alStatus == Status.LIVE &&
        burnProofResponse &&
        burnProofResponse.proof.length === 0) ||
      (publicStatus == Status.LIVE &&
        0 >= props.collection.max_purchases - props.mint_counts.public) ||
      0 >= props.available_supply ||
      isMinting
    );
  }

  useEffect(() => {
    if (isMinting) {
      mintWrite.writeContract({
        address: NEXTGEN_MINTER[NEXTGEN_CHAIN_ID] as `0x${string}`,
        abi: NEXTGEN_MINTER.abi,
        chainId: NEXTGEN_CHAIN_ID,
        value: props.mint_price > 0n ? props.mint_price : 0n,
        functionName: "burnOrSwapExternalToMint",
        args: [
          props.collection_merkle.burn_collection,
          props.collection_merkle.burn_collection_id,
          tokenId,
          props.collection_merkle.collection_id,
          burnProofResponse && "info" in burnProofResponse
            ? burnProofResponse.info
            : "",
          burnProofResponse && alStatus == Status.LIVE
            ? burnProofResponse.proof
            : [],
          salt,
        ],
      });
    }
  }, [isMinting]);

  useEffect(() => {
    setBurnProofResponse(undefined);
  }, [account.address]);

  function getButtonText() {
    if (!account.isConnected) {
      return translateUi(locale, "appSidebar.connectWallet");
    }
    if (chainId !== NEXTGEN_CHAIN_ID) {
      return translateUi(locale, "appSidebar.switchChain", {
        chain: getNetworkName(NEXTGEN_CHAIN_ID),
      });
    }
    if (isMinting) {
      return translateUi(locale, "nextgenActions.processing");
    }
    if (!props.collection_merkle.status) {
      return translateUi(locale, "nextgenActions.burn.inactive");
    }

    if (fetchingProofs) {
      return translateUi(locale, "nextgenActions.burn.fetching");
    }
    if (tokenId && burnProofResponse && burnProofResponse.proof.length === 0) {
      return translateUi(locale, "nextgenActions.burn.missing");
    }
    return translateUi(locale, "nextgenActions.burn.action");
  }

  if (isWalletConnectionResolving(account))
    return <AuthLoadingPlaceholder compact />;

  return (
    <div>
      <form
        className="tw-grid tw-gap-4"
        onChange={() => {
          setErrors([]);
          setIsMinting(false);
        }}
      >
        <section className="tw-rounded-lg tw-border tw-border-solid tw-border-white/5 tw-bg-black/20 tw-p-3">
          <h3 className="tw-mb-3 tw-mt-0 tw-text-base tw-font-semibold tw-text-white">
            {translateUi(locale, "nextgenGallery.labelBurnDetails")}
          </h3>
          <dl className="tw-m-0 tw-grid tw-gap-3">
            <div className="tw-grid tw-gap-1 sm:tw-grid-cols-[8rem_minmax(0,1fr)]">
              <dt className="tw-text-sm tw-text-iron-400">
                {translateUi(locale, "nextgenGallery.contractLabel")}
              </dt>
              <dd className="tw-m-0 tw-break-all tw-text-sm tw-text-white">
                {props.collection_merkle.burn_collection}
              </dd>
            </div>
            {!!props.collection_merkle.burn_collection_id && (
              <div className="tw-grid tw-gap-1 sm:tw-grid-cols-[8rem_minmax(0,1fr)]">
                <dt className="tw-text-sm tw-text-iron-400">
                  {translateUi(locale, "nextgenGallery.labelCollection")}
                </dt>
                <dd className="tw-m-0 tw-text-sm tw-text-white">
                  {props.collection_merkle.burn_collection_id}
                </dd>
              </div>
            )}
            {maxTokenIndex !== null && maxTokenIndex > 0 && (
              <div className="tw-grid tw-gap-1 sm:tw-grid-cols-[8rem_minmax(0,1fr)]">
                <dt className="tw-text-sm tw-text-iron-400">
                  {translateUi(locale, "nextgenGallery.labelTokens")}
                </dt>
                <dd className="tw-m-0 tw-text-sm tw-text-white">
                  #{minTokenIndex} – #{maxTokenIndex}
                </dd>
              </div>
            )}
          </dl>
        </section>
        <NextGenMintingFor
          title={translateUi(locale, "nextgenActions.burn.for")}
          delegators={props.delegators}
          mintForAddress={mintForAddress}
          setMintForAddress={setMintForAddress}
        />
        <div className="tw-grid tw-gap-1">
          <div className="tw-flex tw-items-center tw-text-sm tw-font-medium tw-text-iron-300">
            <span>{translateUi(locale, "nextgenActions.mintTo")}</span>
            <MintInfoTooltip
              id={`mint-to-info-${props.collection.id}`}
              label={translateUi(
                locale,
                "nextgenGallery.helpBurnToMintRecipient"
              )}
              content={translateUi(locale, "nextgenActions.burn.recipientHint")}
            />
          </div>
          <div className="tw-break-all tw-text-base tw-text-white">
            {mintForAddress || "—"}
          </div>
        </div>
        <div className="tw-grid tw-gap-2">
          <label
            htmlFor={`burn-token-${props.collection.id}`}
            className="tw-text-sm tw-font-medium tw-text-iron-300"
          >
            {translateUi(
              locale,
              "nextgenGallery.labelSelectTokenFromBurnCollection"
            )}
          </label>
          <select
            id={`burn-token-${props.collection.id}`}
            disabled={!tokensOwnedForBurnAddressLoaded}
            className={MINT_SELECT_CLASSNAME}
            value={tokenId}
            onChange={(e) => setTokenId(e.currentTarget.value)}
          >
            <option value="" disabled>
              {tokensOwnedForBurnAddressLoaded
                ? translateUi(locale, "nextgenActions.burn.available", {
                    count: formatInteger(
                      locale,
                      tokensOwnedForBurnAddress.length
                    ),
                  })
                : translateUi(locale, "nextgenActions.burn.loading")}
            </option>
            {tokensOwnedForBurnAddress.map((token) => (
              <option value={token.tokenId} key={`token-${token.tokenId}`}>
                #{token.tokenId}
                {token.name ? ` - ${token.name}` : ""}
              </option>
            ))}
          </select>
        </div>
        {burnProofFailed && (
          <NextGenLoadError message="nextgen.loadError.burnProof" />
        )}
        <div>
          <DesktopWalletTransactionGate>
            <Button
              type="button"
              variant="success"
              size="lg"
              fullWidth
              disabled={disableMint()}
              onClick={handleMintClick}
            >
              {getButtonText()}
              {isMinting && <Spinner />}
            </Button>
          </DesktopWalletTransactionGate>
        </div>
        {errors.length > 0 && (
          <NextGenMintErrors errors={errors} className="tw-py-1" />
        )}
        <NextGenContractWriteStatus
          isLoading={mintWrite.isPending}
          hash={mintWrite.data}
          error={mintWrite.error}
          onSuccess={() => {
            props.refreshMintCounts();
          }}
        />
      </form>
    </div>
  );
}
