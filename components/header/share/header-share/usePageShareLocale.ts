"use client";
import { createContext, useContext } from "react";
import { useSearchParams } from "next/navigation";
import {
  DEFAULT_LOCALE,
  resolveExplicitLocale,
  type MessageLocale,
} from "@/i18n/locales";
import { getMessageLocale } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

export const PageShareLocaleContext =
  createContext<MessageLocale>(DEFAULT_LOCALE);

export function usePageShareLocale(): MessageLocale {
  const override = resolveExplicitLocale(useSearchParams());
  const browserLocale = useBrowserLocale("pageShare", override);

  return getMessageLocale(browserLocale, "headerShare.trigger.text");
}

export function useDialogLocale(): MessageLocale {
  return useContext(PageShareLocaleContext);
}
