"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import "@/i18n/namespaces/nextgen-gallery";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { NULL_MERKLE } from "@/constants/constants";
import type { ApiNextgenAllowlistPhase } from "@/generated/models/ApiNextgenAllowlistPhase";
import { ApiNextgenAllowlistPhaseAlTypeEnum } from "@/generated/models/ApiNextgenAllowlistPhase";
import { commonApiFetch } from "@/services/api/common-api";
import { useEffect, useState } from "react";
import { FunctionSelectors } from "../nextgen_contracts";
import type { PhaseTimes } from "../nextgen_entities";
import {
  getCollectionIdsForAddress,
  useCollectionAdmin,
  useCollectionIndex,
  useCollectionPhases,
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

const MARKLE_ZERO_PATTERN = /^0x0+$/;

export default function NextGenAdminSetPhases(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.SET_COLLECTION_PHASES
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
  const [publicStartTime, setPublicStartTime] = useState("");
  const [publicEndTime, setPublicEndTime] = useState("");
  const [onChainMerkleRoot, setOnChainMerkleRoot] = useState("");
  const [selectedAllowlist, setSelectedAllowlist] =
    useState<ApiNextgenAllowlistPhase>();

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [availableAllowlistCollections, setAvailableAllowlistCollections] =
    useState<ApiNextgenAllowlistPhase[]>([]);

  useEffect(() => {
    if (collectionID) {
      void commonApiFetch<ApiNextgenAllowlistPhase[]>({
        endpoint: `nextgen/allowlist_phases/${collectionID}`,
      })
        .then(setAvailableAllowlistCollections)
        .catch((cause: unknown) => {
          console.error("Unable to load NextGen allowlist phases", cause);
        });
    }
  }, [collectionID]);

  useCollectionPhases(collectionID, (data: PhaseTimes) => {
    if (collectionID) {
      if (MARKLE_ZERO_PATTERN.test(data.merkle_root)) {
        setOnChainMerkleRoot("");
      } else {
        setOnChainMerkleRoot(data.merkle_root);
      }
      setPublicStartTime(data.public_start_time.toString());
      setPublicEndTime(data.public_end_time.toString());
    }
  });

  useEffect(() => {
    if (onChainMerkleRoot && collectionID) {
      const selected = availableAllowlistCollections.find(
        (c) => c.merkle_root === onChainMerkleRoot
      );
      setSelectedAllowlist(selected);
    }
  }, [onChainMerkleRoot, collectionID]);

  function clear() {
    setSelectedAllowlist(undefined);
    setPublicStartTime("");
    setPublicEndTime("");
    setErrors([]);
    contractWrite.reset();
  }

  const contractWrite = useMinterContractWrite("setCollectionPhases", () => {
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
    if (!publicStartTime) {
      errors.push(t(locale, "nextgenActions.admin.form.required.publicStart"));
    }
    if (!publicEndTime) {
      errors.push(t(locale, "nextgenActions.admin.form.required.publicEnd"));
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
          selectedAllowlist?.start_time ?? publicStartTime,
          selectedAllowlist?.end_time ?? publicStartTime,
          publicStartTime,
          publicEndTime,
          selectedAllowlist?.merkle_root ?? NULL_MERKLE,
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
        title={t(locale, "nextgenActions.admin.form.setPhases")}
      />
      <Row className="tw-pt-4">
        <Col>
          <Form>
            <NextGenCollectionIdFormGroup
              collection_id={collectionID}
              collection_ids={collectionIds}
              onChange={(id) => {
                clear();
                setCollectionID(id);
              }}
            />
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.roots")}
              </Form.Label>
              <Form.Select
                value={selectedAllowlist?.merkle_root ?? ""}
                onChange={(e) => {
                  const merkleRoot = e.target.value;
                  const selected = availableAllowlistCollections.find(
                    (c) => c.merkle_root === merkleRoot
                  );
                  setSelectedAllowlist(selected);
                }}
              >
                <option value="">
                  {t(locale, "nextgenActions.admin.form.nullRoot")}
                </option>
                {availableAllowlistCollections.map((c) => (
                  <option
                    key={`merkle-collection-${c.merkle_root}`}
                    value={c.merkle_root}
                  >
                    {c.phase} - {c.merkle_root}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
            {selectedAllowlist && (
              <Form.Group className="tw-mb-4">
                <span className="tw-flex tw-items-center tw-gap-4">
                  <Form.Check
                    disabled
                    checked={
                      selectedAllowlist?.al_type ===
                      ApiNextgenAllowlistPhaseAlTypeEnum.Allowlist
                    }
                    type="radio"
                    label={t(locale, "nextgenGallery.labelAllowlist")}
                    name="hasAllowlistRadio"
                  />
                  <Form.Check
                    disabled
                    checked={
                      selectedAllowlist?.al_type ===
                      ApiNextgenAllowlistPhaseAlTypeEnum.ExternalBurn
                    }
                    type="radio"
                    label={t(locale, "nextgenActions.admin.form.burnList")}
                    name="hasAllowlistRadio"
                  />
                </span>
              </Form.Group>
            )}
            {selectedAllowlist && (
              <>
                <Form.Group className="tw-mb-4">
                  <Form.Label>
                    {t(locale, "nextgenActions.admin.form.allowStart")}
                  </Form.Label>
                  <Form.Control
                    disabled
                    type="integer"
                    placeholder={t(locale, "nextgenActions.admin.form.epoch")}
                    value={selectedAllowlist?.start_time}
                  />
                </Form.Group>
                <Form.Group className="tw-mb-4">
                  <Form.Label>
                    {t(locale, "nextgenActions.admin.form.allowEnd")}
                  </Form.Label>
                  <Form.Control
                    disabled
                    type="integer"
                    placeholder={t(locale, "nextgenActions.admin.form.epoch")}
                    value={selectedAllowlist?.end_time}
                  />
                </Form.Group>
              </>
            )}
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.publicStart")}
              </Form.Label>
              <Form.Control
                type="integer"
                placeholder={t(locale, "nextgenActions.admin.form.epoch")}
                value={publicStartTime}
                onChange={(e) => setPublicStartTime(e.target.value)}
              />
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.publicEnd")}
              </Form.Label>
              <Form.Control
                type="integer"
                placeholder={t(locale, "nextgenActions.admin.form.epoch")}
                value={publicEndTime}
                onChange={(e) => setPublicEndTime(e.target.value)}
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
