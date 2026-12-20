"use client";

import { useLegalView } from "@/components/legal/LegalReader";
import AboutLegalHeader from "./AboutLegalHeader";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/legal-copyright";
import { Fragment } from "react";
import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
} from "./AboutLayout";

const legalKeys = [
  "legal.copyright.lastUpdated",
  "legal.copyright.introduction.heading",
  "legal.copyright.introduction.clause1",
  "legal.copyright.infringement.heading",
  "legal.copyright.infringement.clause1",
  "legal.copyright.infringement.clause2",
  "legal.copyright.infringement.clause3",
  "legal.copyright.infringement.clause4",
  "legal.copyright.infringement.clause5",
  "legal.copyright.infringement.clause6",
  "legal.copyright.infringement.clause7",
  "legal.copyright.infringement.clause8",
  "legal.copyright.infringement.clause9",
  "legal.copyright.contact.phone",
  "legal.copyright.counterNotification.heading",
  "legal.copyright.counterNotification.clause1",
  "legal.copyright.counterNotification.clause2",
  "legal.copyright.counterNotification.clause3",
  "legal.copyright.counterNotification.clause4",
  "legal.copyright.counterNotification.clause5",
  "legal.copyright.counterNotification.clause9",
  "legal.copyright.repeatInfringement.heading",
  "legal.copyright.repeatInfringement.clause1",
  "legal.copyright.changes.heading",
  "legal.copyright.changes.clause1",
  "legal.copyright.contact.heading",
  "legal.copyright.contact.clause1",
  "about.contents.pages.copyright",
] as const;

export default function AboutCopyright() {
  const view = useLegalView(legalKeys);
  const { locale } = view;
  return (
    <Container lang={locale} fluid horizontalPadding={false}>
      <AboutLegalHeader
        view={view}
        title={t(locale, "about.contents.pages.copyright")}
        updated="legal.copyright.lastUpdated"
        date="2024-04-23"
      />
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <h2>{t(locale, "legal.copyright.introduction.heading")}</h2>
          <p>{t(locale, "legal.copyright.introduction.clause1")}</p>
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <h2>{t(locale, "legal.copyright.infringement.heading")}</h2>
          <p>{t(locale, "legal.copyright.infringement.clause1")}</p>
          <ol>
            {(
              [
                "legal.copyright.infringement.clause2",
                "legal.copyright.infringement.clause3",
                "legal.copyright.infringement.clause4",
                "legal.copyright.infringement.clause5",
                "legal.copyright.infringement.clause6",
                "legal.copyright.infringement.clause7",
              ] as const
            ).map((key) => (
              <li key={key}>{t(locale, key)}</li>
            ))}
          </ol>
          <p>{t(locale, "legal.copyright.infringement.clause8")}</p>
          <p>
            <span lang="en-US">
              DMCA Compliance, 6529 Collection LLC, 2810 N Church Street, PMB
              76435, Wilmington, DE 19802-4447
            </span>
            <br />
            {tRich(locale, "legal.copyright.infringement.clause9", {
              link1: (
                <Fragment key="link1">
                  <a href="mailto:6529Ops@6529.io">6529Ops@6529.io</a>
                </Fragment>
              ),
            })}
            <br />
            {t(locale, "legal.copyright.contact.phone", {
              phone: "302.219.0696",
            })}
          </p>
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <h2>{t(locale, "legal.copyright.counterNotification.heading")}</h2>
          <p>{t(locale, "legal.copyright.counterNotification.clause1")}</p>
          <ol>
            {(
              [
                "legal.copyright.counterNotification.clause2",
                "legal.copyright.counterNotification.clause3",
                "legal.copyright.counterNotification.clause4",
                "legal.copyright.counterNotification.clause5",
              ] as const
            ).map((key) => (
              <li key={key}>{t(locale, key)}</li>
            ))}
          </ol>
          <p>{t(locale, "legal.copyright.infringement.clause8")}</p>
          <p>
            <span lang="en-US">
              DMCA Compliance, 6529 Collection LLC, 2810 N Church Street, PMB
              76435, Wilmington, DE 19802-4447
            </span>
            <br />
            {tRich(locale, "legal.copyright.infringement.clause9", {
              link1: (
                <Fragment key="link1">
                  <a href="mailto:6529Ops@6529.io">6529Ops@6529.io</a>
                </Fragment>
              ),
            })}
            <br />
            {t(locale, "legal.copyright.contact.phone", {
              phone: "302.219.0696",
            })}
          </p>
          <p>{t(locale, "legal.copyright.counterNotification.clause9")}</p>
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <h2>{t(locale, "legal.copyright.repeatInfringement.heading")}</h2>
          <p>{t(locale, "legal.copyright.repeatInfringement.clause1")}</p>
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <h2>{t(locale, "legal.copyright.changes.heading")}</h2>
          <p>{t(locale, "legal.copyright.changes.clause1")}</p>
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <h2>{t(locale, "legal.copyright.contact.heading")}</h2>
          <p>{t(locale, "legal.copyright.contact.clause1")}</p>
          <p>{t(locale, "legal.copyright.infringement.clause8")}</p>
          <p>
            <span lang="en-US">
              DMCA Compliance, 6529 Collection LLC, 2810 N Church Street, PMB
              76435, Wilmington, DE 19802-4447
            </span>
            <br />
            {tRich(locale, "legal.copyright.infringement.clause9", {
              link1: (
                <Fragment key="link1">
                  <a href="mailto:6529Ops@6529.io">6529Ops@6529.io</a>
                </Fragment>
              ),
            })}
            <br />
            {t(locale, "legal.copyright.contact.phone", {
              phone: "302.219.0696",
            })}
          </p>
        </Col>
      </Row>
    </Container>
  );
}
