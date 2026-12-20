"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import { useEffect, useState } from "react";
import { FunctionSelectors } from "../nextgen_contracts";
import {
  useGlobalAdmin,
  useFunctionAdmin,
  useCollectionIndex,
  useCollectionAdmin,
  getCollectionIdsForAddress,
  useMinterContractWrite,
  useParsedCollectionIndex,
} from "../nextgen_helpers";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";
import { printAdminErrors } from "./NextGenAdmin";
import {
  Button,
  Col,
  Container,
  Form,
  NextGenCollectionIdFormGroup,
  NextGenAdminHeadingRow,
  NextGenAdminTextFormGroup,
  Row,
} from "./NextGenAdminShared";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";

interface Props {
  close: () => void;
}

export default function NextGenAdminMintAndAuction(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.MINT_AND_AUCTION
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

  const [recipient, setRecipient] = useState("");
  const [tokenData, setTokenData] = useState("");
  const [salt, setSalt] = useState("");
  const [collectionID, setCollectionID] = useState("");
  const [endTime, setEndTime] = useState("");

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const contractWrite = useMinterContractWrite("mintAndAuction", () => {
    setSubmitting(false);
    setLoading(false);
  });

  function submit() {
    setLoading(true);
    contractWrite.reset();
    const errors = [];

    if (!recipient) {
      errors.push(t(locale, "nextgenActions.admin.form.required.recipient"));
    }
    if (!tokenData) {
      errors.push(t(locale, "nextgenActions.admin.form.required.token"));
    }
    if (!salt) {
      errors.push(t(locale, "nextgenActions.admin.form.required.salt"));
    }
    if (!collectionID) {
      errors.push(t(locale, "nextgenActions.admin.collectionRequired"));
    }
    if (!endTime) {
      errors.push(t(locale, "nextgenActions.admin.form.required.end"));
    }

    if (errors.length > 0) {
      setErrors(errors);
      setLoading(false);
    } else {
      setErrors([]);
      setSubmitting(true);
    }
  }

  useEffect(() => {
    if (submitting) {
      contractWrite.writeContract({
        ...contractWrite.params,
        args: [recipient, tokenData, salt, collectionID, endTime],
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
        close={props.close}
        title={t(locale, "nextgenActions.admin.form.mintAuction")}
      />
      <Row className="tw-pt-4">
        <Col>
          <Form>
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.recipient")}
              value={recipient}
              setValue={setRecipient}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.tokenData")}
              value={tokenData}
              setValue={setTokenData}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.salt")}
              value={salt}
              setValue={setSalt}
            />
            <NextGenCollectionIdFormGroup
              collection_id={collectionID}
              collection_ids={collectionIds}
              onChange={(id) => {
                setCollectionID(id);
              }}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.auctionEnd")}
              value={endTime}
              setValue={setEndTime}
            />
            {!loading && errors.length > 0 && printAdminErrors(errors)}
            <Button
              className={`tw-mb-4 tw-mt-4 tw-rounded-none tw-border-0 tw-px-5 tw-py-1.5 tw-font-bold disabled:tw-cursor-not-allowed disabled:tw-opacity-60`}
              disabled={submitting || loading}
              onClick={() => submit()}
            >
              {t(locale, "common.submit")}
            </Button>
          </Form>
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
