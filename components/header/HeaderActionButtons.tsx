"use client";

import { faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { PlusIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { getActiveViewFromUrl } from "../navigation/ViewContext";
import useCreateModalState from "@/hooks/useCreateModalState";
import {
  getActiveWaveIdFromUrl,
  getEncryptedMessagesRoute,
  NEW_MESSAGE_ROUTE,
} from "@/helpers/navigation.helpers";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import { usePhoneNavigationScreen } from "@/contexts/PhoneNavigationScreenContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

function HeaderActionButtonsContent() {
  const currentPathname = usePathname();
  // react-doctor-disable-next-line react-doctor/nextjs-no-use-search-params-without-suspense
  const currentSearchParams = useSearchParams();
  const retainedScreen = usePhoneNavigationScreen();
  const pathname = retainedScreen?.pathname ?? currentPathname;
  const searchParams = retainedScreen?.searchParams ?? currentSearchParams;
  const { openWave, openDirectMessage, isApp } = useCreateModalState();
  const locale = useBrowserLocale();
  const unifiedCompose = isE2eeEnabled();
  const messageCreateHref = unifiedCompose
    ? NEW_MESSAGE_ROUTE
    : "/messages/create";

  const waveParam = getActiveWaveIdFromUrl({ pathname, searchParams });
  const activeView = getActiveViewFromUrl({
    activeWaveId: waveParam,
    searchParams,
  });
  const isWaveContext = activeView === "waves";
  const isMessagesContext = activeView === "messages";
  const isOnWaveCreateRoute = pathname === "/waves/create";
  const isOnWavesRoute = pathname === "/waves" && !waveParam;
  const isNativeWavesDirectory =
    isApp &&
    isOnWavesRoute &&
    !["messages", "notifications", "profile-feed"].includes(
      searchParams.get("view") ?? ""
    );
  const buttonSize = isNativeWavesDirectory ? "tw-size-11" : "tw-size-10";
  const baseButtonClasses = `tw-flex ${buttonSize} tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-black tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 active:tw-bg-iron-800`;
  const isOnMessagesRoute = pathname === "/messages" && !waveParam;
  const showWaveButton =
    !isOnWaveCreateRoute && (isOnWavesRoute || isWaveContext);
  const showMessagesButton =
    isOnMessagesRoute ||
    isMessagesContext ||
    (isApp && unifiedCompose && pathname === getEncryptedMessagesRoute());

  if (showWaveButton) {
    const onCreateWave = openWave;
    const label = t(locale, "waves.sidebar.createWave");

    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={onCreateWave}
        className={baseButtonClasses}
      >
        <PlusIcon className="tw-size-5 tw-flex-shrink-0" />
      </button>
    );
  }

  if (showMessagesButton) {
    const label = t(
      locale,
      unifiedCompose ? "quickDm.createModalTitle" : "quickDm.createDmLabel"
    );
    const icon = unifiedCompose ? (
      <PlusIcon aria-hidden="true" className="tw-size-5 tw-flex-shrink-0" />
    ) : (
      <FontAwesomeIcon
        icon={faPaperPlane}
        className="tw-size-[18px] tw-flex-shrink-0"
      />
    );

    if (isApp) {
      // Full prefetch includes the composer beyond the messages loading boundary.
      return (
        <Link
          href={messageCreateHref}
          prefetch={true}
          aria-label={label}
          title={label}
          className={baseButtonClasses}
        >
          {icon}
        </Link>
      );
    }

    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={openDirectMessage}
        className={baseButtonClasses}
      >
        {icon}
      </button>
    );
  }

  return null;
}

export default function HeaderViewActionButtons() {
  return (
    <Suspense fallback={null}>
      <HeaderActionButtonsContent />
    </Suspense>
  );
}
