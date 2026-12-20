"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import { useReadContract } from "wagmi";
import { useEffect, useState } from "react";
import {
  FunctionSelectors,
  NEXTGEN_CHAIN_ID,
  NEXTGEN_MINTER,
} from "../nextgen_contracts";
import {
  useGlobalAdmin,
  useFunctionAdmin,
  useCollectionIndex,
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

export default function NextGenAdminSetSplits(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.SET_PRIMARY_AND_SECONDARY_SPLITS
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
  const [artistPrimary, setArtistPrimary] = useState("");
  const [teamPrimary, setTeamPrimary] = useState("");
  const [artistSecondary, setArtistSecondary] = useState("");
  const [teamSecondary, setTeamSecondary] = useState("");

  const primarySplitsRead = useReadContract({
    address: NEXTGEN_MINTER[NEXTGEN_CHAIN_ID] as `0x${string}`,
    abi: NEXTGEN_MINTER.abi,
    chainId: NEXTGEN_CHAIN_ID,
    functionName: "retrievePrimarySplits",
    args: [collectionID],
    query: {
      enabled: !!collectionID,
    },
  });

  useEffect(() => {
    const data = primarySplitsRead.data;
    if (data) {
      const d = data as string[];
      setArtistPrimary(d[0]!);
      setTeamPrimary(d[1]!);
    }
  }, [primarySplitsRead.data]);

  const secondarySplitsRead = useReadContract({
    address: NEXTGEN_MINTER[NEXTGEN_CHAIN_ID] as `0x${string}`,
    abi: NEXTGEN_MINTER.abi,
    chainId: NEXTGEN_CHAIN_ID,
    functionName: "retrieveSecondarySplits",
    args: [collectionID],
    query: {
      enabled: !!collectionID,
    },
  });

  useEffect(() => {
    const data = secondarySplitsRead.data;
    if (data) {
      const d = data as string[];
      setArtistSecondary(d[0]!);
      setTeamSecondary(d[1]!);
    }
  }, [secondarySplitsRead.data]);

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const contractWrite = useMinterContractWrite(
    "setPrimaryAndSecondarySplits",
    () => {
      setSubmitting(false);
      setLoading(false);
    }
  );

  function submit() {
    setLoading(true);
    contractWrite.reset();
    const errors = [];

    if (!collectionID) {
      errors.push(t(locale, "nextgenActions.admin.collectionRequired"));
    }
    if (!artistPrimary) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.artistPrimary")
      );
    }
    if (!teamPrimary) {
      errors.push(t(locale, "nextgenActions.admin.form.required.teamPrimary"));
    }
    if (!artistSecondary) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.artistSecondary")
      );
    }
    if (!teamSecondary) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.teamSecondary")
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
          artistPrimary,
          teamPrimary,
          artistSecondary,
          teamSecondary,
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
        title={t(locale, "nextgenActions.admin.form.setSplits")}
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
              title={t(locale, "nextgenActions.admin.form.artistPrimary")}
              value={artistPrimary}
              setValue={setArtistPrimary}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.teamPrimary")}
              value={teamPrimary}
              setValue={setTeamPrimary}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.artistSecondary")}
              value={artistSecondary}
              setValue={setArtistSecondary}
            />
            <NextGenAdminTextFormGroup
              title={t(locale, "nextgenActions.admin.form.teamSecondary")}
              value={teamSecondary}
              setValue={setTeamSecondary}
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
