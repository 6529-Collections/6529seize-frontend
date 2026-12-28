"use client";

import { useTitle } from "@/contexts/TitleContext";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";
import { GasRoyaltiesCollectionFocus } from "@/types/enums";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useSharedState } from "./GasRoyalties";

export function useCollectionReportFocus(
  locale: MessageLocale,
  report: "memeData.heading.gas" | "memeData.heading.accounting"
) {
  const state = useSharedState();
  const { setCollectionFocus } = state;
  const router = useRouter();
  const pathname = usePathname();
  const requested = useSearchParams().get("focus");
  const { setTitle } = useTitle();
  const focus = Object.values(GasRoyaltiesCollectionFocus).find(
    (value) => value === requested
  );

  useEffect(() => {
    if (focus !== undefined) {
      setCollectionFocus(focus);
    } else {
      router.push(`${pathname}?focus=${GasRoyaltiesCollectionFocus.MEMES}`);
    }
  }, [focus, pathname, router, setCollectionFocus]);

  useEffect(() => {
    if (focus === undefined) return;
    const collection =
      focus === GasRoyaltiesCollectionFocus.MEMELAB
        ? "memeData.collection.memeLab"
        : "memeData.collection.theMemes";
    setTitle(
      t(locale, "networkBrowse.collectionReportTitle", {
        report: t(locale, report),
        collection: t(locale, collection),
      })
    );
  }, [focus, locale, report, setTitle]);

  return state;
}
