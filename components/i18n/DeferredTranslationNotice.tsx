"use client";

import type { MessageLocale } from "@/i18n/locales";
import { lazy, Suspense } from "react";

const Notice = lazy(() => import("./TranslationNotice"));

export default function DeferredTranslationNotice(props: {
  readonly locale: MessageLocale;
  readonly compact?: boolean;
}) {
  if (props.locale === "en-US" || props.locale === "en-GB") return null;
  return (
    <Suspense fallback={null}>
      <Notice {...props} />
    </Suspense>
  );
}
