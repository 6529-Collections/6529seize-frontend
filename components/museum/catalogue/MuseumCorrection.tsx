"use client";

import Link from "next/link";
import AiCopyButton from "@/components/ai-page/AiCopyButton";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import { MUSEUM_WAVE_URL } from "@/lib/museum/catalogue/wave";
import { museumText } from "./museumText";
import { TEXT_LINK } from "./styles";

export function MuseumCorrection({
  path,
  subjectId,
}: Readonly<{ path: string; subjectId: string }>) {
  const locale = useBrowserLocale();
  const outline = t(locale, "museum.catalogue.shell.correction.outline", {
    page: `https://6529.io${path}`,
    subjectId,
  });

  return (
    <details
      key={path}
      className="tw-mt-8 tw-max-w-prose tw-text-sm tw-leading-6 tw-text-iron-300"
    >
      <summary className={`tw-w-fit tw-cursor-pointer tw-py-2 ${TEXT_LINK}`}>
        {museumText("museum.catalogue.shell.correction.title")}
      </summary>
      <p className="tw-m-0">
        {museumText("museum.catalogue.shell.correction.instructions", {
          wave: (
            <Link href={MUSEUM_WAVE_URL} prefetch={false} className={TEXT_LINK}>
              {museumText("museum.catalogue.shell.correction.wave")}
            </Link>
          ),
        })}
      </p>
      <p className="tw-my-3 tw-select-text tw-whitespace-pre-line tw-text-iron-200">
        {outline}
      </p>
      <AiCopyButton
        value={outline}
        text={t(locale, "museum.catalogue.shell.correction.copy")}
        copiedText={t(locale, "museum.catalogue.shell.record.copied")}
        failedText={t(locale, "museum.catalogue.shell.record.copyFailed")}
        label={t(locale, "museum.catalogue.shell.correction.copy")}
      />
    </details>
  );
}
