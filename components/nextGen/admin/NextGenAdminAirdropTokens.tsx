"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import { formatInteger } from "@/i18n/format";
import { useEffect, useState } from "react";
import {
  useGlobalAdmin,
  useFunctionAdmin,
  useCollectionIndex,
  useCollectionAdmin,
  getCollectionIdsForAddress,
  useMinterContractWrite,
  useParsedCollectionIndex,
} from "../nextgen_helpers";
import { FunctionSelectors } from "../nextgen_contracts";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";
import { printAdminErrors } from "./NextGenAdmin";
import {
  Button,
  Col,
  Container,
  Form,
  NextGenCollectionIdFormGroup,
  NextGenAdminHeadingRow,
  Row,
} from "./NextGenAdminShared";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
interface Props {
  close: () => void;
}

export default function NextGenAdminAirdropTokens(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.AIRDROP_TOKENS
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

  const [recipients, setRecipients] = useState<string[]>([]);
  const [tokenData, setTokenData] = useState<string[]>([]);
  const [salts, setSalts] = useState<string[]>([]);
  const [collectionID, setCollectionID] = useState("");
  const [tokenCounts, setTokenCounts] = useState<string[]>([]);

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const contractWrite = useMinterContractWrite("airDropTokens", () => {
    setSubmitting(false);
    setLoading(false);
  });

  function submit() {
    setLoading(true);
    contractWrite.reset();
    const errors = [];
    if (recipients.length === 0) {
      errors.push(t(locale, "nextgenActions.admin.form.required.recipients"));
    }
    if (tokenData.length === 0) {
      errors.push(t(locale, "nextgenActions.admin.form.required.tokens"));
    }
    if (salts.length === 0) {
      errors.push(t(locale, "nextgenActions.admin.form.required.salts"));
    }
    if (!collectionID) {
      errors.push(t(locale, "nextgenActions.admin.collectionRequired"));
    }
    if (tokenCounts.length === 0) {
      errors.push(t(locale, "nextgenActions.admin.form.required.counts"));
    }
    if (
      recipients.length !== tokenData.length ||
      recipients.length !== salts.length ||
      recipients.length !== tokenCounts.length ||
      tokenData.length !== salts.length ||
      tokenData.length !== tokenCounts.length ||
      salts.length !== tokenCounts.length
    ) {
      errors.push(t(locale, "nextgenActions.admin.form.required.entries"));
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
        args: [
          recipients,
          tokenData,
          salts,
          collectionID,
          tokenCounts.map((count) => parseInt(count)),
        ],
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
        title={t(locale, "nextgenActions.admin.form.airdrop")}
        close={props.close}
      />
      <Row className="tw-pt-4">
        <Col>
          <Form>
            <NextGenCollectionIdFormGroup
              collection_id={collectionID}
              collection_ids={collectionIds}
              onChange={(id) => {
                setCollectionID(id);
              }}
            />
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.recipients")}{" "}
                {recipients.length > 0 &&
                  `x${formatInteger(locale, recipients.length)}`}
              </Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                placeholder={t(locale, "nextgenActions.admin.form.line")}
                value={recipients.join("\n")}
                onChange={(e) => {
                  if (e.target.value) {
                    setRecipients(e.target.value.split("\n"));
                  } else {
                    setRecipients([]);
                  }
                }}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.tokenData")}{" "}
                {tokenData.length > 0 &&
                  `x${formatInteger(locale, tokenData.length)}`}
              </Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                placeholder={t(locale, "nextgenActions.admin.form.line")}
                value={tokenData.join("\n")}
                onChange={(e) => {
                  if (e.target.value) {
                    setTokenData(e.target.value.split("\n"));
                  } else {
                    setTokenData([]);
                  }
                }}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.salts")}{" "}
                {salts.length > 0 && `x${formatInteger(locale, salts.length)}`}
              </Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                placeholder={t(locale, "nextgenActions.admin.form.line")}
                value={salts.join("\n")}
                onChange={(e) => {
                  if (e.target.value) {
                    setSalts(e.target.value.split("\n"));
                  } else {
                    setSalts([]);
                  }
                }}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.counts")}{" "}
                {tokenCounts.length > 0 &&
                  `x${formatInteger(locale, tokenCounts.length)}`}
              </Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                placeholder={t(locale, "nextgenActions.admin.form.line")}
                value={tokenCounts.join("\n")}
                onChange={(e) => {
                  if (e.target.value) {
                    setTokenCounts(e.target.value.split("\n"));
                  } else {
                    setTokenCounts([]);
                  }
                }}
              />
            </Form.Group>
            {!loading && errors.length > 0 && printAdminErrors(errors)}
            <Button
              className={`tw-mb-4 tw-mt-4 tw-rounded-none tw-border-0 tw-px-5 tw-py-1.5 tw-font-bold disabled:tw-cursor-not-allowed disabled:tw-opacity-60`}
              disabled={submitting || loading}
              onClick={() => {
                setLoading(true);
                submit();
              }}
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
