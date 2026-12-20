"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { getApiBase } from "@/services/api/api-endpoints";
import { NULL_ADDRESS } from "@/constants/constants";
import { postData } from "@/services/6529api";
import {
  buildNextgenAdminSignatureMessage,
  isStructuredSignaturesEnabled,
} from "@/services/wallet-signatures/structured-wallet-signatures";
import { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { useReadContract, useSignMessage } from "wagmi";
import {
  FunctionSelectors,
  NEXTGEN_CHAIN_ID,
  NEXTGEN_CORE,
  NEXTGEN_MINTER,
} from "../nextgen_contracts";
import {
  getCollectionIdsForAddress,
  useCollectionAdmin,
  useCollectionIndex,
  useFunctionAdmin,
  useGlobalAdmin,
  useMinterContractWrite,
  useParsedCollectionIndex,
} from "../nextgen_helpers";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";
import { printAdminErrors } from "./NextGenAdmin";
import {
  getAdminSigningError,
  getAdminResponseError,
} from "./NextGenAdminErrors";
import {
  Button,
  Col,
  Container,
  Form,
  NextGenAdminHeadingRow,
  NextGenAdminStatusFormGroup,
  Row,
} from "./NextGenAdminShared";

interface Props {
  close: () => void;
}

export default function NextGenAdminInitializeBurn(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();
  const signMessage = useSignMessage();
  const uuid = useRef(uuidv4()).current;
  const signatureMessageRef = useRef<string | null>(null);
  const signedPayloadRef = useRef<ReturnType<
    typeof buildNextgenBurnPayload
  > | null>(null);
  const signerAddressRef = useRef<string | null>(null);

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.INITIALIZE_BURN
  );
  const collectionIndex = useCollectionIndex();
  const parsedCollectionIndex = useParsedCollectionIndex(collectionIndex);
  const collectionAdmin = useCollectionAdmin(
    account.address as string,
    parsedCollectionIndex
  );

  const collectionIds = getCollectionIdsForAddress(
    globalAdmin.data === true,
    functionAdmin.data === true,
    collectionAdmin.data,
    parsedCollectionIndex
  );

  const [burnCollectionID, setBurnCollectionID] = useState("");
  const [mintCollectionID, setMintCollectionID] = useState("");
  const [status, setStatus] = useState<boolean>(false);

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [uploadError, setUploadError] = useState<string>();

  const burnRead = useReadContract({
    address: NEXTGEN_MINTER[NEXTGEN_CHAIN_ID] as `0x${string}`,
    abi: NEXTGEN_MINTER.abi,
    chainId: NEXTGEN_CHAIN_ID,
    functionName: "burnToMintCollections",
    args: [burnCollectionID, mintCollectionID],
    query: {
      enabled: !!burnCollectionID && !!mintCollectionID,
    },
  });

  useEffect(() => {
    setStatus(burnRead.data as boolean);
  }, [burnRead.data]);

  useEffect(() => {
    if (signMessage.isError) {
      setLoading(false);
      setUploadError(
        t(locale, "nextgenActions.admin.form.error", {
          message:
            getAdminSigningError(signMessage.error) ??
            t(locale, "nextgenActions.admin.form.unknownError"),
        })
      );
    }
  }, [signMessage.isError]);

  useEffect(() => {
    if (signMessage.isSuccess && signMessage.data) {
      const signerAddress = signerAddressRef.current;
      if (!signerAddress) {
        setUploadError(t(locale, "nextgenActions.admin.connectToSign"));
        setLoading(false);
        return;
      }
      const data = {
        wallet: signerAddress,
        signature: signMessage.data,
        ...(signatureMessageRef.current
          ? { signature_message: signatureMessageRef.current }
          : {}),
        ...(signedPayloadRef.current ?? buildNextgenBurnPayload()),
      };

      postData(
        `${getApiBase()}/api/nextgen/register_burn_collection`,
        data
      ).then((response) => {
        if (response.status === 200 && response.response) {
          setSubmitting(true);
        } else {
          setUploadError(
            t(locale, "nextgenActions.admin.form.error", {
              message:
                getAdminResponseError(response.response) ??
                t(locale, "nextgenActions.admin.form.unknownError"),
            })
          );
          setLoading(false);
        }
      });
    }
  }, [signMessage.data]);

  const contractWrite = useMinterContractWrite("initializeBurn", () => {
    setSubmitting(false);
    setLoading(false);
  });

  function validate() {
    const errors = [];

    if (!burnCollectionID) {
      errors.push(t(locale, "nextgenActions.admin.form.required.burnLegacy"));
    }
    if (!mintCollectionID) {
      errors.push(t(locale, "nextgenActions.admin.form.required.mintLegacy"));
    }
    if (status === undefined) {
      errors.push(t(locale, "nextgenActions.admin.burnStatusRequired"));
    }

    if (errors.length > 0) {
      setErrors(errors);
      return false;
    } else {
      setErrors([]);
      return true;
    }
  }

  function syncDB() {
    setLoading(true);
    setUploadError(undefined);
    signMessage.reset();
    contractWrite.reset();
    signatureMessageRef.current = null;
    signedPayloadRef.current = null;
    signerAddressRef.current = null;
    const valid = validate();
    if (valid) {
      const signerAddress = account.address;
      if (!signerAddress) {
        setUploadError(t(locale, "nextgenActions.admin.connectToSign"));
        setLoading(false);
        return;
      }
      const payload = buildNextgenBurnPayload();
      signedPayloadRef.current = payload;
      signerAddressRef.current = signerAddress;
      const signatureMessage = isStructuredSignaturesEnabled()
        ? buildNextgenAdminSignatureMessage({
            address: signerAddress,
            chainId: NEXTGEN_CHAIN_ID,
            payload,
          }).message
        : null;
      signatureMessageRef.current = signatureMessage;
      signMessage.signMessage({
        message: signatureMessage ?? uuid,
      });
    } else {
      setLoading(false);
    }
  }

  function buildNextgenBurnPayload() {
    return {
      uuid,
      collection_id: Number(mintCollectionID),
      burn_collection: NEXTGEN_CORE[NEXTGEN_CHAIN_ID],
      burn_collection_id: Number(burnCollectionID),
      min_token_index: 0,
      max_token_index: 0,
      burn_address: NULL_ADDRESS,
      status,
    };
  }

  useEffect(() => {
    if (submitting) {
      contractWrite.writeContract({
        ...contractWrite.params,
        args: [burnCollectionID, mintCollectionID, status],
      });
    }
  }, [submitting]);

  useEffect(() => {
    if (contractWrite.isSuccess || contractWrite.isError) {
      setLoading(false);
      setSubmitting(false);
    }
  }, [contractWrite.isSuccess || contractWrite.isError]);

  return (
    <Container className="!tw-p-0">
      <NextGenAdminHeadingRow
        title={t(locale, "nextgenActions.admin.form.initBurn")}
        close={props.close}
      />
      <Row className="tw-pt-4">
        <Col>
          <Form>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.burnId")}
              </Form.Label>
              <Form.Select
                value={burnCollectionID}
                onChange={(e) => {
                  setStatus(false);
                  setBurnCollectionID(e.target.value);
                }}
              >
                <option value="" disabled>
                  {t(locale, "nextgenActions.admin.selectCollection")}
                </option>
                {collectionIds.map((id) => (
                  <option key={`burn-collection-id-${id}`} value={id}>
                    {id}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.mintId")}
              </Form.Label>
              <Form.Select
                value={mintCollectionID}
                onChange={(e) => {
                  setStatus(false);
                  setMintCollectionID(e.target.value);
                }}
              >
                <option value="" disabled>
                  {t(locale, "nextgenActions.admin.selectCollection")}
                </option>
                {collectionIds.map((id) => (
                  <option key={`mint-collection-id-${id}`} value={id}>
                    {id}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
            <NextGenAdminStatusFormGroup
              title={t(locale, "nextgenActions.admin.burnStatus")}
              status={status}
              setStatus={setStatus}
            />
            {!loading && errors.length > 0 && printAdminErrors(errors)}
            <Button
              className={`tw-mb-4 tw-mt-4 tw-rounded-none tw-border-0 tw-px-5 tw-py-1.5 tw-font-bold disabled:tw-cursor-not-allowed disabled:tw-opacity-60`}
              disabled={submitting || loading}
              onClick={() => syncDB()}
            >
              {t(locale, "common.submit")}
            </Button>
          </Form>
          {uploadError && <div className="tw-text-error">{uploadError}</div>}
          {loading && !contractWrite.isLoading && (
            <div>
              {tRich(locale, "nextgenActions.admin.syncSigning", {
                message: <code key="message">{uuid}</code>,
              })}
            </div>
          )}
          {loading && contractWrite.isLoading && (
            <div>{t(locale, "nextgenActions.admin.synced")}</div>
          )}
          <NextGenContractWriteStatus
            isLoading={contractWrite.isLoading}
            hash={contractWrite.data}
            error={contractWrite.error}
          />
        </Col>
      </Row>
    </Container>
  );
}
