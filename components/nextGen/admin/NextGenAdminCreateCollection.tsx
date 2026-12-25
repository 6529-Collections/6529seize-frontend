"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-actions";
import "@/i18n/namespaces/nextgen-gallery";
import { NULL_MERKLE } from "@/constants/constants";
import { useEffect, useState } from "react";
import { useCoreContractWrite } from "../nextgen_helpers";
import NextGenContractWriteStatus from "../NextGenContractWriteStatus";
import { printAdminErrors } from "./NextGenAdmin";
import {
  Button,
  Col,
  Container,
  Form,
  NextGenAdminHeadingRow,
  NextGenAdminScriptsFormGroup,
  NextGenAdminTextFormGroup,
  Row,
} from "./NextGenAdminShared";

interface Props {
  close: () => void;
}

export default function NextGenAdminCreateCollection(props: Readonly<Props>) {
  const locale = useBrowserLocale();
  const [collectionName, setCollectionName] = useState("");
  const [artist, setArtist] = useState("");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [license, setLicense] = useState("");
  const [baseURI, setBaseURI] = useState("");
  const [library, setLibrary] = useState("");
  const [dependencyScript, setDependencyScript] = useState<string>(NULL_MERKLE);
  const [scripts, setScripts] = useState<string[]>([]);

  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const contractWrite = useCoreContractWrite("createCollection", () => {
    setSubmitting(false);
    setLoading(false);
  });

  function submit() {
    setLoading(true);
    contractWrite.reset();
    const errors = [];
    if (!collectionName) {
      errors.push(t(locale, "nextgenActions.admin.form.required.name"));
    }
    if (!artist) {
      errors.push(t(locale, "nextgenActions.admin.form.required.artist"));
    }
    if (!description) {
      errors.push(t(locale, "nextgenActions.admin.form.required.description"));
    }
    if (!website) {
      errors.push(t(locale, "nextgenActions.admin.form.required.website"));
    }
    if (!license) {
      errors.push(t(locale, "nextgenActions.admin.form.required.license"));
    }
    if (!baseURI) {
      errors.push(t(locale, "nextgenActions.admin.form.required.base"));
    }
    if (!library) {
      errors.push(t(locale, "nextgenActions.admin.form.required.library"));
    }
    if (!dependencyScript) {
      errors.push(t(locale, "nextgenActions.admin.form.required.dependency"));
    }
    if (scripts.length === 0) {
      errors.push(t(locale, "nextgenActions.admin.form.required.script"));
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
          collectionName,
          artist,
          description,
          website,
          license,
          baseURI,
          library,
          dependencyScript,
          scripts,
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
        title={t(locale, "nextgenActions.admin.form.create")}
        close={props.close}
      />
      <Row className="tw-pt-4">
        <Col>
          <Form>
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
              title={t(locale, "nextgenActions.admin.form.base")}
              value={baseURI}
              setValue={setBaseURI}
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
            <NextGenAdminScriptsFormGroup
              scripts={scripts}
              setScripts={setScripts}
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
