"use client";

import { LegalReader, useLegalView } from "@/components/legal/LegalReader";
import { formatDate } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/legal-terms";
import { Fragment } from "react";
import { legalKeys } from "@/components/legal/legalTermsKeys";
import { AboutSection } from "@/types/enums";
import Link from "next/link";
import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
} from "./AboutLayout";
import AboutTermsDefinitions from "./AboutTermsDefinitions";

export default function AboutTermsOfService() {
  const view = useLegalView(legalKeys);
  const { locale } = view;
  return (
    <Container lang={locale} fluid horizontalPadding={false}>
      <Row>
        <Col>
          <h1>{t(locale, "legal.terms.title")}</h1>
          <LegalReader view={view} />
        </Col>
      </Row>
      <Row>
        <Col className="tw-pb-3 tw-pt-2 tw-text-left tw-text-sm tw-leading-6 tw-text-iron-500">
          {t(locale, "legal.terms.lastUpdated", {
            date: formatDate(locale, "2026-11-06", {
              year: "numeric",
              month: "long",
              day: "numeric",
            }),
          })}
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <ol>
            <AboutTermsDefinitions locale={locale} />
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.principles.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.principles.clause1")}
              <br />
              <br />
              <ol>
                <li>
                  {t(locale, "legal.terms.principles.clause2")}
                  <br />
                  <br />
                  {t(locale, "legal.terms.principles.clause3")}
                  <br />
                  {t(locale, "legal.terms.principles.clause4")}
                  <br />
                  {t(locale, "legal.terms.principles.clause5")}
                  <br />
                  {t(locale, "legal.terms.principles.clause6")}
                  <br />
                  <br />
                  {t(locale, "legal.terms.principles.clause7")}
                </li>
                <br />
                <li>{t(locale, "legal.terms.principles.clause8")}</li>
              </ol>
              <br />
              {t(locale, "legal.terms.principles.clause9")}
            </li>
            <br />
            <li>
              <b>{t(locale, "legal.terms.participation.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.participation.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.termination.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.termination.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.communications.heading")}</b>
              <br />
              <br />
              {tRich(locale, "legal.terms.communications.clause1", {
                link1: (
                  <Fragment key="link1">
                    <Link
                      href="https://x.com/punk6529"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      punk6529
                    </Link>
                  </Fragment>
                ),
              })}
              <br />
              <br />
              {t(locale, "legal.terms.communications.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.communications.clause3")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.amendments.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.amendments.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.amendments.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.amendments.clause3")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.platformChanges.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.platformChanges.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.mission.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.mission.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.mission.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.participationGuidance.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.participationGuidance.clause1")}
              <br />
              <br />
              <Link
                href={`/about/${AboutSection.MEMES}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/about/{AboutSection.MEMES}
              </Link>
              <br />
              <Link
                href={`/about/${AboutSection.GRADIENTS}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/about/{AboutSection.GRADIENTS}
              </Link>
              <br />
              <Link
                href={`/about/${AboutSection.MEME_LAB}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/about/{AboutSection.MEME_LAB}
              </Link>
              <br />
              <Link
                href={`/about/${AboutSection.FAQ}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/about/{AboutSection.FAQ}
              </Link>
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.intellectualProperty.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.intellectualProperty.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.intellectualProperty.clause2")}
              <br />
              <br />
              <Link
                href={`/about/${AboutSection.LICENSE}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/about/{AboutSection.LICENSE}
              </Link>
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.minting.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.minting.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.intellectualProperty.clause2")}
              <br />
              <br />
              <Link
                href={`/about/${AboutSection.MINTING}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/about/{AboutSection.MINTING}
              </Link>
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.privacy.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.privacy.clause1")}
              <br />
              <br />
              <Link
                href={`/about/${AboutSection.PRIVACY_POLICY}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/about/{AboutSection.PRIVACY_POLICY}
              </Link>
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "about.contents.pages.copyright")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.copyright.clause1")}
              <br />
              <br />
              <Link
                href={`/about/${AboutSection.COPYRIGHT}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/about/{AboutSection.COPYRIGHT}
              </Link>
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.externalPlatforms.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.externalPlatforms.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.externalPlatforms.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.externalPlatforms.clause3")}
              <br />
              <br />
              {t(locale, "legal.terms.externalPlatforms.clause4")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.risks.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.risks.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.risks.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.futureValue.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.futureValue.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.futureValue.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.royalties.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.royalties.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.royalties.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.cc0.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.cc0.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.cc0.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.cc0.clause3")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.utility.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.utility.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.utility.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.utility.clause3")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.thirdParties.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.thirdParties.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.thirdParties.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.delegation.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.delegation.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.delegation.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.sanctions.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.sanctions.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.sanctions.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.sanctions.clause3")}
              <br />
              <br />
              {tRich(locale, "legal.terms.sanctions.clause4", {
                link1: (
                  <Fragment key="link1">
                    <a href="mailto:support@6529.io">support&#64;6529.io</a>
                  </Fragment>
                ),
              })}
              <br />
              <br />
              {t(locale, "legal.terms.sanctions.clause5")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.ethResponsibility.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.ethResponsibility.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.ethResponsibility.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.ethResponsibility.clause3")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.phishing.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.phishing.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.phishing.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.phishing.clause3")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.ethereum.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.ethereum.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.ethereum.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.security.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.security.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.security.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.security.clause3")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.feedback.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.feedback.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.feedback.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.feedback.clause3")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.externalContent.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.externalContent.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.externalContent.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.arbitration.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.arbitration.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.arbitration.clause2")}
              <br />
              <br />
              {t(locale, "legal.terms.arbitration.clause3")}
              <br />
              <br />
              {t(locale, "legal.terms.arbitration.clause4")}
              <br />
              <br />
              {t(locale, "legal.terms.arbitration.clause5")}
              <br />
              <br />
              <Link
                href="/dispute-resolution"
                target="_blank"
                rel="noopener noreferrer"
              >
                6529.io/dispute-resolution
              </Link>{" "}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.indemnity.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.indemnity.clause1")}
              <br />
              {t(locale, "legal.terms.indemnity.clause2")}
              <br />
              {t(locale, "legal.terms.indemnity.clause3")}
              <br />
              {t(locale, "legal.terms.indemnity.clause4")}
              <br />
              {t(locale, "legal.terms.indemnity.clause5")}
              <br />
              {t(locale, "legal.terms.indemnity.clause6")}
              <br />
              {t(locale, "legal.terms.indemnity.clause7")}
              <br />
              {t(locale, "legal.terms.indemnity.clause8")}
              <br />
              {t(locale, "legal.terms.indemnity.clause9")}
              <br />
              <br />
              {t(locale, "legal.terms.indemnity.clause10")}
              <br />
              <br />
              {t(locale, "legal.terms.indemnity.clause11")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.disclaimers.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.disclaimers.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.disclaimers.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.damages.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.damages.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.liability.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.liability.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.liability.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.release.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.release.clause1")}
              <br />
              <br />
              {t(locale, "legal.terms.release.clause2")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.governingLaw.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.governingLaw.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.enforcement.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.enforcement.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.headings.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.headings.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.electronicCommunication.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.electronicCommunication.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.severability.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.severability.clause1")}
            </li>
            <br />
            <br />
            <li>
              <b>{t(locale, "legal.terms.transfer.heading")}</b>
              <br />
              <br />
              {t(locale, "legal.terms.transfer.clause1")}
            </li>
          </ol>
        </Col>
      </Row>
    </Container>
  );
}
