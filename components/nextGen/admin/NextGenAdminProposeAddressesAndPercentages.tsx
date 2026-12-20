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
  getCollectionIdsForAddress,
  useMinterContractWrite,
  useParsedCollectionIndex,
} from "../nextgen_helpers";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";
import { printAdminErrors } from "./NextGenAdminErrors";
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

export enum ProposalType {
  PRIMARY = "Primary",
  SECONDARY = "Secondary",
}

interface Props {
  type: ProposalType;
  close: () => void;
}

function getFunctionSelector(type: ProposalType) {
  switch (type) {
    case ProposalType.PRIMARY:
      return FunctionSelectors.PROPOSE_PRIMARY_ADDRESSES_AND_PERCENTAGES;
    case ProposalType.SECONDARY:
      return FunctionSelectors.PROPOSE_SECONDARY_ADDRESSES_AND_PERCENTAGES;
    default:
      return "";
  }
}

export default function NextGenAdminProposeAddressesAndPercentages(
  props: Readonly<Props>
) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    getFunctionSelector(props.type)
  );

  const collectionIndex = useCollectionIndex();
  const parsedCollectionIndex = useParsedCollectionIndex(collectionIndex);
  const collectionIds = getCollectionIdsForAddress(
    globalAdmin.data === true,
    functionAdmin.data === true,
    undefined,
    parsedCollectionIndex
  );

  const [collectionID, setCollectionID] = useState("");
  const [address1, setAddress1] = useState("");
  const [address2, setAddress2] = useState("");
  const [address3, setAddress3] = useState("");
  const [percentage1, setPercentage1] = useState("");
  const [percentage2, setPercentage2] = useState("");
  const [percentage3, setPercentage3] = useState("");

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function getFunctionName() {
    switch (props.type) {
      case ProposalType.PRIMARY:
        return "proposePrimaryAddressesAndPercentages";
      case ProposalType.SECONDARY:
        return "proposeSecondaryAddressesAndPercentages";
      default:
        return "";
    }
  }

  const contractWrite = useMinterContractWrite(getFunctionName(), () => {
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
        t(locale, "nextgenActions.admin.form.required.primaryAddress", {
          index: "1",
        })
      );
    }
    if (!address2) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.primaryAddress", {
          index: "2",
        })
      );
    }
    if (!address3) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.primaryAddress", {
          index: "3",
        })
      );
    }
    if (!percentage1) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.percent", { index: "1" })
      );
    }
    if (!percentage2) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.percent", { index: "2" })
      );
    }
    if (!percentage3) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.percent", { index: "3" })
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
        args: [
          collectionID,
          address1,
          address2,
          address3,
          percentage1,
          percentage2,
          percentage3,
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
        close={props.close}
        title={
          props.type === ProposalType.PRIMARY
            ? t(locale, "nextgenActions.admin.form.proposePrimary")
            : t(locale, "nextgenActions.admin.form.proposeSecondary")
        }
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
              title={
                props.type === ProposalType.PRIMARY
                  ? t(locale, "nextgenActions.admin.form.primaryAddress", {
                      index: "1",
                    })
                  : t(locale, "nextgenActions.admin.form.secondaryAddress", {
                      index: "1",
                    })
              }
              value={address1}
              setValue={setAddress1}
            />
            <NextGenAdminTextFormGroup
              title={
                props.type === ProposalType.PRIMARY
                  ? t(locale, "nextgenActions.admin.form.primaryAddress", {
                      index: "2",
                    })
                  : t(locale, "nextgenActions.admin.form.secondaryAddress", {
                      index: "2",
                    })
              }
              value={address2}
              setValue={setAddress2}
            />
            <NextGenAdminTextFormGroup
              title={
                props.type === ProposalType.PRIMARY
                  ? t(locale, "nextgenActions.admin.form.primaryAddress", {
                      index: "3",
                    })
                  : t(locale, "nextgenActions.admin.form.secondaryAddress", {
                      index: "3",
                    })
              }
              value={address3}
              setValue={setAddress3}
            />
            <NextGenAdminTextFormGroup
              title={
                props.type === ProposalType.PRIMARY
                  ? t(locale, "nextgenActions.admin.form.primaryPercent", {
                      index: "1",
                    })
                  : t(locale, "nextgenActions.admin.form.secondaryPercent", {
                      index: "1",
                    })
              }
              value={percentage1}
              setValue={setPercentage1}
            />
            <NextGenAdminTextFormGroup
              title={
                props.type === ProposalType.PRIMARY
                  ? t(locale, "nextgenActions.admin.form.primaryPercent", {
                      index: "2",
                    })
                  : t(locale, "nextgenActions.admin.form.secondaryPercent", {
                      index: "2",
                    })
              }
              value={percentage2}
              setValue={setPercentage2}
            />
            <NextGenAdminTextFormGroup
              title={
                props.type === ProposalType.PRIMARY
                  ? t(locale, "nextgenActions.admin.form.primaryPercent", {
                      index: "3",
                    })
                  : t(locale, "nextgenActions.admin.form.secondaryPercent", {
                      index: "3",
                    })
              }
              value={percentage3}
              setValue={setPercentage3}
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
