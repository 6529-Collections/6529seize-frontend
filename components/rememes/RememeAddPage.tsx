"use client";

import { usePageLinkOptions } from "@/components/i18n/LocalizedRoute";
import { getRouteHrefWithLocale } from "@/components/rememes/rememesRouteParams";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t as translateMessage, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/collection-controls";
import "@/i18n/namespaces/art-browse";
import { isWalletConnectionResolving } from "@/components/auth/authResolution";
import { AuthLoadingBoundary } from "@/components/auth/AuthLoadingPlaceholder";
import { publicEnv } from "@/config/env";
import { apiUrl } from "@/services/api/api-endpoints";
import Button from "@/components/utils/button/Button";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import { useSetTitle } from "@/contexts/TitleContext";
import type { ApiMemesLite } from "@/generated/models/ApiMemesLite";
import type { ApiMemesLitePage } from "@/generated/models/ApiMemesLitePage";
import type { ConsolidatedTDH } from "@/entities/ITDH";
import { getRandomObjectId } from "@/helpers/AllowlistToolHelpers";
import { areEqualAddresses, numberWithCommas } from "@/helpers/Helpers";
import { fetchUrl } from "@/services/6529api";
import { commonApiFetch } from "@/services/api/common-api";
import {
  getRememeTokenError,
  type RememeSubmissionResponse,
  type ValidatedRememe,
} from "@/services/api/rememes";
import { getStagingAuth } from "@/services/auth/auth.utils";
import {
  faCheckCircle,
  faTimesCircle,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSignMessage } from "wagmi";
import {
  buildRememeSignatureMessage,
  isStructuredSignaturesEnabled,
} from "@/services/wallet-signatures/structured-wallet-signatures";
import { useAuth } from "../auth/Auth";
import { useSeizeConnectContext } from "../auth/SeizeConnectContext";
import RememeAddComponent from "./RememeAddComponent";
import styles from "./Rememes.module.css";

interface CheckList {
  status: boolean;
  note: MessageKey;
  params?: Record<string, string>;
}

function getSubmissionErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return `Error: ${error.message}`;
  }
  return "Error: Failed to add Rememe";
}

async function postRememeSubmission(body: {
  address: string;
  signature: string;
  signature_message?: string | undefined;
  rememe: {
    contract: string | undefined;
    token_ids: string[] | undefined;
    references: number[] | undefined;
  };
}) {
  const headers = new Headers({ "Content-Type": "application/json" });
  const apiAuth = getStagingAuth();
  if (apiAuth) {
    headers.set("x-6529-auth", apiAuth);
  }

  const response = await fetch(apiUrl("/api/rememes/add"), {
    method: "POST",
    body: JSON.stringify(body),
    headers,
  });
  const json = await response.json().catch(() => ({
    valid: false,
    error: `HTTP error! status: ${response.status}`,
  }));

  return {
    status: response.status,
    response: json as RememeSubmissionResponse,
  };
}

export default function RememeAddPage() {
  const locale = useBrowserLocale();
  const linkOptions = usePageLinkOptions(locale);
  useSetTitle(translateMessage(locale, "collectionControls.rememes.title"));
  const { connectedProfile } = useAuth();
  const connection = useSeizeConnectContext();
  const { address, isConnected, seizeConnect, seizeConnectOpen } = connection;

  const { seizeSettings } = useSeizeSettings();

  const signMessage = useSignMessage();
  const signatureMessageRef = useRef<string | null>(null);
  const signedRememeRef = useRef<ReturnType<typeof buildRememeObject> | null>(
    null
  );
  const signerAddressRef = useRef<string | null>(null);
  const submissionInFlightRef = useRef(false);
  const [memes, setMemes] = useState<ApiMemesLite[]>([]);
  const [userTDH, setUserTDH] = useState<ConsolidatedTDH>();

  const [addRememe, setAddRememe] = useState<ValidatedRememe>();
  const [references, setReferences] = useState<number[]>();
  const [checkList, setCheckList] = useState<CheckList[]>([]);
  const [signErrors, setSignErrors] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<{
    success: boolean;
    errors?: string[] | undefined;
    contract?: string | undefined;
    tokens?:
      | {
          id: string;
          name: string;
        }[]
      | undefined;
  }>();

  useEffect(() => {
    const mychecklist: CheckList[] = [];
    if (addRememe) {
      if (!seizeSettings?.rememes_submission_tdh_threshold) {
        mychecklist.push({
          status: false,
          note: "collectionControls.rememes.settings",
        });
      } else {
        const isDeployer = areEqualAddresses(
          addRememe.contract.contractDeployer,
          address
        );

        if (isDeployer) {
          mychecklist.push({
            status: true,
            note: "collectionControls.rememes.eligible",
          });
        } else if (!userTDH) {
          mychecklist.push({
            status: false,
            note: "collectionControls.rememes.needsTdh",
          });
        } else {
          mychecklist.push({
            status:
              userTDH.boosted_tdh >=
              seizeSettings.rememes_submission_tdh_threshold,
            note:
              addRememe.nfts.length > 1
                ? "collectionControls.rememes.requiredMany"
                : "collectionControls.rememes.requiredOne",
            params: {
              threshold: numberWithCommas(
                seizeSettings.rememes_submission_tdh_threshold
              ),
              balance: numberWithCommas(userTDH.boosted_tdh),
            },
          });
        }
      }
    }
    setCheckList(mychecklist);
  }, [addRememe, userTDH]);

  useEffect(() => {
    if (signMessage.isError) {
      setSignErrors([`Error: ${signMessage.error?.message.split(".")[0]}`]);
    }
  }, [signMessage.isError]);

  useEffect(() => {
    void fetchUrl<ApiMemesLitePage>(apiUrl("/api/memes_lite")).then(
      (response) => {
        setMemes(response.data);
      }
    );
  }, []);

  useEffect(() => {
    async function fetchTdh() {
      commonApiFetch<ConsolidatedTDH>({
        endpoint: `tdh/consolidation/${connectedProfile?.consolidation_key}`,
      })
        .then((response) => {
          setUserTDH(response);
        })
        .catch(() => {
          setUserTDH(undefined);
        });
    }
    if (connectedProfile?.consolidation_key) {
      fetchTdh();
    } else {
      setCheckList([]);
    }
  }, [connectedProfile]);

  useEffect(() => {
    if (signMessage.isSuccess && signMessage.data && addRememe) {
      const signerAddress = signerAddressRef.current;
      if (!signerAddress) {
        setSignErrors(["Error: Connect a wallet before signing"]);
        return;
      }
      submissionInFlightRef.current = true;
      setSubmitting(true);
      postRememeSubmission({
        address: signerAddress,
        signature: signMessage.data,
        ...(signatureMessageRef.current
          ? { signature_message: signatureMessageRef.current }
          : {}),
        rememe: signedRememeRef.current ?? buildRememeObject(),
      })
        .then((response) => {
          const success = response.status === 201;
          const processedRememe = response.response;
          const contractDetails =
            "contract" in processedRememe
              ? processedRememe.contract
              : undefined;
          const contract = contractDetails?.address;
          const nfts =
            "nfts" in processedRememe ? processedRememe.nfts : undefined;
          const tokens = nfts
            ?.filter((nft) => "tokenId" in nft)
            .map((nft) => {
              const name = nft.name ?? "";
              return {
                id: nft.tokenId,
                name: name.length > 0 ? name : `#${nft.tokenId}`,
              };
            });

          const nftErrors =
            nfts?.flatMap((nft) => {
              const error = getRememeTokenError(nft);
              if (!error) return [];
              return ["tokenId" in nft ? `#${nft.tokenId} - ${error}` : error];
            }) ?? [];

          const message =
            "error" in processedRememe && processedRememe.error
              ? [`Error: ${processedRememe.error}`]
              : nftErrors;
          const errors =
            !success && message.length === 0
              ? ["Error: Failed to add Rememe"]
              : message;

          setSubmissionResult({
            success,
            errors,
            contract,
            tokens,
          });
        })
        .catch((error) => {
          setSubmissionResult({
            success: false,
            errors: [getSubmissionErrorMessage(error)],
          });
        })
        .finally(() => {
          submissionInFlightRef.current = false;
          setSubmitting(false);
        });
    }
  }, [signMessage.data, addRememe]);

  function buildRememeObject() {
    return {
      contract: addRememe?.contract.address,
      token_ids: addRememe?.nfts.map((n) => n.tokenId),
      references: references,
    };
  }

  const isSigningOrSubmitting = signMessage.isPending || submitting;

  const verifiedAction = (
    <AuthLoadingBoundary
      loading={isWalletConnectionResolving(connection)}
      compact
    >
      {isConnected ? (
        <Button
          type="button"
          variant="action"
          size="lg"
          loading={isSigningOrSubmitting}
          disabled={
            !addRememe ||
            !addRememe.valid ||
            (!userTDH &&
              !areEqualAddresses(
                address,
                addRememe.contract.contractDeployer
              )) ||
            checkList.some((item) => !item.status) ||
            submissionResult?.success
          }
          onClick={() => {
            if (isSigningOrSubmitting || submissionInFlightRef.current) {
              return;
            }
            setSignErrors([]);
            setSubmissionResult(undefined);
            if (addRememe) {
              if (!address) {
                signerAddressRef.current = null;
                signedRememeRef.current = null;
                setSignErrors(["Error: Connect a wallet before signing"]);
                return;
              }
              const signingAddress = address;
              const rememe = buildRememeObject();
              signedRememeRef.current = rememe;
              signerAddressRef.current = signingAddress;
              if (isStructuredSignaturesEnabled()) {
                const { message } = buildRememeSignatureMessage({
                  address: signingAddress,
                  rememe,
                });
                signatureMessageRef.current = message;
                signMessage.signMessage({ message });
                return;
              }
              signatureMessageRef.current = null;
              signMessage.signMessage({
                message: JSON.stringify(rememe),
              });
            }
          }}
        >
          {translateMessage(locale, "artBrowse.rememes.addRememeAction")}
        </Button>
      ) : (
        <Button
          type="button"
          variant="primary"
          size="lg"
          disabled={seizeConnectOpen}
          onClick={() => {
            seizeConnect();
          }}
        >
          {seizeConnectOpen
            ? translateMessage(locale, "artBrowse.connecting")
            : translateMessage(locale, "artBrowse.connectWallet")}
        </Button>
      )}
    </AuthLoadingBoundary>
  );

  return (
    <div className={`${styles["mainContainer"]} tw-w-full`}>
      <div className="tw-pb-16">
        <div>
          <div className="tw-mx-auto tw-w-full tw-max-w-5xl tw-px-4 tw-pt-8 sm:tw-px-6">
            <div className="tw-pb-2">
              <div className="tw-flex tw-items-center tw-gap-2">
                <Image
                  unoptimized
                  loading={"eager"}
                  width="0"
                  height="0"
                  style={{ width: "220px", height: "auto" }}
                  src="/re-memes.png"
                  alt="re-memes"
                />
              </div>
            </div>
            <div className="tw-pt-1 tw-text-sm tw-text-iron-300">
              <div className="tw-flex tw-flex-wrap tw-gap-x-1">
                {tRich(locale, "artBrowse.rememes.addInstructions", {
                  requirements: (
                    <Link key="requirements" href="#requirements">
                      {translateMessage(
                        locale,
                        "artBrowse.rememes.viewRequirementsAction"
                      )}
                    </Link>
                  ),
                })}
              </div>
            </div>
            <div className="tw-pb-4 tw-pt-8">
              <RememeAddComponent
                memes={memes}
                verifiedAction={verifiedAction}
                verifiedRememe={(r, referenceIds) => {
                  setAddRememe(r);
                  setReferences(referenceIds);
                  setCheckList([]);
                  setSignErrors([]);
                  signatureMessageRef.current = null;
                  signedRememeRef.current = null;
                  signerAddressRef.current = null;
                  signMessage.reset();
                }}
              />
            </div>
            {addRememe && (checkList.length > 0 || signErrors.length > 0) && (
              <div className="tw-mt-4 tw-flex tw-flex-col tw-gap-2">
                {checkList.length > 0 && (
                  <ul className={styles["addRememeChecklist"]}>
                    {checkList.map((note, index) => (
                      <li
                        key={`ve-${index}`}
                        className="tw-flex tw-items-center tw-gap-2"
                      >
                        {note.status ? (
                          <FontAwesomeIcon
                            icon={faCheckCircle}
                            className={styles["verifiedIcon"]}
                            data-testid="check-circle"
                          />
                        ) : (
                          <FontAwesomeIcon
                            icon={faTimesCircle}
                            className={styles["unverifiedIcon"]}
                          />
                        )}
                        {translateMessage(locale, note.note, note.params)}
                      </li>
                    ))}
                  </ul>
                )}
                {signErrors.length > 0 && (
                  <ul className={styles["addRememeChecklist"]}>
                    {signErrors.map((error, index) => (
                      <li
                        key={`se-${index}`}
                        className="tw-flex tw-items-center tw-gap-2"
                      >
                        <FontAwesomeIcon
                          icon={faTimesCircle}
                          className={styles["unverifiedIcon"]}
                        />
                        {error}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {(submitting || signMessage.isPending) && (
              <div className="tw-pt-3">
                <div className="tw-w-full">
                  <span className="tw-inline-flex tw-items-center tw-gap-2">
                    {signMessage.isPending &&
                      translateMessage(
                        locale,
                        "collectionControls.rememes.signing"
                      )}
                    {submitting &&
                      translateMessage(
                        locale,
                        "artBrowse.rememes.addingRememe"
                      )}
                    <div
                      className={`${styles["loader"]} tw-inline-block tw-animate-spin tw-rounded-full tw-border-solid tw-border-current tw-border-r-transparent`}
                      role="status"
                    >
                      <span className="tw-sr-only"></span>
                    </div>
                  </span>
                </div>
              </div>
            )}
            {addRememe && submissionResult && (
              <div className="tw-pt-3">
                <div className="tw-w-full">
                  {submissionResult.success ? (
                    <span className="tw-flex tw-items-center tw-gap-2">
                      {translateMessage(
                        locale,
                        "artBrowse.rememes.statusSuccess"
                      )}
                      <FontAwesomeIcon
                        icon={faCheckCircle}
                        className={styles["verifiedIcon"]}
                      />
                    </span>
                  ) : (
                    <span className="tw-flex tw-items-center tw-gap-2">
                      {translateMessage(locale, "artBrowse.rememes.statusFail")}
                      <FontAwesomeIcon
                        icon={faTimesCircle}
                        className={styles["unverifiedIcon"]}
                      />
                    </span>
                  )}
                </div>
                {submissionResult.errors &&
                  submissionResult.errors.map((e) => (
                    <div
                      className="tw-w-full tw-pt-2"
                      key={getRandomObjectId()}
                    >
                      {e}
                    </div>
                  ))}
                {submissionResult.success && submissionResult.tokens && (
                  <>
                    <div className="tw-pt-3">
                      <div className="tw-w-full">
                        <u>
                          {translateMessage(
                            locale,
                            "artBrowse.rememes.addedCountLabel"
                          )}
                        </u>
                      </div>
                      {submissionResult.tokens.map((t) => (
                        <div
                          className="tw-w-full tw-pb-1 tw-pt-1"
                          key={`submission-result-token-${t.id}`}
                        >
                          #{t.id} - {t.name}
                          &nbsp;&nbsp;
                          <a
                            className="tw-text-white"
                            href={getRouteHrefWithLocale({
                              href: `${publicEnv.BASE_ENDPOINT}/rememes/${submissionResult.contract ?? addRememe.contract.address}/${t.id}`,
                              ...linkOptions,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {translateMessage(
                              locale,
                              "artBrowse.rememes.viewAction"
                            )}
                          </a>
                        </div>
                      ))}
                    </div>
                    <div className="tw-pt-4">
                      <div>
                        <Button
                          type="button"
                          variant="primary"
                          size="md"
                          onClick={() => {
                            location.reload();
                          }}
                        >
                          {translateMessage(
                            locale,
                            "artBrowse.rememes.addAnotherAction"
                          )}
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
            <div
              className="tw-mt-12 tw-border-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8"
              id="requirements"
            >
              <div>
                <h2 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
                  {translateMessage(
                    locale,
                    "artBrowse.rememes.submissionRequirementsHeading"
                  )}
                </h2>
                <ol className="tw-mb-0 tw-mt-4 tw-space-y-3 tw-pl-5 tw-text-sm tw-leading-6 tw-text-iron-300">
                  <li>
                    {translateMessage(
                      locale,
                      "collectionControls.rememes.requirements",
                      { threshold: "6,942" }
                    )}
                  </li>
                  <li>
                    {translateMessage(
                      locale,
                      "artBrowse.connectEthereumWalletConsolidatedAddresses"
                    )}
                  </li>
                  <li>
                    {translateMessage(
                      locale,
                      "artBrowse.rememeContractsAndTokensNotice"
                    )}
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
