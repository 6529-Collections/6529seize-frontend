"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

import Image from "next/image";
import React, { type ReactNode } from "react";
import HeaderUserConnect from "../header/user/HeaderUserConnect";

interface ConnectWalletProps {
  readonly title?: string | undefined;
  readonly description?: string | undefined;
  readonly action?: ReactNode | undefined;
}

const ConnectWallet: React.FC<ConnectWalletProps> = ({
  title,
  description,
  action,
}) => {
  const locale = useBrowserLocale();

  return (
    <div className="tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-8 tw-px-6 tw-py-16 md:tw-h-[100dvh] md:tw-flex-row">
      <Image
        unoptimized
        priority
        loading="eager"
        src="https://d3lqz0a4bldqgf.cloudfront.net/images/scaled_x450/0x33FD426905F149f8376e227d0C9D3340AaD17aF1/279.WEBP"
        alt={t(locale, "interface.brainSettingsLabel")}
        width={304}
        height={450}
        className="tw-h-auto tw-max-w-[30vw] tw-rounded-md tw-shadow-lg md:tw-max-w-[200px]"
      />
      <div className="tw-flex tw-flex-col tw-items-center tw-gap-4 tw-text-center md:tw-items-start md:tw-text-left">
        <h1 className="tw-text-xl tw-font-bold">
          {title ?? t(locale, "interface.connectedWalletsTitle")}
        </h1>
        <p className="tw-text-base tw-text-iron-400">
          {description ?? t(locale, "interface.connectedWalletsDescription")}
        </p>
        {action ?? <HeaderUserConnect />}
      </div>
    </div>
  );
};

export default ConnectWallet;
