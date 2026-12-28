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
import { formatNumber } from "@/i18n/format";
import { areEqualAddresses } from "@/helpers/Helpers";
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

type SubmissionIssue =
  | {
      readonly key: MessageKey;
      readonly params?: Record<string, string | number>;
    }
  | string;

function submissionError(detail: string | undefined): SubmissionIssue {
  return detail
    ? { key: "collectionControls.rememes.error", params: { detail } }
    : { key: "collectionControls.rememes.submitFailed" };
}

function getSigningIssue(
  missingWallet: boolean,
  message: string | undefined
): SubmissionIssue | null {
  if (missingWallet)
    return { key: "collectionControls.rememes.connectBeforeSigning" };
  if (message === undefined) return null;
  const detail = message.split(".")[0];
  return detail
    ? submissionError(detail)
    : { key: "collectionControls.rememes.signFailed" };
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
  const json: unknown = await response.json().catch(() => null);

  return {
    status: response.status,
    response: json as RememeSubmissionResponse | null,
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
  const [missingWallet, setMissingWallet] = useState(false);
  const submissionInFlightRef = useRef(false);
  const [memes, setMemes] = useState<ApiMemesLite[]>([]);
  const [userTDH, setUserTDH] = useState<ConsolidatedTDH>();

  const [addRememe, setAddRememe] = useState<ValidatedRememe>();
  const [references, setReferences] = useState<number[]>();
  const [checkList, setCheckList] = useState<CheckList[]>([]);
  const signError = getSigningIssue(
    missingWallet,
    signMessage.isError ? signMessage.error.message : undefined
  );

  const [submitting, setSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<{
    success: boolean;
    errors?: SubmissionIssue[] | undefined;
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
      if (!seizeSettings.rememes_submission_tdh_threshold) {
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
              threshold: formatNumber(
                locale,
                seizeSettings.rememes_submission_tdh_threshold,
                { maximumFractionDigits: 20 }
              ),
              balance: formatNumber(locale, userTDH.boosted_tdh, {
                maximumFractionDigits: 20,
              }),
            },
          });
        }
      }
    }
    setCheckList(mychecklist);
  }, [
    addRememe,
    userTDH,
    address,
    locale,
    seizeSettings.rememes_submission_tdh_threshold,
  ]);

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
      if (!signerAddress) return;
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
          if (!processedRememe) {
            setSubmissionResult({
              success,
              errors: [
                {
                  key: "collectionControls.rememes.httpError",
                  params: { status: response.status },
                },
              ],
            });
            return;
          }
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
              ? [submissionError(processedRememe.error)]
              : nftErrors;
          const errors =
            !success && message.length === 0
              ? [submissionError(undefined)]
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
            errors: [
              submissionError(
                error instanceof Error ? error.message : undefined
              ),
            ],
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

  function issueText(issue: SubmissionIssue) {
    return typeof issue === "string"
      ? issue
      : translateMessage(locale, issue.key, issue.params);
  }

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
            setSubmissionResult(undefined);
            if (addRememe) {
              if (!address) {
                signerAddressRef.current = null;
                setMissingWallet(true);
                signedRememeRef.current = null;
                return;
              }
              const signingAddress = address;
              const rememe = buildRememeObject();
              signedRememeRef.current = rememe;
              signerAddressRef.current = signingAddress;
              setMissingWallet(false);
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
                  alt={translateMessage(locale, "rememes.logoAlt")}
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
                  signatureMessageRef.current = null;
                  signedRememeRef.current = null;
                  signerAddressRef.current = null;
                  setMissingWallet(false);
                  signMessage.reset();
                }}
              />
            </div>
            {addRememe && (checkList.length > 0 || signError !== null) && (
              <div className="tw-mt-4 tw-flex tw-flex-col tw-gap-2">
                {checkList.length > 0 && (
                  <ul className={styles["addRememeChecklist"]}>
                    {checkList.map((note) => (
                      <li
                        key={note.note}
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
                {signError !== null && (
                  <ul role="alert" className={styles["addRememeChecklist"]}>
                    <li className="tw-flex tw-items-center tw-gap-2">
                      <FontAwesomeIcon
                        icon={faTimesCircle}
                        className={styles["unverifiedIcon"]}
                      />
                      {issueText(signError)}
                    </li>
                  </ul>
                )}
              </div>
            )}
            {(submitting || signMessage.isPending) && (
              <div className="tw-pt-3" role="status">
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
                    <span
                      className={`${styles["loader"] ?? ""} tw-inline-block tw-rounded-full tw-border-solid tw-border-current tw-border-r-transparent motion-safe:tw-animate-spin`}
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </div>
            )}
            {addRememe && submissionResult && (
              <div
                role={submissionResult.success ? "status" : "alert"}
                className="tw-break-words tw-pt-3"
              >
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
                  Array.from(
                    new Set(submissionResult.errors.map(issueText))
                  ).map((message) => (
                    <div className="tw-w-full tw-pt-2" key={message}>
                      {message}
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
                            aria-label={translateMessage(
                              locale,
                              "collectionControls.rememes.viewSubmission",
                              { id: t.id }
                            )}
                            className="tw-inline-flex tw-min-h-6 tw-items-center tw-text-white tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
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
                      {
                        threshold: formatNumber(
                          locale,
                          seizeSettings.rememes_submission_tdh_threshold > 0
                            ? seizeSettings.rememes_submission_tdh_threshold
                            : 6942
                        ),
                      }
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
