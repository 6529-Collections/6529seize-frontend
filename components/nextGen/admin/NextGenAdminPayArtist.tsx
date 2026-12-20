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

export default function NextGenAdminPayArtist(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.PAY_ARTIST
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

  const [collectionID, setCollectionID] = useState("");
  const [address1, setAddress1] = useState("");
  const [percentage1, setPercentage1] = useState("");
  const [address2, setAddress2] = useState("");
  const [percentage2, setPercentage2] = useState("");

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const contractWrite = useMinterContractWrite("payArtist", () => {
    setSubmitting(false);
    setLoading(false);
  });

  function submit() {
    setLoading(true);
    contractWrite.reset();
    const errors = [];
    if (!collectionID) {
      errors.push(t(locale, "nextgenActions.admin.collectionRequired"));
    }
    if (!address1) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.address", { index: "1" })
      );
    }
    if (!percentage1) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.percent", { index: "1" })
      );
    }
    if (!address2) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.address", { index: "2" })
      );
    }
    if (!percentage2) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.percent", { index: "2" })
      );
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
        args: [collectionID, address1, address2, percentage1, percentage2],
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
        title={t(locale, "nextgenActions.admin.form.payArtist")}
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
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.artistAddress")}
              value={address1}
              setValue={setAddress1}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.percentage", {
                index: "1",
              })}
              value={percentage1}
              setValue={setPercentage1}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.artistAddress")}
              value={address2}
              setValue={setAddress2}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.percentage", {
                index: "2",
              })}
              value={percentage2}
              setValue={setPercentage2}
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
