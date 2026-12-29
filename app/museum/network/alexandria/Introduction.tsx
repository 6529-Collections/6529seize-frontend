import "@/i18n/namespaces/museum-catalogue";
import { t } from "@/i18n/messages";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import type messages from "@/i18n/messages/museumCatalogue.alexandria.en-US.json";
import { museumText } from "@/components/museum/catalogue/museumText";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { museumRoutes } from "@/lib/museum/catalogue/routes";

type Key =
  keyof typeof messages extends `museum.catalogue.alexandria.${infer K}`
    ? K
    : never;
export function label(key: Key, values?: Record<string, ReactNode>) {
  return museumText(`museum.catalogue.alexandria.${key}`, values);
}
export const body =
  "tw-m-0 tw-max-w-[64ch] tw-text-base tw-leading-7 tw-text-iron-300";
export const line =
  "tw-border-0 tw-border-t tw-border-solid tw-border-iron-800";
export const heading =
  "tw-m-0 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl";
export const repo = "https://github.com/6529-Collections/alexandria";
export const edition = repo + "/blob/37b13cf24e62963d7c6a5b1cdc23a19522ea5d54";
export const trials = [
  { key: "lost", count: 1104, file: "lost-landscapes" },
  { key: "coronet", count: 5954, file: "coronet" },
  { key: "commercials", count: 4021, file: "commercials" },
] as const;

export function AlexandriaIntroduction({
  detail = false,
}: Readonly<{ detail?: boolean }>) {
  const Title = detail ? "h1" : "h2";
  return (
    <section
      className={`tw-grid tw-items-center tw-gap-7 md:tw-grid-cols-[1.1fr_1fr] md:tw-gap-12 ${detail ? "" : line + " tw-pt-12"}`}
    >
      <div className="tw-space-y-6">
        <p className="tw-m-0 tw-text-sm tw-font-medium tw-tracking-wide tw-text-[#efc77e]">
          {label("eyebrow")}
        </p>
        <Title className="tw-m-0 tw-text-[clamp(2.6rem,6vw,5rem)] tw-font-semibold tw-leading-none tw-tracking-[-0.045em]">
          {label("title")}
        </Title>
        <p className="tw-m-0 tw-max-w-[42ch] tw-text-lg tw-leading-8 tw-text-iron-200 lg:tw-text-xl lg:tw-leading-9">
          {label("intro")}
        </p>
        <p className={body}>{label("mission")}</p>
        {detail ? (
          <div className="tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-3">
            {(["journal", "progress", "verify", "census"] as const).map(
              (key) => (
                <a className={TEXT_LINK} href={"#" + key} key={key}>
                  {label(key)}
                </a>
              )
            )}
          </div>
        ) : (
          <Link
            href={museumRoutes.alexandria}
            className={TEXT_LINK + " tw-inline-block tw-py-2"}
          >
            {label("visit")} <span aria-hidden="true">→</span>
          </Link>
        )}
      </div>
      <figure className="tw-m-0 tw-mx-auto tw-w-full tw-max-w-[min(80vw,28rem)]">
        <Link href="/the-memes/593" className="tw-block">
          <Image
            unoptimized
            src="/alexandria/593.png"
            alt={t(DEFAULT_LOCALE, "museum.catalogue.alexandria.art")}
            width={983}
            height={1000}
            className="tw-h-auto tw-w-full"
          />
        </Link>
        <figcaption className="tw-mt-3 tw-text-sm tw-leading-5 tw-text-iron-400">
          {label("caption")}
        </figcaption>
      </figure>
    </section>
  );
}
