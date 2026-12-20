"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import { useEffect, useState } from "react";
import { FunctionSelectors } from "../nextgen_contracts";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";

import {
  useGlobalAdmin,
  useCollectionIndex,
  getCollectionIdsForAddress,
  useAdminContractWrite,
  useParsedCollectionIndex,
} from "../nextgen_helpers";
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

export enum ADMIN_TYPE {
  GLOBAL = "GLOBAL",
  FUNCTION = "FUNCTION",
  COLLECTION = "COLLECTION",
}

interface Props {
  close: () => void;
  type: ADMIN_TYPE;
}

export default function NextGenAdminRegisterAdmin(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const adminTitles = {
    [ADMIN_TYPE.GLOBAL]: t(locale, "nextgenActions.admin.form.globalTitle"),
    [ADMIN_TYPE.FUNCTION]: t(locale, "nextgenActions.admin.form.functionTitle"),
    [ADMIN_TYPE.COLLECTION]: t(
      locale,
      "nextgenActions.admin.form.collectionTitle"
    ),
  };
  const account = useSeizeConnectContext();

  const [collectionID, setCollectionID] = useState("");
  const [address, setAddress] = useState("");
  const [selectors, setSelectors] = useState<string[]>([]);
  const [status, setStatus] = useState<boolean>(true);

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function getFunctionName() {
    switch (props.type) {
      case ADMIN_TYPE.GLOBAL:
        return "registerAdmin";
      case ADMIN_TYPE.FUNCTION:
        return "registerBatchFunctionAdmin";
      case ADMIN_TYPE.COLLECTION:
        return "registerCollectionAdmin";
      default:
        return "";
    }
  }

  function getParams() {
    switch (props.type) {
      case ADMIN_TYPE.GLOBAL:
        return [address, status];
      case ADMIN_TYPE.FUNCTION:
        return [address, selectors, status];
      case ADMIN_TYPE.COLLECTION:
        return [collectionID, address, status];
      default:
        return [];
    }
  }

  const globalAdmin = useGlobalAdmin(account.address as string);
  const collectionIndex = useCollectionIndex();
  const parsedCollectionIndex = useParsedCollectionIndex(collectionIndex);
  const collectionIds = getCollectionIdsForAddress(
    globalAdmin.data === true,
    false,
    undefined,
    parsedCollectionIndex
  );

  const contractWrite = useAdminContractWrite(getFunctionName(), () => {
    setSubmitting(false);
    setLoading(false);
  });

  function submit() {
    setLoading(true);
    contractWrite.reset();
    const errors = [];

    if (props.type === ADMIN_TYPE.COLLECTION && !collectionID) {
      errors.push(t(locale, "nextgenActions.admin.form.required.collection"));
    }
    if (!address) {
      errors.push(t(locale, "nextgenActions.admin.form.required.admin"));
    }
    if (props.type === ADMIN_TYPE.FUNCTION && selectors.length === 0) {
      errors.push(t(locale, "nextgenActions.admin.form.required.selector"));
    }
    if (status === undefined) {
      errors.push(t(locale, "nextgenActions.admin.form.required.action"));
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
        args: getParams(),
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
        title={adminTitles[props.type]}
      />
      <Row className="tw-pt-4">
        <Col>
          <Form>
            {props.type === ADMIN_TYPE.COLLECTION && (
              <NextGenCollectionIdFormGroup
                collection_id={collectionID}
                collection_ids={collectionIds}
                onChange={(id) => {
                  setCollectionID(id);
                }}
              />
            )}
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.adminAddress")}
              value={address}
              setValue={setAddress}
            />
            {props.type === ADMIN_TYPE.FUNCTION && (
              <Form.Group className="tw-mb-4">
                <Form.Label>
                  {t(locale, "nextgenActions.admin.form.selector")}
                </Form.Label>
                <Form.Control
                  as="select"
                  multiple
                  value={selectors}
                  onChange={(e) => {
                    if (selectors.includes(e.target.value)) {
                      setSelectors((selectors) =>
                        selectors.filter(
                          (selector) => selector !== e.target.value
                        )
                      );
                    } else {
                      setSelectors((selectors) => [
                        ...selectors,
                        e.target.value,
                      ]);
                    }
                  }}
                >
                  {Object.entries(FunctionSelectors).map(([key, value]) => (
                    <option key={key} value={value}>
                      {key} - {value}
                    </option>
                  ))}
                </Form.Control>
              </Form.Group>
            )}
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.registerRevoke")}
              </Form.Label>
              <span className="tw-flex tw-items-center tw-gap-4">
                <Form.Check
                  checked={status}
                  type="radio"
                  label={t(locale, "nextgenActions.admin.form.register")}
                  name="statusRadio"
                  onChange={() => {
                    setStatus(true);
                  }}
                />
                <Form.Check
                  checked={status === false}
                  type="radio"
                  label={t(locale, "nextgenActions.admin.form.revoke")}
                  name="statusRadio"
                  onChange={() => {
                    setStatus(false);
                  }}
                />
              </span>
            </Form.Group>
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
            error={contractWrite}
          />
        </Col>
      </Row>
    </Container>
  );
}
