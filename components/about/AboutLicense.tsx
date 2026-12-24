"use client";

import { useLegalView } from "@/components/legal/LegalReader";
import AboutLegalHeader from "./AboutLegalHeader";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/legal-license";
import { Fragment } from "react";
import Link from "next/link";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
} from "./AboutLayout";

const legalKeys = [
  "legal.license.lastUpdated",
  "legal.license.memes.heading",
  "legal.license.memes.clause1",
  "legal.license.memes.clause2",
  "legal.license.memes.clause3",
  "legal.license.memes.clause4",
  "legal.license.memes.clause5",
  "legal.license.memes.clause6",
  "legal.license.gradients.heading",
  "legal.license.gradients.clause1",
  "legal.license.gradients.clause2",
  "legal.license.gradients.clause3",
  "about.contents.pages.license",
] as const;

export default function AboutLicense() {
  const view = useLegalView(legalKeys);
  const { locale } = view;
  return (
    <Container
      lang={locale}
      dir={view.documentDirection}
      fluid
      horizontalPadding={false}
    >
      <AboutLegalHeader
        view={view}
        title={t(locale, "about.contents.pages.license")}
        updated="legal.license.lastUpdated"
        date="2023-02-23"
      />
      {/* 6529 Explained's door (MAP.md §1.1): the legal text stays as it is,
          and a first line points to the plain-words answer. */}
      <Row className="tw-pt-2">
        <Col>
          <p>
            <Link href="/explained#cc0">
              {t(DEFAULT_LOCALE, "explained.kit.doors.cc0License")}
            </Link>
          </p>
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <h2>{t(locale, "legal.license.memes.heading")}</h2>
          <p>{t(locale, "legal.license.memes.clause1")}</p>
          <p>
            {tRich(locale, "legal.license.memes.clause2", {
              link1: (
                <Fragment key="link1">
                  <Link
                    href="https://creativecommons.org/share-your-work/public-domain/cc0/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    https://creativecommons.org/share-your-work/public-domain/cc0/
                  </Link>
                </Fragment>
              ),
            })}
          </p>
          <p>{t(locale, "legal.license.memes.clause3")}</p>
          <p>{t(locale, "legal.license.memes.clause4")}</p>
          <p>
            {tRich(locale, "legal.license.memes.clause5", {
              link1: (
                <Fragment key="link1">
                  <Link
                    href="https://x.com/6529er"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    6529er
                  </Link>
                </Fragment>
              ),
            })}
          </p>
          <p>{t(locale, "legal.license.memes.clause6")}</p>
          <h2>{t(locale, "legal.license.gradients.heading")}</h2>
          <p>{t(locale, "legal.license.gradients.clause1")}</p>
          <p>{t(locale, "legal.license.gradients.clause2")}</p>
          <p>{t(locale, "legal.license.gradients.clause3")}</p>
        </Col>
      </Row>
    </Container>
  );
}
