"use client";

import { LegalReader, useLegalView } from "@/components/legal/LegalReader";
import { formatDate } from "@/i18n/format";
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
      <Row>
        <Col>
          <h1>{t(locale, "about.contents.pages.copyright")}</h1>
          <LegalReader view={view} />
        </Col>
      </Row>
      <Row>
        <Col className="tw-pb-3 tw-pt-2 tw-text-left tw-text-sm tw-leading-6 tw-text-iron-500">
          {t(locale, "legal.copyright.lastUpdated", {
            date: formatDate(locale, "2024-04-23", {
              year: "numeric",
              month: "long",
              day: "numeric",
            }),
          })}
        </Col>
      </Row>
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
            <li>{t(locale, "legal.copyright.infringement.clause2")}</li>
            <li>{t(locale, "legal.copyright.infringement.clause3")}</li>
            <li>{t(locale, "legal.copyright.infringement.clause4")}</li>
            <li>{t(locale, "legal.copyright.infringement.clause5")}</li>
            <li>{t(locale, "legal.copyright.infringement.clause6")}</li>
            <li>{t(locale, "legal.copyright.infringement.clause7")}</li>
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
            <li>{t(locale, "legal.copyright.counterNotification.clause2")}</li>
            <li>{t(locale, "legal.copyright.counterNotification.clause3")}</li>
            <li>{t(locale, "legal.copyright.counterNotification.clause4")}</li>
            <li>{t(locale, "legal.copyright.counterNotification.clause5")}</li>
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
