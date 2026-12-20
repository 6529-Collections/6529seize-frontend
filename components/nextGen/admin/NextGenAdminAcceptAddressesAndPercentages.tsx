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
  useCollectionAdmin,
  getCollectionIdsForAddress,
  useMinterContractWrite,
  useParsedCollectionIndex,
} from "../nextgen_helpers";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";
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

interface AddressPercentage {
  address: string;
  percentage: string;
}

export default function NextGenAdminAcceptAddressesAndPercentages(
  props: Readonly<Props>
) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.ACCEPT_ADDRESSES_AND_PERCENTAGES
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
    collectionAdmin?.data,
    parsedCollectionIndex
  );

  const [collectionID, setCollectionID] = useState("");
  const [primaryStatus, setPrimaryStatus] = useState<boolean>(false);
  const [secondaryStatus, setSecondaryStatus] = useState<boolean>(false);

  const [primary1, setPrimary1] = useState<AddressPercentage>();
  const [primary2, setPrimary2] = useState<AddressPercentage>();
  const [primary3, setPrimary3] = useState<AddressPercentage>();

  const [secondary1, setSecondary1] = useState<AddressPercentage>();
  const [secondary2, setSecondary2] = useState<AddressPercentage>();
  const [secondary3, setSecondary3] = useState<AddressPercentage>();

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const primaryRead = useReadContract({
    address: NEXTGEN_MINTER[NEXTGEN_CHAIN_ID] as `0x${string}`,
    abi: NEXTGEN_MINTER.abi,
    chainId: NEXTGEN_CHAIN_ID,
    functionName: "retrievePrimaryAddressesAndPercentages",
    args: [collectionID],
    query: {
      enabled: !!collectionID,
    },
  });

  useEffect(() => {
    const d = primaryRead.data as readonly unknown[] | undefined;
    if (!d) return;
    setPrimary1({
      address: String(d[0]),
      percentage: `${d[3]} %`,
    });
    setPrimary2({
      address: String(d[1]),
      percentage: `${d[4]} %`,
    });
    setPrimary3({
      address: String(d[2]),
      percentage: `${d[5]} %`,
    });
    setPrimaryStatus(d[6] as boolean);
  }, [primaryRead.data]);

  const secondaryRead = useReadContract({
    address: NEXTGEN_MINTER[NEXTGEN_CHAIN_ID] as `0x${string}`,
    abi: NEXTGEN_MINTER.abi,
    chainId: NEXTGEN_CHAIN_ID,
    functionName: "retrieveSecondaryAddressesAndPercentages",
    args: [collectionID],
    query: {
      enabled: !!collectionID,
    },
  });

  useEffect(() => {
    const d = secondaryRead.data as readonly unknown[] | undefined;
    if (!d) return;
    setSecondary1({
      address: String(d[0]),
      percentage: `${d[3]} %`,
    });
    setSecondary2({
      address: String(d[1]),
      percentage: `${d[4]} %`,
    });
    setSecondary3({
      address: String(d[2]),
      percentage: `${d[5]} %`,
    });
    setSecondaryStatus(d[6] as boolean);
  }, [secondaryRead.data]);

  const contractWrite = useMinterContractWrite(
    "acceptAddressesAndPercentages",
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
    if (primaryStatus === undefined) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.primaryStatus")
      );
    }
    if (secondaryStatus === undefined) {
      errors.push(
        t(locale, "nextgenActions.admin.form.required.secondaryStatus")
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
        args: [collectionID, primaryStatus, secondaryStatus],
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
        title={t(locale, "nextgenActions.admin.form.acceptAddresses")}
        close={props.close}
      />
      <Row className="tw-pt-4">
        <Col>
          <Form>
            <NextGenCollectionIdFormGroup
              collection_id={collectionID}
              collection_ids={collectionIds}
              onChange={(id) => {
                setPrimary1(undefined);
                setPrimary2(undefined);
                setPrimary3(undefined);
                setSecondary1(undefined);
                setSecondary2(undefined);
                setSecondary3(undefined);
                setPrimaryStatus(false);
                setSecondaryStatus(false);
                setCollectionID(id);
              }}
            />
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.primary", { index: "1" })}
              </Form.Label>
              <Row>
                <Col xs={9}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.primaryAddress",
                      { index: "1" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(primary1?.address && { value: primary1.address })}
                  />
                </Col>
                <Col xs={3}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.primaryPercent",
                      { index: "1" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(primary1?.percentage && {
                      value: primary1.percentage,
                    })}
                  />
                </Col>
              </Row>
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.primary", { index: "2" })}
              </Form.Label>
              <Row>
                <Col xs={9}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.primaryAddress",
                      { index: "2" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(primary2?.address && { value: primary2.address })}
                  />
                </Col>
                <Col xs={3}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.primaryPercent",
                      { index: "2" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(primary2?.percentage && {
                      value: primary2.percentage,
                    })}
                  />
                </Col>
              </Row>
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.primary", { index: "3" })}
              </Form.Label>
              <Row>
                <Col xs={9}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.primaryAddress",
                      { index: "3" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(primary3?.address && { value: primary3.address })}
                  />
                </Col>
                <Col xs={3}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.primaryPercent",
                      { index: "3" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(primary3?.percentage && {
                      value: primary3.percentage,
                    })}
                  />
                </Col>
              </Row>
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.secondary", {
                  index: "1",
                })}
              </Form.Label>
              <Row>
                <Col xs={9}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.secondaryAddress",
                      { index: "1" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(secondary1?.address && { value: secondary1.address })}
                  />
                </Col>
                <Col xs={3}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.secondaryPercent",
                      { index: "1" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(secondary1?.percentage && {
                      value: secondary1.percentage,
                    })}
                  />
                </Col>
              </Row>
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.secondary", {
                  index: "2",
                })}
              </Form.Label>
              <Row>
                <Col xs={9}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.secondaryAddress",
                      { index: "2" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(secondary2?.address && { value: secondary2.address })}
                  />
                </Col>
                <Col xs={3}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.secondaryPercent",
                      { index: "2" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(secondary2?.percentage && {
                      value: secondary2.percentage,
                    })}
                  />
                </Col>
              </Row>
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.secondary", {
                  index: "3",
                })}
              </Form.Label>
              <Row>
                <Col xs={9}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.secondaryAddress",
                      { index: "3" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(secondary3?.address && { value: secondary3.address })}
                  />
                </Col>
                <Col xs={3}>
                  <Form.Control
                    type="text"
                    disabled={true}
                    aria-label={t(
                      locale,
                      "nextgenActions.admin.form.secondaryPercent",
                      { index: "3" }
                    )}
                    placeholder={t(
                      locale,
                      "nextgenActions.admin.selectCollection"
                    )}
                    {...(secondary3?.percentage && {
                      value: secondary3.percentage,
                    })}
                  />
                </Col>
              </Row>
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.primaryStatus")}
              </Form.Label>
              <span className="tw-flex tw-items-center tw-gap-4">
                <Form.Check
                  checked={primaryStatus}
                  type="radio"
                  label={t(locale, "nextgenActions.admin.form.accept")}
                  name="primaryRadio"
                  onChange={() => {
                    setPrimaryStatus(true);
                  }}
                />
                <Form.Check
                  checked={primaryStatus === false}
                  type="radio"
                  label={t(locale, "nextgenActions.admin.form.reject")}
                  name="primaryRadio"
                  onChange={() => {
                    setPrimaryStatus(false);
                  }}
                />
              </span>
            </Form.Group>
            <Form.Group className="tw-mb-4">
              <Form.Label>
                {t(locale, "nextgenActions.admin.form.secondaryStatus")}
              </Form.Label>
              <span className="tw-flex tw-items-center tw-gap-4">
                <Form.Check
                  checked={secondaryStatus}
                  type="radio"
                  label={t(locale, "nextgenActions.admin.form.accept")}
                  name="secondaryRadio"
                  onChange={() => {
                    setSecondaryStatus(true);
                  }}
                />
                <Form.Check
                  checked={secondaryStatus === false}
                  type="radio"
                  label={t(locale, "nextgenActions.admin.form.reject")}
                  name="secondaryRadio"
                  onChange={() => {
                    setSecondaryStatus(false);
                  }}
                />
              </span>
            </Form.Group>
            {!loading && errors.length > 0 && (
              <div className="tw-mb-4">
                <ul>
                  {errors.map((error) => (
                    <li
                      key={`error-${error.replaceAll("", " ")}`}
                      className="tw-text-error"
                    >
                      {error}
                    </li>
                  ))}
                </ul>
              </div>
            )}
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
