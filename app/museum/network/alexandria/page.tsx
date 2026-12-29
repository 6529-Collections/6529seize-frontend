import "@/i18n/namespaces/museum-catalogue";
import Link from "next/link";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { museumInteger } from "@/components/museum/catalogue/museumText";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { t } from "@/i18n/messages";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { MUSEUM_WAVE_URL } from "../about/AboutPractical";
import {
  AlexandriaIntroduction,
  body,
  edition,
  heading,
  label,
  line,
  repo,
  trials,
} from "./Introduction";
import { Census, Verify } from "./Tools";

export const metadata = museumMetadata({
  title: t(DEFAULT_LOCALE, "museum.catalogue.alexandria.title"),
  description: t(DEFAULT_LOCALE, "museum.catalogue.alexandria.meta"),
  path: museumRoutes.alexandria,
});
const section = line + " tw-scroll-mt-24 tw-space-y-5 tw-pt-9";
const links = "tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-3";
export default function AlexandriaPage() {
  return (
    <article className="tw-space-y-16 sm:tw-space-y-24">
      <AlexandriaIntroduction detail />
      <div
        id="progress"
        className={
          section +
          " tw-grid tw-items-start tw-gap-x-16 tw-gap-y-8 lg:tw-grid-cols-2"
        }
      >
        <section className="tw-space-y-5">
          <h2 className={heading}>{label("progress")}</h2>
          <p className={body}>{label("goal")}</p>
          <p className={body}>{label("state")}</p>
          <h3 className="tw-m-0 tw-text-base tw-font-semibold">
            {label("lists")}
          </h3>
          {trials.map(({ key, count, file }) => (
            <div
              key={key}
              className={
                line +
                " tw-flex tw-flex-wrap tw-justify-between tw-gap-2 tw-pt-3"
              }
            >
              <a
                className={TEXT_LINK}
                href={edition + "/evidence/lists/" + file + ".tsv"}
              >
                {label(key)}
              </a>
              <span className="tw-tabular-nums tw-text-iron-300">
                {label("entries", { count: museumInteger(count) })}
              </span>
            </div>
          ))}
        </section>
        <section className="tw-space-y-5">
          <h2 className={heading}>{label("funding")}</h2>
          <p className="tw-m-0 tw-text-2xl tw-tabular-nums tw-text-[#efc77e]">
            {label("allocation")}
          </p>
          <p className={body}>{label("paid")}</p>
          <div className={links}>
            <Link href="/the-memes/593" className={TEXT_LINK}>
              {label("card")}
            </Link>
            <a className={TEXT_LINK} href={edition + "/editions/001.md"}>
              {label("accounts")}
            </a>
          </div>
        </section>
      </div>
      <section className={section} id="verify">
        <h2 className={heading}>{label("verify")}</h2>
        <p className={body}>{label("how")}</p>
        <Verify />
        <p className={body}>{label("limit")}</p>
        <a
          className={TEXT_LINK + " tw-inline-block"}
          href={edition + "/docs/verification.md"}
        >
          {label("guide")}
        </a>
      </section>
      <section className={section} id="census">
        <h2 className={heading}>{label("census")}</h2>
        <p className={body}>{label("censusIntro")}</p>
        <Census />
        <div className={links}>
          <a href="/alexandria/census.tsv" download className={TEXT_LINK}>
            {label("download")}
          </a>
          <a className={TEXT_LINK} href={edition + "/census/README.md"}>
            {label("methods")}
          </a>
        </div>
      </section>
      <div className={section + " tw-grid tw-gap-12 lg:tw-grid-cols-2"}>
        <section id="journal" className="tw-scroll-mt-24 tw-space-y-4">
          <h2 className={heading}>{label("journal")}</h2>
          <time
            className="tw-block tw-text-sm tw-text-[#efc77e]"
            dateTime="2026-12-29"
          >
            {label("date")}
          </time>
          <p className={body}>{label("launch")}</p>
          <a
            className={TEXT_LINK}
            href={edition + "/census/research/inventories/README.md"}
          >
            {label("updates")}
          </a>
          <p className="tw-m-0 tw-pt-3 tw-text-sm tw-text-iron-400">
            {label("trialsDate")}
          </p>
          <p className={body}>{label("rehearsal")}</p>
        </section>
        <section className="tw-space-y-5">
          <h2 className={heading}>{label("participate")}</h2>
          <p className={body}>{label("invitation")}</p>
          <div className={links}>
            <Link href={MUSEUM_WAVE_URL} className={TEXT_LINK}>
              {label("wave")}
            </Link>
            <a className={TEXT_LINK} href={repo}>
              {label("code")}
            </a>
          </div>
        </section>
      </div>
      <footer className={line + " tw-pt-5 tw-text-sm tw-text-iron-400"}>
        {label("record")} ·{" "}
        <a
          className={TEXT_LINK}
          href={repo + "/tree/37b13cf24e62963d7c6a5b1cdc23a19522ea5d54"}
        >
          37b13cf
        </a>
      </footer>
    </article>
  );
}
