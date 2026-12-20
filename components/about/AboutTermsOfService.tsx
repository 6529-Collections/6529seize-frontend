"use client";

import { useLegalView } from "@/components/legal/LegalReader";
import AboutLegalHeader from "./AboutLegalHeader";
import { t, tRich, type MessageKey } from "@/i18n/messages";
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
  const section = (heading: MessageKey, ...clauses: MessageKey[]) => (
    <li>
      <b>{t(locale, heading)}</b>
      {clauses.map((key) => (
        <Fragment key={key}>
          <br />
          <br />
          {t(locale, key)}
        </Fragment>
      ))}
    </li>
  );
  return (
    <Container lang={locale} fluid horizontalPadding={false}>
      <AboutLegalHeader
        view={view}
        title={t(locale, "legal.terms.title")}
        updated="legal.terms.lastUpdated"
        date="2026-11-06"
      />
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
            {section(
              "legal.terms.participation.heading",
              "legal.terms.participation.clause1"
            )}
            <br />
            <br />
            {section(
              "legal.terms.termination.heading",
              "legal.terms.termination.clause1"
            )}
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
            {section(
              "legal.terms.amendments.heading",
              "legal.terms.amendments.clause1",
              "legal.terms.amendments.clause2",
              "legal.terms.amendments.clause3"
            )}
            <br />
            <br />
            {section(
              "legal.terms.platformChanges.heading",
              "legal.terms.platformChanges.clause1"
            )}
            <br />
            <br />
            {section(
              "legal.terms.mission.heading",
              "legal.terms.mission.clause1",
              "legal.terms.mission.clause2"
            )}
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
            {section(
              "legal.terms.externalPlatforms.heading",
              "legal.terms.externalPlatforms.clause1",
              "legal.terms.externalPlatforms.clause2",
              "legal.terms.externalPlatforms.clause3",
              "legal.terms.externalPlatforms.clause4"
            )}
            <br />
            <br />
            {section(
              "legal.terms.risks.heading",
              "legal.terms.risks.clause1",
              "legal.terms.risks.clause2"
            )}
            <br />
            <br />
            {section(
              "legal.terms.futureValue.heading",
              "legal.terms.futureValue.clause1",
              "legal.terms.futureValue.clause2"
            )}
            <br />
            <br />
            {section(
              "legal.terms.royalties.heading",
              "legal.terms.royalties.clause1",
              "legal.terms.royalties.clause2"
            )}
            <br />
            <br />
            {section(
              "legal.terms.cc0.heading",
              "legal.terms.cc0.clause1",
              "legal.terms.cc0.clause2",
              "legal.terms.cc0.clause3"
            )}
            <br />
            <br />
            {section(
              "legal.terms.utility.heading",
              "legal.terms.utility.clause1",
              "legal.terms.utility.clause2",
              "legal.terms.utility.clause3"
            )}
            <br />
            <br />
            {section(
              "legal.terms.thirdParties.heading",
              "legal.terms.thirdParties.clause1",
              "legal.terms.thirdParties.clause2"
            )}
            <br />
            <br />
            {section(
              "legal.terms.delegation.heading",
              "legal.terms.delegation.clause1",
              "legal.terms.delegation.clause2"
            )}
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
            {section(
              "legal.terms.ethResponsibility.heading",
              "legal.terms.ethResponsibility.clause1",
              "legal.terms.ethResponsibility.clause2",
              "legal.terms.ethResponsibility.clause3"
            )}
            <br />
            <br />
            {section(
              "legal.terms.phishing.heading",
              "legal.terms.phishing.clause1",
              "legal.terms.phishing.clause2",
              "legal.terms.phishing.clause3"
            )}
            <br />
            <br />
            {section(
              "legal.terms.ethereum.heading",
              "legal.terms.ethereum.clause1",
              "legal.terms.ethereum.clause2"
            )}
            <br />
            <br />
            {section(
              "legal.terms.security.heading",
              "legal.terms.security.clause1",
              "legal.terms.security.clause2",
              "legal.terms.security.clause3"
            )}
            <br />
            <br />
            {section(
              "legal.terms.feedback.heading",
              "legal.terms.feedback.clause1",
              "legal.terms.feedback.clause2",
              "legal.terms.feedback.clause3"
            )}
            <br />
            <br />
            {section(
              "legal.terms.externalContent.heading",
              "legal.terms.externalContent.clause1",
              "legal.terms.externalContent.clause2"
            )}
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
            {section(
              "legal.terms.disclaimers.heading",
              "legal.terms.disclaimers.clause1",
              "legal.terms.disclaimers.clause2"
            )}
            <br />
            <br />
            {section(
              "legal.terms.damages.heading",
              "legal.terms.damages.clause1"
            )}
            <br />
            <br />
            {section(
              "legal.terms.liability.heading",
              "legal.terms.liability.clause1",
              "legal.terms.liability.clause2"
            )}
            <br />
            <br />
            {section(
              "legal.terms.release.heading",
              "legal.terms.release.clause1",
              "legal.terms.release.clause2"
            )}
            <br />
            <br />
            {section(
              "legal.terms.governingLaw.heading",
              "legal.terms.governingLaw.clause1"
            )}
            <br />
            <br />
            {section(
              "legal.terms.enforcement.heading",
              "legal.terms.enforcement.clause1"
            )}
            <br />
            <br />
            {section(
              "legal.terms.headings.heading",
              "legal.terms.headings.clause1"
            )}
            <br />
            <br />
            {section(
              "legal.terms.electronicCommunication.heading",
              "legal.terms.electronicCommunication.clause1"
            )}
            <br />
            <br />
            {section(
              "legal.terms.severability.heading",
              "legal.terms.severability.clause1"
            )}
            <br />
            <br />
            {section(
              "legal.terms.transfer.heading",
              "legal.terms.transfer.clause1"
            )}
          </ol>
        </Col>
      </Row>
    </Container>
  );
}
