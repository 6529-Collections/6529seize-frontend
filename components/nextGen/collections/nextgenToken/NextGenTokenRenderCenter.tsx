"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nextgen-gallery";
import NativeSelect from "@/components/utils/select/NativeSelect";
import Button from "@/components/utils/button/Button";
import { NEXTGEN_CHAIN_ID } from "@/components/nextGen/nextgen_contracts";
import { NEXTGEN_GENERATOR_BASE_URL } from "@/constants/constants";
import type { NextGenToken } from "@/entities/INextgen";
import { formatInteger } from "@/i18n/format";
import { openUrlInNewTab } from "@/helpers/open-url.helpers";
import { useState } from "react";
import { mainnet } from "wagmi/chains";
import NextGenTokenDownload, { Resolution } from "./NextGenTokenDownload";

export default function NextgenTokenRenderCenter(
  props: Readonly<{ token: NextGenToken }>
) {
  const locale = useBrowserLocale();
  return (
    <section>
      <h2 className="tw-mb-5 tw-mt-0 tw-text-xl tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-2xl">
        {t(locale, "nextgenGallery.displayOptions.centerHeading")}
      </h2>
      <section className="tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/80 tw-p-4 sm:tw-p-5">
        <div className="tw-grid tw-grid-cols-1 tw-gap-5 lg:tw-grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div>
            <h3 className="tw-mb-3 tw-mt-0 tw-text-base tw-font-semibold tw-text-white">
              {t(
                locale,
                "nextgenGallery.displayOptions.renderedVersionsHeading"
              )}
            </h3>
            <div className="tw-grid tw-grid-cols-1 tw-gap-2">
              <NextGenTokenDownload
                token={props.token}
                resolution={Resolution["1K"]}
              />
              <NextGenTokenDownload
                token={props.token}
                resolution={Resolution["2K"]}
              />
              <NextGenTokenDownload
                token={props.token}
                resolution={Resolution["4K"]}
              />
              <NextGenTokenDownload
                token={props.token}
                resolution={Resolution["8K"]}
              />
              <NextGenTokenDownload
                token={props.token}
                resolution={Resolution["16K"]}
              />
            </div>
          </div>
          <div className="tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-5 lg:tw-border-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-white/10 lg:tw-pl-5 lg:tw-pt-0">
            <h3 className="tw-mb-3 tw-mt-0 tw-text-base tw-font-semibold tw-text-white">
              {t(locale, "nextgenGallery.displayOptions.thumbnailOnlyHeading")}
            </h3>
            <div className="tw-grid tw-grid-cols-1 tw-gap-2">
              <NextGenTokenDownload
                token={props.token}
                resolution={Resolution["Thumbnail"]}
              />
              <NextGenTokenDownload
                token={props.token}
                resolution={Resolution["0.5K"]}
              />
            </div>
          </div>
        </div>
      </section>
      <div className="tw-mt-4">
        <CustomRender token={props.token} />
      </div>
    </section>
  );
}

function CustomRender(props: Readonly<{ token: NextGenToken }>) {
  const locale = useBrowserLocale();
  enum RenderType {
    ANIMATED = "Animated",
    STATIC = "Static",
  }
  enum ScriptVersion {
    FINAL = "Final",
    OG = "OG",
  }

  const [renderType, setRenderType] = useState<RenderType>(RenderType.ANIMATED);
  const [scriptVersion, setScriptVersion] = useState<ScriptVersion>(
    ScriptVersion.FINAL
  );
  const [height, setHeight] = useState<number | null>(null);

  function go() {
    const chainId = NEXTGEN_CHAIN_ID;
    let url = `${NEXTGEN_GENERATOR_BASE_URL}/${
      chainId === mainnet.id ? "mainnet" : "testnet"
    }/html/${props.token.id}`;

    const params = new URLSearchParams();
    if (renderType === RenderType.STATIC) {
      params.append("render_static", "true");
    }
    if (scriptVersion === ScriptVersion.OG) {
      params.append("render_og", "true");
    }
    if (height) {
      params.append("height", height.toString());
    }
    if (params.toString()) {
      url += `?${params.toString()}`;
    }
    openUrlInNewTab(url);
  }

  return (
    <section className="tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/80 tw-p-4 sm:tw-p-5">
      <h3 className="tw-mb-3 tw-mt-0 tw-text-lg tw-font-semibold tw-text-white">
        {t(locale, "nextgenGallery.displayOptions.customRenderHeading")}
      </h3>
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 sm:tw-grid-cols-2 lg:tw-grid-cols-[1fr_1fr_1.35fr_auto] lg:tw-items-end">
        <label className="tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-2">
          <span className="tw-text-sm tw-font-medium tw-text-iron-400">
            {t(locale, "nextgenGallery.displayOptions.renderTypeLabel")}
          </span>
          <NativeSelect
            value={renderType}
            onChange={(event) => {
              setRenderType(event.target.value as RenderType);
            }}
            metrics={{ text: "base" }}
            className="tw-[color-scheme:dark] tw-min-w-0 !tw-border-iron-500"
          >
            {Object.values(RenderType).map((type) => (
              <option
                key={type}
                value={type}
                className="tw-bg-black tw-text-white"
              >
                {type === RenderType.ANIMATED
                  ? t(locale, "nextgenGallery.customRender.animated")
                  : t(locale, "nextgenGallery.customRender.static")}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-2">
          <span className="tw-text-sm tw-font-medium tw-text-iron-400">
            {t(locale, "nextgenGallery.displayOptions.scriptVersionLabel")}
          </span>
          <NativeSelect
            value={scriptVersion}
            onChange={(event) => {
              setScriptVersion(event.target.value as ScriptVersion);
            }}
            metrics={{ text: "base" }}
            className="tw-[color-scheme:dark] tw-min-w-0 !tw-border-iron-500"
          >
            {Object.values(ScriptVersion).map((version) => (
              <option
                key={version}
                value={version}
                className="tw-bg-black tw-text-white"
              >
                {version === ScriptVersion.FINAL
                  ? t(locale, "nextgenGallery.customRender.finalScript")
                  : t(locale, "nextgenGallery.customRender.originalScript")}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-2">
          <span className="tw-text-sm tw-font-medium tw-text-iron-400">
            {height !== null
              ? t(locale, "nextgenGallery.remaining.heightPixels", {
                  height: formatInteger(locale, height),
                })
              : t(locale, "nextgenGallery.remaining.heightScreen")}
          </span>
          <input
            type="number"
            min={1}
            placeholder={t(
              locale,
              "nextgenGallery.collection.inputHintEnterHeight"
            )}
            aria-description={t(
              locale,
              "nextgenGallery.collection.renderHeightPixelsLabel"
            )}
            className="tw-[color-scheme:dark] tw-min-h-11 tw-w-full tw-min-w-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-500 tw-bg-black/20 tw-px-3 tw-py-2 tw-text-base tw-text-white placeholder:tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
            value={height ?? ""}
            onChange={(e) => {
              const nextHeight = Number.parseInt(e.target.value, 10);
              setHeight(
                Number.isNaN(nextHeight) || nextHeight < 1 ? null : nextHeight
              );
            }}
          />
        </label>
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="tw-min-w-0 !tw-whitespace-normal tw-break-words"
          onClick={() => {
            go();
          }}
        >
          {t(locale, "nextgenGallery.customRender.openAction")}
        </Button>
      </div>
    </section>
  );
}
