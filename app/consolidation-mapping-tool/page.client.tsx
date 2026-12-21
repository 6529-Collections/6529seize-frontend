"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/network-browse";

import ConsolidationMappingTool from "@/components/mapping-tools/ConsolidationMappingTool";
import { useSetTitle } from "@/contexts/TitleContext";
import MappingToolInstructions from "@/components/mapping-tools/MappingToolInstructions";
import styles from "@/styles/Home.module.css";

export default function ConsolidationMappingToolPage() {
  const locale = useBrowserLocale();

  useSetTitle("Consolidation Mapping Tool | Tools");

  return (
    <main className={`${styles["main"]} tailwind-scope`}>
      <div className="tw-w-full tw-px-3">
        <div className="tw-mx-auto tw-w-full tw-px-3 sm:tw-max-w-[540px] md:tw-max-w-[720px] lg:tw-max-w-[960px] min-[1200px]:tw-max-w-[1050px] min-[1300px]:tw-max-w-[1150px] min-[1400px]:tw-max-w-[1250px] min-[1500px]:tw-max-w-[1280px]">
          <div className="-tw-mx-3 tw-flex tw-flex-wrap tw-pt-4">
            <div className="tw-w-full tw-px-3 md:tw-ml-[8.333333%] md:tw-w-10/12 lg:tw-ml-[16.666667%] lg:tw-w-8/12">
              <h1 className="tw-text-center">
                {t(locale, "networkBrowse.consolidationMappingTool")}
              </h1>
            </div>
          </div>
          <div className="-tw-mx-3 tw-flex tw-flex-wrap tw-pt-2">
            <div className="tw-w-full tw-px-3 md:tw-ml-[8.333333%] md:tw-w-10/12 lg:tw-ml-[16.666667%] lg:tw-w-8/12">
              <h5>{t(locale, "networkBrowse.overview")}</h5>
            </div>
          </div>
          <div className="-tw-mx-3 tw-flex tw-flex-wrap">
            <div className="tw-w-full tw-px-3 md:tw-ml-[8.333333%] md:tw-w-10/12 lg:tw-ml-[16.666667%] lg:tw-w-8/12">
              The Consolidation Mapping tool allows anyone to easily upload a
              CSV file with addresses and balances to receive consolidated
              addresses in return (from the NFTDelegation contract).{" "}
              <a href="#how-to-use">
                {t(locale, "networkBrowse.howToUseThisToolQuestion")}
              </a>
            </div>
          </div>
          <div className="-tw-mx-3 tw-flex tw-flex-wrap">
            <div className="tw-w-full tw-px-3 sm:tw-ml-[8.333333%] sm:tw-w-10/12 md:tw-ml-[16.666667%] md:tw-w-8/12 lg:tw-ml-[25%] lg:tw-w-6/12">
              <div className="tw-py-5">
                <ConsolidationMappingTool />
              </div>
            </div>
          </div>
        </div>
      </div>
      <MappingToolInstructions url="https://6529bucket.s3.eu-west-1.amazonaws.com/seize_html/consolidation-mapping-tool/how-to-use.html" />
    </main>
  );
}
