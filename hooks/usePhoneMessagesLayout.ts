"use client";

import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import useDeviceInfo from "./useDeviceInfo";
import { useMediaQuery } from "./useMediaQuery";

export function usePhoneMessagesLayout() {
  const { isApp, hasTouchScreen, isMobileDevice } = useDeviceInfo();
  const isPhoneWidth = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  return isPhoneWidth && (isApp || hasTouchScreen || isMobileDevice);
}
