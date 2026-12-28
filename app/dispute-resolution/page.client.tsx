"use client";

import { LegalReader, useLegalView } from "@/components/legal/LegalReader";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/legal-dispute";

import { useSetTitle } from "@/contexts/TitleContext";
import styles from "@/styles/Home.module.css";
import { AboutSection } from "@/types/enums";
import clsx from "clsx";
import Link from "next/link";
import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
  ABOUT_DOCUMENTATION_PAGE_TITLE_CLASS_NAME,
  CONTENT_PAGE_CONTAINER_CLASS,
  CONTENT_PAGE_MAIN_CLASS,
} from "@/components/about/AboutLayout";

const legalKeys = [
  "legal.dispute.title",
  "legal.dispute.intro.clause1",
  "legal.dispute.intro.clause2",
  "legal.dispute.intro.clause3",
  "legal.dispute.intro.clause4",
  "legal.dispute.intro.clause5",
  "legal.dispute.backToTerms",
  "legal.dispute.documentTitle",
] as const;

export default function DisputeResolutionPage() {
  const view = useLegalView(legalKeys);
  const { locale } = view;
  useSetTitle(t(locale, "legal.dispute.documentTitle"));

  return (
    <div
      lang={locale}
      dir={view.documentDirection}
      className={clsx(styles["main"], CONTENT_PAGE_MAIN_CLASS)}
    >
      <Container fluid className={CONTENT_PAGE_CONTAINER_CLASS}>
        <Row>
          <Col className="tw-max-w-4xl">
            <h1 className={ABOUT_DOCUMENTATION_PAGE_TITLE_CLASS_NAME}>
              {t(locale, "legal.dispute.title")}
            </h1>
            <LegalReader view={view} />
          </Col>
        </Row>
        <Row className="tw-pt-5">
          <Col className="tw-max-w-4xl tw-pb-12 tw-text-base tw-leading-7 tw-text-iron-300">
            <p className="tw-mb-5">
              {t(locale, "legal.dispute.intro.clause1")}
            </p>
            <ol className="tw-mb-0 tw-space-y-5 tw-pl-6 marker:tw-text-iron-400">
              <li>{t(locale, "legal.dispute.intro.clause2")}</li>
              <li>{t(locale, "legal.dispute.intro.clause3")}</li>
              <li>{t(locale, "legal.dispute.intro.clause4")}</li>
              <li>{t(locale, "legal.dispute.intro.clause5")}</li>
            </ol>
            <p className="tw-mb-0 tw-mt-8">
              <Link
                lang={view.browser}
                dir={view.controlDirection}
                href={`/about/${AboutSection.TERMS_OF_SERVICE}`}
                className="hover:tw-text-primary-200 tw-inline-flex tw-text-sm tw-font-semibold tw-text-primary-300 tw-no-underline focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
              >
                {t(view.browser, "legal.dispute.backToTerms")}
              </Link>{" "}
            </p>
          </Col>
        </Row>
      </Container>
    </div>
  );
}
