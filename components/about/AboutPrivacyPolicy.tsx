"use client";

import { LegalReader, useLegalView } from "@/components/legal/LegalReader";
import { formatDate } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/legal-privacy";
import { Fragment } from "react";
import { legalKeys } from "@/components/legal/legalPrivacyKeys";
import { AboutSection } from "@/types/enums";
import Link from "next/link";
import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
} from "./AboutLayout";

export default function AboutPrivacyPolicy() {
  const view = useLegalView(legalKeys);
  const { locale } = view;
  return (
    <Container lang={locale} fluid horizontalPadding={false}>
      <Row>
        <Col>
          <h1>{t(locale, "about.contents.pages.privacyPolicy")}</h1>
          <LegalReader view={view} />
        </Col>
      </Row>
      <Row>
        <Col className="tw-pb-3 tw-pt-2 tw-text-left tw-text-sm tw-leading-6 tw-text-iron-500">
          {t(locale, "legal.privacy.lastUpdated", {
            date: formatDate(locale, "2023-02-23", {
              year: "numeric",
              month: "long",
              day: "numeric",
            }),
          })}
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <>
            <p>
              {tRich(locale, "legal.privacy.intro.clause2", {
                part1: (
                  <Fragment key="part1">
                    <b>Seize</b>
                  </Fragment>
                ),
                part2: (
                  <Fragment key="part2">
                    <b>{t(locale, "legal.privacy.intro.label3")}</b>
                  </Fragment>
                ),
                part3: (
                  <Fragment key="part3">
                    <b>{t(locale, "legal.privacy.intro.label4")}</b>
                  </Fragment>
                ),
                part4: (
                  <Fragment key="part4">
                    <b>{t(locale, "legal.privacy.intro.label5")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <h2>{t(locale, "legal.privacy.index.heading")}</h2>
            <ul>
              <li>{t(locale, "legal.privacy.index.clause1")}</li>
              <li>{t(locale, "legal.privacy.index.clause2")}</li>
              <li>{t(locale, "legal.privacy.index.clause3")}</li>
              <li>{t(locale, "legal.privacy.index.clause4")}</li>
              <li>{t(locale, "legal.privacy.index.clause5")}</li>
              <li>{t(locale, "legal.privacy.index.clause6")}</li>
              <li>{t(locale, "legal.privacy.index.clause7")}</li>
              <li>{t(locale, "legal.privacy.index.clause8")}</li>
              <li>{t(locale, "legal.privacy.index.clause9")}</li>
              <li>{t(locale, "legal.privacy.index.clause10")}</li>
            </ul>
            <h2>{t(locale, "legal.privacy.index.clause1")}</h2>
            <p>
              {tRich(locale, "legal.privacy.collection.clause1", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.collection.label2")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <ul>
              <li>
                {tRich(locale, "legal.privacy.collection.clause3", {
                  part1: (
                    <Fragment key="part1">
                      <b>{t(locale, "legal.privacy.collection.label4")}</b>
                    </Fragment>
                  ),
                })}
              </li>
              <li>
                {tRich(locale, "legal.privacy.collection.clause5", {
                  part1: (
                    <Fragment key="part1">
                      <b>{t(locale, "legal.privacy.collection.label6")}</b>
                    </Fragment>
                  ),
                })}
              </li>
              <li>
                {tRich(locale, "legal.privacy.collection.clause7", {
                  part1: (
                    <Fragment key="part1">
                      <b>{t(locale, "legal.privacy.collection.label8")}</b>
                    </Fragment>
                  ),
                })}
              </li>
            </ul>
            <p>
              {tRich(locale, "legal.privacy.collection.clause9", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.collection.label10")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <ul>
              <li>
                {tRich(locale, "legal.privacy.collection.clause11", {
                  part1: (
                    <Fragment key="part1">
                      <b>{t(locale, "legal.privacy.collection.label12")}</b>
                    </Fragment>
                  ),
                })}
              </li>
              <li>
                {tRich(locale, "legal.privacy.collection.clause13", {
                  part1: (
                    <Fragment key="part1">
                      <b>{t(locale, "legal.privacy.collection.label14")}</b>
                    </Fragment>
                  ),
                })}
              </li>
              <li>
                {tRich(locale, "legal.privacy.collection.clause15", {
                  part1: (
                    <Fragment key="part1">
                      <b>{t(locale, "legal.privacy.collection.label16")}</b>
                    </Fragment>
                  ),
                })}
                <br />
                {t(locale, "legal.privacy.collection.clause17")}
              </li>
            </ul>
            <p>
              {tRich(locale, "legal.privacy.collection.clause18", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.collection.label19")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <ul>
              <li>
                {tRich(locale, "legal.privacy.collection.clause20", {
                  part1: (
                    <Fragment key="part1">
                      <b>{t(locale, "legal.privacy.collection.label21")}</b>
                    </Fragment>
                  ),
                })}
                <br />
                {t(locale, "legal.privacy.collection.clause22")}
              </li>
              <li>
                {tRich(locale, "legal.privacy.collection.clause23", {
                  part1: (
                    <Fragment key="part1">
                      <b>{t(locale, "legal.privacy.collection.label24")}</b>
                    </Fragment>
                  ),
                })}
              </li>
            </ul>
            <p>
              {tRich(locale, "legal.privacy.collection.clause25", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.collection.label26")}</b>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <Link href={`/about/${AboutSection.COOKIE_POLICY}`}>
                      {t(locale, "about.contents.pages.cookiePolicy")}
                    </Link>
                  </Fragment>
                ),
              })}
            </p>
            <h2>{t(locale, "legal.privacy.index.clause2")}</h2>
            <p>{t(locale, "legal.privacy.use.clause1")}</p>
            <p>
              {tRich(locale, "legal.privacy.use.clause2", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.use.label3")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <ul>
              <li>{t(locale, "legal.privacy.use.clause4")}</li>
              <li>{t(locale, "legal.privacy.use.clause5")}</li>
              <li>{t(locale, "legal.privacy.use.clause6")}</li>
              <li>{t(locale, "legal.privacy.use.clause7")}</li>
              <li>{t(locale, "legal.privacy.use.clause8")}</li>
              <li>{t(locale, "legal.privacy.use.clause9")}</li>
            </ul>
            <p>
              {tRich(locale, "legal.privacy.use.clause10", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.use.label11")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.use.clause12", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.use.label13")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.use.clause2", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.use.label15")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <ul>
              <li>{t(locale, "legal.privacy.use.clause16")}</li>
              <li>{t(locale, "legal.privacy.use.clause17")}</li>
              <li>{t(locale, "legal.privacy.use.clause18")}</li>
              <li>{t(locale, "legal.privacy.use.clause19")}</li>
              <li>{t(locale, "legal.privacy.use.clause20")}</li>
            </ul>
            <p>
              {tRich(locale, "legal.privacy.use.clause21", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.use.label22")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <h2>{t(locale, "legal.privacy.index.clause3")}</h2>
            <p>{t(locale, "legal.privacy.sharing.clause1")}</p>
            <p>
              {tRich(locale, "legal.privacy.sharing.clause2", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.sharing.label3")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.sharing.clause4", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.sharing.label5")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.sharing.clause6", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.sharing.label7")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.sharing.clause8", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.sharing.label9")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.sharing.clause10", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.sharing.label11")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.sharing.clause12", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.sharing.label13")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <h2>{t(locale, "legal.privacy.index.clause4")}</h2>
            <p>
              {tRich(locale, "legal.privacy.choices.clause1", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.collection.label26")}</b>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <Link href={`/about/${AboutSection.COOKIE_POLICY}`}>
                      {t(locale, "about.contents.pages.cookiePolicy")}
                    </Link>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.choices.clause4", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.choices.label5")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.choices.clause6", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.choices.label7")}</b>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <a
                      href={`http://www.allaboutdnt.com`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      http://www.allaboutdnt.com
                    </a>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.choices.clause8", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.choices.label9")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <p>
              {tRich(locale, "legal.privacy.choices.clause10", {
                part1: (
                  <Fragment key="part1">
                    <b>{t(locale, "legal.privacy.choices.label11")}</b>
                  </Fragment>
                ),
              })}
            </p>
            <h2>{t(locale, "legal.privacy.index.clause5")}</h2>
            <p>{t(locale, "legal.privacy.otherSites.clause1")}</p>
            <h2>{t(locale, "legal.privacy.index.clause6")}</h2>
            <p>{t(locale, "legal.privacy.security.clause1")}</p>
            <h2>{t(locale, "legal.privacy.internationalTransfer.heading")}</h2>
            <p>{t(locale, "legal.privacy.internationalTransfer.clause1")}</p>
            <h2>{t(locale, "legal.privacy.index.clause8")}</h2>
            <p>
              {tRich(locale, "legal.privacy.children.clause1", {
                link1: (
                  <Fragment key="link1">
                    <Link href={`/about/${AboutSection.CONTACT_US}`}>
                      {t(locale, "legal.privacy.children.link2")}
                    </Link>
                  </Fragment>
                ),
              })}
            </p>
            <h2>{t(locale, "legal.privacy.index.clause9")}</h2>
            <p>{t(locale, "legal.privacy.changes.clause1")}</p>
            <h2>{t(locale, "legal.privacy.euResidents.heading")}</h2>
            <p>{t(locale, "legal.privacy.euResidents.clause1")}</p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label2")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause3")}
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label4")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause5")}
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label6")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause7")}
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label8")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause9")}
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label10")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause11")}
              <br />
              <br />
              {t(locale, "legal.privacy.euResidents.clause12")}
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label13")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause14")}
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label15")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause16")}
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label17")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause18")}
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label19")}</b>
              <br />
              <span lang="en-US">
                You have the right to be subject to a decision solely on
                automated processing, including profiling, which produces legal
                effects concerning you or similarly significantly affects you.
              </span>
            </p>
            <br />
            <p>
              <b>{t(locale, "legal.privacy.euResidents.label21")}</b>
              <br />
              {t(locale, "legal.privacy.euResidents.clause22")}
            </p>
            <h2>{t(locale, "legal.privacy.index.clause10")}</h2>
            <ul>
              <li>
                {tRich(locale, "legal.privacy.contact.clause1", {
                  link1: (
                    <Fragment key="link1">
                      <a
                        href="mailto:privacy@6529.io"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        privacy&#64;6529.io
                      </a>
                    </Fragment>
                  ),
                })}
              </li>
              <li>
                {t(locale, "legal.privacy.contact.clause2")}
                <br />
                <span lang="en-US">
                  6529 Collection LLC
                  <br />
                  2810 N Church St
                  <br />
                  #76435 Wilmington, DE 19802-4447
                  <br />
                  United States of America
                </span>
              </li>
            </ul>
          </>
        </Col>
      </Row>
    </Container>
  );
}
