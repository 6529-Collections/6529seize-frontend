"use client";

import { useTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { markPageNotFound } from "@/services/analytics/telemetry/collector";
import Image from "next/image";
import { useEffect } from "react";

interface NotFoundProps {
  readonly label?: string | undefined;
  readonly variant?: "profile" | undefined;
}

export default function NotFound({ label, variant }: NotFoundProps) {
  const locale = useBrowserLocale();
  let titleLabel: string;
  let description: string;
  if (variant === "profile") {
    titleLabel = t(locale, "interface.profileNotFoundTitle");
    description = t(locale, "interface.profileNotFoundDescription");
  } else if (label) {
    titleLabel = t(locale, "interface.itemNotFoundTitle", {
      label: label.toLocaleUpperCase(locale),
    });
    description = t(locale, "interface.itemNotFoundDescription", {
      label: label.toLocaleLowerCase(locale),
    });
  } else {
    titleLabel = t(locale, "interface.pageNotFoundTitle");
    description = t(locale, "interface.pageNotFoundDescription");
  }

  const { setTitle } = useTitle();

  useEffect(() => {
    setTitle(titleLabel);
  }, [titleLabel, setTitle]);

  // A page that shows this only until its own validation effect runs (the
  // distribution page's first frame) unmounts it before the timer fires, so
  // only a 404 that stays on screen marks the page view.
  useEffect(() => {
    const timer = setTimeout(() =>
      markPageNotFound(globalThis.location.pathname)
    );
    return () => clearTimeout(timer);
  }, []);

  return (
    <section className="tw-flex tw-h-full tw-min-h-screen tw-w-full tw-items-center tw-justify-center">
      <div className="tw-flex tw-flex-col tw-items-center tw-gap-2">
        <Image
          unoptimized
          priority
          loading="eager"
          width="0"
          height="0"
          style={{ height: "auto", width: "100px" }}
          src="/SummerGlasses.svg"
          alt="SummerGlasses"
        />
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-2">
          <h3 className="tw-text-2xl tw-font-semibold">{titleLabel}</h3>
          <img
            src="/emojis/sgt_flushed.webp"
            alt="sgt_flushed"
            className="tw-h-8 tw-w-8"
          />
        </div>
        <p className="tw-text-center tw-font-medium tw-text-gray-200 md:tw-text-lg">
          {description}
        </p>
      </div>
    </section>
  );
}
