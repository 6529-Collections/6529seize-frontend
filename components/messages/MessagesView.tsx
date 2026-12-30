"use client";
import "@/i18n/namespaces/wave-stream-controls";

import React from "react";
import { E2eeRenewalBanner } from "@/components/e2ee/gate/E2eeRenewalBanner";
import { usePathname, useSearchParams } from "next/navigation";
import MyStreamWave from "../brain/my-stream/MyStreamWave";
import BrainContent from "../brain/content/BrainContent";
import Button from "../utils/button/Button";
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import useDeviceInfo from "../../hooks/useDeviceInfo";
import useCreateModalState from "@/hooks/useCreateModalState";
import { getActiveWaveIdFromUrl } from "@/helpers/navigation.helpers";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

const MessagesView: React.FC = () => {
  // react-doctor-disable-next-line react-doctor/nextjs-no-use-search-params-without-suspense covered by app/messages page Suspense wrapper
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { isApp } = useDeviceInfo();
  const locale = useBrowserLocale();
  const { openDirectMessage } = useCreateModalState();

  const serialisedWaveId = getActiveWaveIdFromUrl({ pathname, searchParams });

  if (!serialisedWaveId && isE2eeEnabled()) return null;
  const showPlaceholder = !serialisedWaveId && !isApp;

  let content: React.ReactNode = null;

  if (serialisedWaveId) {
    content = (
      <MyStreamWave
        key={`dm-wave-${serialisedWaveId}`}
        waveId={serialisedWaveId}
      />
    );
  } else if (showPlaceholder) {
    content = (
      <div className="tw-flex tw-h-full tw-flex-col tw-items-center tw-justify-center tw-p-8 tw-text-center">
        <h2 className="tw-mb-4 tw-text-xl tw-font-bold tw-text-iron-50">
          {t(locale, "waveStreamControls.selectConversationTitle")}
        </h2>
        <p className="tw-mb-6 tw-max-w-md tw-text-iron-400">
          {t(locale, "waveStreamControls.chooseConversationInstruction")}
        </p>

        <Button onClick={openDirectMessage} variant="primary" size="md">
          <FontAwesomeIcon
            icon={faPaperPlane}
            className="tw-size-4 tw-flex-shrink-0"
          />
          <span>{t(locale, "quickDm.createDmLabel")}</span>
        </Button>
      </div>
    );
  }

  return (
    <BrainContent activeDrop={null} onCancelReplyQuote={() => {}}>
      {showPlaceholder ? (
        <div className="tw-flex tw-h-full tw-min-h-0 tw-flex-col">
          <E2eeRenewalBanner className="tw-mx-3 tw-mt-2" />
          <div className="tw-min-h-0 tw-flex-1">{content}</div>
        </div>
      ) : (
        content
      )}
    </BrainContent>
  );
};

export default React.memo(MessagesView);
