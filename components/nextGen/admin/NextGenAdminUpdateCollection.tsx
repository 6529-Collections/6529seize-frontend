"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import "@/i18n/namespaces/nextgen-gallery";
import { useEffect, useState } from "react";
import { FunctionSelectors } from "../nextgen_contracts";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";
import {
  getCollectionIdsForAddress,
  useCoreContractWrite,
  useCollectionInfo,
  useCollectionLibraryAndScript,
  useCollectionAdmin,
  useCollectionIndex,
  useFunctionAdmin,
  useGlobalAdmin,
  useParsedCollectionIndex,
} from "../nextgen_helpers";
import type { Info, LibraryScript } from "../nextgen_entities";
import { printAdminErrors } from "./NextGenAdmin";
import {
  Button,
  Col,
  Container,
  Form,
  NextGenCollectionIdFormGroup,
  NextGenAdminHeadingRow,
  NextGenAdminScriptsFormGroup,
  NextGenAdminTextFormGroup,
  Row,
} from "./NextGenAdminShared";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";

export enum UpdateType {
  UPDATE_INFO,
  UPDATE_BASE_URI,
  UPDATE_SCRIPT,
}

interface Props {
  type: UpdateType;
  close: () => void;
}

const UPDATE_INFO_INDEX = 1000000;
const UPDATE_BASE_URI_INDEX = 999999;

export default function NextGenAdminUpdateCollection(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const account = useSeizeConnectContext();

  const globalAdmin = useGlobalAdmin(account.address as string);
  const functionAdmin = useFunctionAdmin(
    account.address as string,
    FunctionSelectors.UPDATE_COLLECTION_INFO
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
  const [collectionName, setCollectionName] = useState("");
  const [artist, setArtist] = useState("");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [license, setLicense] = useState("");
  const [baseURI, setBaseURI] = useState("");
  const [library, setLibrary] = useState("");
  const [dependencyScript, setDependencyScript] = useState<string>("");
  const [scriptIndex, setScriptIndex] = useState("");
  const [scripts, setScripts] = useState<string[]>([]);

  const [existingScripts, setExistingScripts] = useState<string[]>([]);

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useCollectionInfo(collectionID, (data: Info) => {
    setCollectionName(data.name);
    setArtist(data.artist);
    setDescription(data.description);
    setWebsite(data.website);
    setLicense(data.licence);
    setBaseURI(data.base_uri);
  });

  useCollectionLibraryAndScript(collectionID, (data: LibraryScript) => {
    if (collectionID) {
      setLibrary(data.library);
      setDependencyScript(data.dependency_script);
      if (props.type === UpdateType.UPDATE_SCRIPT) {
        setExistingScripts(data.script);
      } else {
        setScripts(data.script);
      }
    }
  });

  function getParams() {
    const params: (string | number | string[])[] = [];
    params.push(collectionID);
    params.push(collectionName);
    params.push(artist);
    params.push(description);
    params.push(website);
    params.push(license);
    params.push(baseURI);
    params.push(library);
    params.push(dependencyScript);

    if (props.type === UpdateType.UPDATE_INFO) {
      params.push(UPDATE_INFO_INDEX);
      params.push(scripts);
    } else if (props.type === UpdateType.UPDATE_BASE_URI) {
      params.push(UPDATE_BASE_URI_INDEX);
      params.push([]);
    } else if (props.type === UpdateType.UPDATE_SCRIPT) {
      params.push(scriptIndex);
      params.push(scripts);
    }

    return params;
  }

  const contractWrite = useCoreContractWrite("updateCollectionInfo", () => {
    setSubmitting(false);
    setLoading(false);
  });

  function submit(): void {
    setLoading(true);
    contractWrite.reset();
    const errors: string[] = validateInputs();

    if (errors.length > 0) {
      setErrors(errors);
      setLoading(false);
    } else {
      setErrors([]);
      setSubmitting(true);
    }
  }

  function validateInputs(): string[] {
    const errors: string[] = [];
    validateCommonInputs(errors);

    switch (props.type) {
      case UpdateType.UPDATE_INFO:
        validateUpdateInfoInputs(errors);
        validateUpdateBaseURI(errors);
        break;
      case UpdateType.UPDATE_BASE_URI:
        validateUpdateBaseURI(errors);
        break;
      case UpdateType.UPDATE_SCRIPT:
        validateUpdateScript(errors);
        break;
    }

    return errors;
  }

  function validateCommonInputs(errors: string[]): void {
    if (!collectionID) {
      errors.push(t(locale, "nextgenActions.admin.collectionRequired"));
    }
  }

  function validateUpdateInfoInputs(errors: string[]): void {
    const requiredFields: { value: string; message: string }[] = [
      {
        value: collectionName,
        message: t(locale, "nextgenActions.admin.form.required.name"),
      },
      {
        value: artist,
        message: t(locale, "nextgenActions.admin.form.required.artist"),
      },
      {
        value: description,
        message: t(locale, "nextgenActions.admin.form.required.description"),
      },
      {
        value: website,
        message: t(locale, "nextgenActions.admin.form.required.website"),
      },
      {
        value: license,
        message: t(locale, "nextgenActions.admin.form.required.license"),
      },
      {
        value: library,
        message: t(locale, "nextgenActions.admin.form.required.library"),
      },
    ];

    if (scripts.length === 0) {
      errors.push(t(locale, "nextgenActions.admin.form.required.scripts"));
    }

    requiredFields.forEach((field) => {
      if (!field.value) errors.push(field.message);
    });
  }

  function validateUpdateBaseURI(errors: string[]): void {
    if (!baseURI) {
      errors.push(t(locale, "nextgenActions.admin.form.required.base"));
    }
  }

  function validateUpdateScript(errors: string[]): void {
    if (scripts.length !== 1) {
      errors.push(t(locale, "nextgenActions.admin.form.required.oneScript"));
    }
    if (scriptIndex === undefined) {
      errors.push(t(locale, "nextgenActions.admin.form.required.index"));
    }
  }

  useEffect(() => {
    if (submitting) {
      const params = getParams();
      contractWrite.writeContract({
        ...contractWrite.params,
        args: params,
      });
    }
  }, [submitting]);

  useEffect(() => {
    if (contractWrite.isSuccess || contractWrite.isError) {
      setLoading(false);
      setSubmitting(false);
    }
  }, [contractWrite.isSuccess || contractWrite.isError]);

  function getTitle() {
    switch (props.type) {
      case UpdateType.UPDATE_INFO:
        return t(locale, "nextgenActions.admin.form.info");
      case UpdateType.UPDATE_BASE_URI:
        return t(locale, "nextgenActions.admin.form.uri");
      case UpdateType.UPDATE_SCRIPT:
        return t(locale, "nextgenActions.admin.form.script");
    }
  }
  return (
    <Container className="!tw-p-0">
      <NextGenAdminHeadingRow close={props.close} title={getTitle()} />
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
            {props.type === UpdateType.UPDATE_INFO && (
              <>
                <NextGenAdminTextFormGroup
                  title={t(locale, "nextgenActions.admin.form.name")}
                  value={collectionName}
                  setValue={setCollectionName}
                />
                <NextGenAdminTextFormGroup
                  title={t(locale, "nextgenGallery.token.artistLabel")}
                  value={artist}
                  setValue={setArtist}
                />
                <NextGenAdminTextFormGroup
                  title={t(locale, "common.description")}
                  value={description}
                  setValue={setDescription}
                />
                <NextGenAdminTextFormGroup
                  title={t(locale, "profileCms.header.website")}
                  value={website}
                  setValue={setWebsite}
                />
                <NextGenAdminTextFormGroup
                  title={t(locale, "nextgenGallery.details.licenseHeading")}
                  value={license}
                  setValue={setLicense}
                />
                <NextGenAdminTextFormGroup
                  title={t(locale, "nextgenGallery.details.libraryHeading")}
                  value={library}
                  setValue={setLibrary}
                />
                <NextGenAdminTextFormGroup
                  title={t(locale, "nextgenActions.admin.form.dependency")}
                  value={dependencyScript}
                  setValue={setDependencyScript}
                />
              </>
            )}
            {(props.type === UpdateType.UPDATE_INFO ||
              props.type === UpdateType.UPDATE_BASE_URI) && (
              <NextGenAdminTextFormGroup
                title={t(locale, "nextgenActions.admin.form.base")}
                value={baseURI}
                setValue={setBaseURI}
              />
            )}
            {props.type === UpdateType.UPDATE_SCRIPT && (
              <Form.Group className="tw-mb-4">
                <Form.Label>
                  {t(locale, "nextgenActions.admin.form.index")}
                </Form.Label>
                <Form.Control
                  type="text"
                  placeholder={t(locale, "nextgenActions.admin.form.indexHint")}
                  value={scriptIndex}
                  onChange={(e) => {
                    const i = e.target.value;
                    const index = Number(i);
                    setScriptIndex(i);
                    if (existingScripts.length > index) {
                      setScripts([existingScripts[index]!]);
                    } else {
                      setScripts([]);
                    }
                  }}
                />
              </Form.Group>
            )}
            {(props.type === UpdateType.UPDATE_INFO ||
              props.type === UpdateType.UPDATE_SCRIPT) && (
              <NextGenAdminScriptsFormGroup
                scripts={scripts}
                setScripts={setScripts}
              />
            )}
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
