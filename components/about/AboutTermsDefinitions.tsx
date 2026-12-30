import { t, tRich } from "@/i18n/messages";
import type { MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/legal-terms";
import { Fragment } from "react";
import Link from "next/link";

export default function AboutTermsDefinitions({
  locale,
}: {
  readonly locale: MessageLocale;
}) {
  return (
    <li>
      <b>{t(locale, "legal.terms.definitions.label1")}</b>
      <br />
      <br />
      {t(locale, "legal.terms.definitions.clause2")}
      <br />
      <br />
      {t(locale, "legal.terms.definitions.clause3")}
      <br />
      <br />
      {t(locale, "legal.terms.definitions.clause4")}
      <br />
      <br />
      {t(locale, "legal.terms.definitions.clause5")}
      <br />
      <br />
      {t(locale, "legal.terms.definitions.clause6")}
      <br />
      <br />
      {t(locale, "legal.terms.definitions.clause7")}
      <br />
      <br />
      {tRich(locale, "legal.terms.definitions.clause8", {
        link1: (
          <Fragment key="link1">
            <Link
              href="https://6529.io"
              target="_blank"
              rel="noopener noreferrer"
            >
              6529.io
            </Link>
          </Fragment>
        ),
        link2: (
          <Fragment key="link2">
            <Link
              href="https://6529.io"
              target="_blank"
              rel="noopener noreferrer"
            >
              6529.io
            </Link>
          </Fragment>
        ),
      })}
      <br />
      <br />
      {t(locale, "legal.terms.definitions.clause9")}
    </li>
  );
}
