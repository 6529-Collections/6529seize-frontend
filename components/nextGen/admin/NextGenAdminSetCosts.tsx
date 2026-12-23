"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import { ANY_COLLECTION } from "@/components/delegation/delegation-constants";
import { useEffect, useState } from "react";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { FunctionSelectors } from "../nextgen_contracts";
import type { MintingDetails } from "../nextgen_entities";
import {
  getCollectionIdsForAddress,
  useCollectionAdmin,
  useCollectionCosts,
  useCollectionIndex,
  useFunctionAdmin,
  useGlobalAdmin,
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
  NextGenAdminHeadingRow,
  NextGenCollectionIdFormGroup,
  Row,
} from "./NextGenAdminShared";

interface Props {
  close: () => void;
}

export default function NextGenAdminSetCosts(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.SET_COLLECTION_COSTS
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
  const [collectionStartCost, setCollectionStartCost] = useState("");
  const [collectionEndCost, setCollectionEndCost] = useState("");
  const [rate, setRate] = useState("");
  const [timePeriod, setTimePeriod] = useState("");
  const [salesOption, setSalesOption] = useState("");
  const [delegationAddress, setDelegationAddress] = useState(
    ANY_COLLECTION.contract
  );

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useCollectionCosts(collectionID, (data: MintingDetails) => {
    if (collectionID) {
      setCollectionStartCost(data.mint_cost.toString());
      setCollectionEndCost(data.end_mint_cost.toString());
      setRate(data.rate.toString());
      setTimePeriod(data.time_period.toString());
      setSalesOption(data.sales_option.toString());
      setDelegationAddress(data.del_address);
    }
  });

  const contractWrite = useMinterContractWrite("setCollectionCosts", () => {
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
    if (!collectionStartCost) {
      errors.push(t(locale, "nextgenActions.admin.form.required.startPrice"));
    }
    if (!collectionEndCost) {
      errors.push(t(locale, "nextgenActions.admin.form.required.endPrice"));
    }
    if (!rate) {
      errors.push(t(locale, "nextgenActions.admin.form.required.rate"));
    }
    if (!timePeriod) {
      errors.push(t(locale, "nextgenActions.admin.form.required.period"));
    }
    if (!salesOption) {
      errors.push(t(locale, "nextgenActions.admin.form.required.model"));
    }
    if (!delegationAddress) {
      errors.push(t(locale, "nextgenActions.admin.form.required.delegation"));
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
          collectionStartCost,
          collectionEndCost,
          rate,
          timePeriod,
          salesOption,
          delegationAddress,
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
        title={t(locale, "nextgenActions.admin.form.setCosts")}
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
                {t(locale, "nextgenActions.admin.form.startPrice")}
              </Form.Label>
              <Form.Control
                type="integer"
                placeholder={t(locale, "nextgenActions.admin.form.wei")}
                value={collectionStartCost}
                onChange={(e) => setCollectionStartCost(e.target.value)}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.endPrice")}
              </Form.Label>
              <Form.Control
                type="integer"
                placeholder={t(locale, "nextgenActions.admin.form.wei")}
                value={collectionEndCost}
                onChange={(e) => setCollectionEndCost(e.target.value)}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.rate")}
              </Form.Label>
              <Form.Control
                type="integer"
                placeholder={t(locale, "nextgenActions.admin.form.rateHint")}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.period")}
              </Form.Label>
              <Form.Control
                type="integer"
                placeholder={t(locale, "nextgenActions.admin.form.timeHint")}
                value={timePeriod}
                onChange={(e) => setTimePeriod(e.target.value)}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.model")}
              </Form.Label>
              <Form.Control
                type="integer"
                placeholder={t(locale, "nextgenActions.admin.form.modelHint")}
                value={salesOption}
                onChange={(e) => setSalesOption(e.target.value)}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.delegation")}
              </Form.Label>
              <Form.Control
                type="integer"
                placeholder="0x..."
                value={delegationAddress}
                onChange={(e) => setDelegationAddress(e.target.value)}
              />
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
            error={contractWrite.error}
          />
        </Col>
      </Row>
    </Container>
  );
}
