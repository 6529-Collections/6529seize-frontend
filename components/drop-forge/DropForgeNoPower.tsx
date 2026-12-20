"use client";
import type { ReactNode as UiTextNode } from "react";

import { tRich, t as translateUi } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/drop-forge";

import { LockClosedIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function DropForgeNoPower() {
  const locale = useBrowserLocale();

  const router = useRouter();
  const [seconds, setSeconds] = useState(10);

  useEffect(() => {
    if (seconds === 1) {
      const t = setTimeout(() => router.replace("/"), 1000);
      return () => clearTimeout(t);
    }
    if (seconds > 1) {
      const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [seconds, router]);

  return (
    <div className="tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-4 tw-py-12 tw-text-center">
      <LockClosedIcon className="tw-h-[100px] tw-w-[100px] tw-flex-shrink-0 tw-text-iron-500" />
      <b className="tw-text-lg tw-text-iron-200">
        {translateUi(locale, "dropForge.noPowerHereStatus")}
      </b>
      <p className="tw-text-base tw-text-iron-500">
        {tRich<UiTextNode>(locale, "dropForge.redirectingInValue", {
          value: seconds ?? null,
        })}
      </p>
    </div>
  );
}
