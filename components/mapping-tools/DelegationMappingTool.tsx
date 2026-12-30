"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-display";

import NativeSelect from "@/components/utils/select/NativeSelect";

import {
  DELEGATION_USE_CASES,
  SUPPORTED_COLLECTIONS,
} from "@/components/delegation/delegation-constants";
import { apiUrl } from "@/services/api/api-endpoints";
import { DELEGATION_ALL_ADDRESS, MEMES_CONTRACT } from "@/constants/constants";
import type { ApiDelegationPage } from "@/generated/models/ApiDelegationPage";
import { areEqualAddresses } from "@/helpers/Helpers";
import { fetchAllPages } from "@/services/6529api";
import { useEffect, useState } from "react";
import {
  MappingToolError,
  type MappingToolErrorKind,
  MappingToolSubmitButton,
  MappingToolUpload,
} from "./MappingToolControls";
import { buildCsv } from "@/helpers/csv-export.helpers";
import { parseCsvFile } from "./mappingToolCsv";
import { downloadCsvFile } from "./mappingToolDownload";
import styles from "./MappingTool.module.css";

const MAPPING_SELECT_METRICS = {
  minHeight: 40,
  text: "base",
  leading: "6",
} as const;

export default function DelegationMappingTool() {
  const locale = useBrowserLocale();

  const [file, setFile] = useState<File | undefined>();
  const [collection, setCollection] = useState<string>("0");
  const [useCase, setUseCase] = useState<number>(0);
  const [processing, setProcessing] = useState(false);
  const [delegations, setDelegations] = useState<ApiDelegationPage["data"]>([]);

  const [csvData, setCsvData] = useState<string[]>([]);
  const [error, setError] = useState<MappingToolErrorKind | null>(null);
  function failProcessing(kind: MappingToolErrorKind) {
    setError(kind);
    setProcessing(false);
  }

  function submit() {
    setError(null);
    setProcessing(true);

    const useCaseFilter = `&use_case=1,${useCase}`;
    const collectionFilter = `&collection=${DELEGATION_ALL_ADDRESS},${collection}`;
    const initialUrl = apiUrl(
      `/api/delegations?${useCaseFilter}${collectionFilter}`
    );

    fetchAllPages<ApiDelegationPage["data"][number]>(initialUrl)
      .then((loadedDelegations) => {
        setDelegations(loadedDelegations);
        if (file) {
          void parseCsvFile(
            file,
            (row) => row["_0"],
            setCsvData,
            () => failProcessing("fileReadFailed")
          );
        }
      })
      .catch(() => {
        failProcessing("dataLoadFailed");
      });
  }

  function getForAddress(address: string, collection: string, useCase: number) {
    const myDelegations = delegations.find(
      (d) =>
        areEqualAddresses(address, d.from_address) &&
        areEqualAddresses(collection, d.collection) &&
        useCase === d.use_case
    );
    return myDelegations;
  }

  useEffect(() => {
    const out: string[] = [];
    if (csvData.length > 0 && delegations.length > 0) {
      csvData.map((address) => {
        const memesUseCase = getForAddress(address, MEMES_CONTRACT, useCase);
        if (memesUseCase) {
          out.push(memesUseCase.to_address);
        } else {
          const memesAll = getForAddress(address, MEMES_CONTRACT, 1);
          if (memesAll) {
            out.push(memesAll.to_address);
          } else {
            const anyUseCase = getForAddress(
              address,
              DELEGATION_ALL_ADDRESS,
              useCase
            );
            if (anyUseCase) {
              out.push(anyUseCase.to_address);
            } else {
              const anyAll = getForAddress(address, DELEGATION_ALL_ADDRESS, 1);
              if (anyAll) {
                out.push(anyAll.to_address);
              } else {
                out.push(address);
              }
            }
          }
        }
      });
      downloadCsvFile(
        buildCsv(out.map((address) => [address.toLowerCase()])),
        "output.csv"
      );
      setProcessing(false);
    }
  }, [csvData]);

  return (
    <div className={styles["toolArea"]} id="mapping-tool-form">
      <MappingToolUpload fileName={file?.name} onFileSelected={setFile} />
      <div className="-tw-mx-3 tw-flex tw-flex-wrap tw-pt-4">
        <label className="tw-w-full tw-px-3" htmlFor="delegation-collection">
          {t(locale, "profileDisplay.selectCollectionLabel")}
        </label>
      </div>
      <div className="-tw-mx-3 tw-flex tw-flex-wrap tw-pt-2">
        <div className="tw-w-full tw-px-3">
          <NativeSelect
            id="delegation-collection"
            metrics={MAPPING_SELECT_METRICS}
            value={collection}
            onChange={(e) => {
              setCollection(e.target.value);
            }}
          >
            <option value="0" disabled>
              ...
            </option>
            {SUPPORTED_COLLECTIONS.map((sc) => {
              return (
                <option
                  key={`delegation-tool-select-collection-${sc.contract}`}
                  value={sc.contract}
                >
                  {sc.display}
                </option>
              );
            })}
          </NativeSelect>
        </div>
      </div>
      <div className="-tw-mx-3 tw-flex tw-flex-wrap tw-pt-4">
        <label className="tw-w-full tw-px-3" htmlFor="delegation-use-case">
          {t(locale, "profileDisplay.selectUseCaseLabel")}
        </label>
      </div>
      <div className="-tw-mx-3 tw-flex tw-flex-wrap tw-pt-2">
        <div className="tw-w-full tw-px-3">
          <NativeSelect
            id="delegation-use-case"
            metrics={MAPPING_SELECT_METRICS}
            value={useCase}
            onChange={(e) => {
              const newCase = Number.parseInt(e.target.value);
              setUseCase(newCase);
            }}
          >
            <option value={0} disabled>
              ...
            </option>
            {DELEGATION_USE_CASES.map((uc) => {
              return (
                <option
                  key={`delegation-tool-select-use-case-${uc.use_case}`}
                  value={uc.use_case}
                >
                  #{uc.use_case} - {uc.display}
                </option>
              );
            })}
          </NativeSelect>
        </div>
      </div>
      <div className="-tw-mx-3 tw-flex tw-flex-wrap tw-pt-4">
        <div className="tw-w-full tw-px-3 tw-text-sm tw-text-iron-400">
          {t(locale, "profileDisplay.delegationFallbackNote")}
        </div>
      </div>
      <MappingToolSubmitButton
        disabled={useCase === 0 || processing || !file}
        processing={processing}
        onSubmit={submit}
      />
      <MappingToolError error={error} />
    </div>
  );
}
