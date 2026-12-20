"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import { useEffect, useState } from "react";
import {
  useGlobalAdmin,
  useFunctionAdmin,
  useCollectionIndex,
  useCollectionAdmin,
  getCollectionIdsForAddress,
  useCollectionAdditionalData,
  useCoreContractWrite,
  useParsedCollectionIndex,
} from "../nextgen_helpers";
import { FunctionSelectors } from "../nextgen_contracts";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";
import type { AdditionalData } from "../nextgen_entities";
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

export default function NextGenAdminSetData(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.SET_COLLECTION_DATA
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
  const [artistAddress, setArtistAddress] = useState("");
  const [maxPurchases, setMaxPurchases] = useState("");
  const [totalSupply, setTotalSupply] = useState("");
  const [finalSupplyTime, setFinalSupplyTime] = useState("");

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useCollectionAdditionalData(collectionID, (data: AdditionalData) => {
    if (collectionID) {
      setArtistAddress(data.artist_address);
      setMaxPurchases(data.max_purchases.toString());
      setTotalSupply(data.total_supply.toString());
      setFinalSupplyTime(data.final_supply_after_mint.toString());
    }
  });

  const contractWrite = useCoreContractWrite("setCollectionData", () => {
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
    if (!artistAddress) {
      errors.push(t(locale, "nextgenActions.admin.form.required.artistEth"));
    }
    if (!maxPurchases) {
      errors.push(t(locale, "nextgenActions.admin.form.required.max"));
    }
    if (!totalSupply || parseInt(totalSupply) < 1) {
      errors.push(t(locale, "nextgenActions.admin.form.required.supply"));
    }
    if (!finalSupplyTime) {
      errors.push(t(locale, "nextgenActions.admin.form.required.reduce"));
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
          artistAddress,
          maxPurchases,
          totalSupply,
          finalSupplyTime,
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
        title={t(locale, "nextgenActions.admin.form.setData")}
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
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.artistAddress")}
              value={artistAddress}
              setValue={setArtistAddress}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.max")}
              value={maxPurchases}
              setValue={setMaxPurchases}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.total")}
              value={totalSupply}
              setValue={setTotalSupply}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.reduce")}
              value={finalSupplyTime}
              setValue={setFinalSupplyTime}
            />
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
