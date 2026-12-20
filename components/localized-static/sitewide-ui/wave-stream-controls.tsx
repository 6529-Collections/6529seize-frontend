"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-stream-controls";

export function LocalizedWaveStreamControlsArtist() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.artist");
}

export function LocalizedWaveStreamControlsBaseAsset() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.baseAsset");
}

export function LocalizedWaveStreamControlsCollateralAssets() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.collateralAssets");
}

export function LocalizedWaveStreamControlsCollection() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.collection");
}

export function LocalizedWaveStreamControlsCompoundAccount() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundAccount");
}

export function LocalizedWaveStreamControlsCompoundBaseLabel() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundBaseLabel");
}

export function LocalizedWaveStreamControlsCompoundCometLabel() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundCometLabel");
}

export function LocalizedWaveStreamControlsCompoundCTokenLabel() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundCTokenLabel");
}

export function LocalizedWaveStreamControlsCompoundTransaction() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundTransaction");
}

export function LocalizedWaveStreamControlsCompoundUnderlyingLabel() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundUnderlyingLabel");
}

export function LocalizedWaveStreamControlsCompoundV2Market() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundV2Market");
}

export function LocalizedWaveStreamControlsCompoundV2Positions() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundV2Positions");
}

export function LocalizedWaveStreamControlsCompoundV3Market() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundV3Market");
}

export function LocalizedWaveStreamControlsCompoundV3Positions() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.compoundV3Positions");
}

export function LocalizedWaveStreamControlsLore() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.lore");
}

export function LocalizedWaveStreamControlsSet() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.set");
}

export function LocalizedWaveStreamControlsViewOnHorizon() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.viewOnHorizon");
}

export function LocalizedWaveStreamControlsViewOnXChain() {
  const locale = useBrowserLocale();
  return t(locale, "waveStreamControls.viewOnXChain");
}
