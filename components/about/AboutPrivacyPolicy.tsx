"use client";

import { useLegalView } from "@/components/legal/LegalReader";
import AboutLegalHeader from "./AboutLegalHeader";
import { t, tRich, type MessageKey } from "@/i18n/messages";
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
  const emphasized = (clause: MessageKey, label: MessageKey) =>
    tRich(locale, clause, { part1: <b key="part1">{t(locale, label)}</b> });
  return (
    <Container
      lang={locale}
      dir={view.documentDirection}
      fluid
      horizontalPadding={false}
    >
      <AboutLegalHeader
        view={view}
        title={t(locale, "about.contents.pages.privacyPolicy")}
        updated="legal.privacy.lastUpdated"
        date="2023-02-23"
      />
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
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
            {(
              [
                "legal.privacy.index.clause1",
                "legal.privacy.index.clause2",
                "legal.privacy.index.clause3",
                "legal.privacy.index.clause4",
                "legal.privacy.index.clause5",
                "legal.privacy.index.clause6",
                "legal.privacy.index.clause7",
                "legal.privacy.index.clause8",
                "legal.privacy.index.clause9",
                "legal.privacy.index.clause10",
              ] as const
            ).map((key) => (
              <li key={key}>{t(locale, key)}</li>
            ))}
          </ul>
          <h2>{t(locale, "legal.privacy.index.clause1")}</h2>
          <p>
            {emphasized(
              "legal.privacy.collection.clause1",
              "legal.privacy.collection.label2"
            )}
          </p>
          <ul>
            <li>
              {emphasized(
                "legal.privacy.collection.clause3",
                "legal.privacy.collection.label4"
              )}
            </li>
            <li>
              {emphasized(
                "legal.privacy.collection.clause5",
                "legal.privacy.collection.label6"
              )}
            </li>
            <li>
              {emphasized(
                "legal.privacy.collection.clause7",
                "legal.privacy.collection.label8"
              )}
            </li>
          </ul>
          <p>
            {emphasized(
              "legal.privacy.collection.clause9",
              "legal.privacy.collection.label10"
            )}
          </p>
          <ul>
            <li>
              {emphasized(
                "legal.privacy.collection.clause11",
                "legal.privacy.collection.label12"
              )}
            </li>
            <li>
              {emphasized(
                "legal.privacy.collection.clause13",
                "legal.privacy.collection.label14"
              )}
            </li>
            <li>
              {emphasized(
                "legal.privacy.collection.clause15",
                "legal.privacy.collection.label16"
              )}
              <br />
              {t(locale, "legal.privacy.collection.clause17")}
            </li>
          </ul>
          <p>
            {emphasized(
              "legal.privacy.collection.clause18",
              "legal.privacy.collection.label19"
            )}
          </p>
          <ul>
            <li>
              {emphasized(
                "legal.privacy.collection.clause20",
                "legal.privacy.collection.label21"
              )}
              <br />
              {t(locale, "legal.privacy.collection.clause22")}
            </li>
            <li>
              {emphasized(
                "legal.privacy.collection.clause23",
                "legal.privacy.collection.label24"
              )}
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
            {emphasized(
              "legal.privacy.use.clause2",
              "legal.privacy.use.label3"
            )}
          </p>
          <ul>
            {(
              [
                "legal.privacy.use.clause4",
                "legal.privacy.use.clause5",
                "legal.privacy.use.clause6",
                "legal.privacy.use.clause7",
                "legal.privacy.use.clause8",
                "legal.privacy.use.clause9",
              ] as const
            ).map((key) => (
              <li key={key}>{t(locale, key)}</li>
            ))}
          </ul>
          <p>
            {emphasized(
              "legal.privacy.use.clause10",
              "legal.privacy.use.label11"
            )}
          </p>
          <p>
            {emphasized(
              "legal.privacy.use.clause12",
              "legal.privacy.use.label13"
            )}
          </p>
          <p>
            {emphasized(
              "legal.privacy.use.clause2",
              "legal.privacy.use.label15"
            )}
          </p>
          <ul>
            {(
              [
                "legal.privacy.use.clause16",
                "legal.privacy.use.clause17",
                "legal.privacy.use.clause18",
                "legal.privacy.use.clause19",
                "legal.privacy.use.clause20",
              ] as const
            ).map((key) => (
              <li key={key}>{t(locale, key)}</li>
            ))}
          </ul>
          <p>
            {emphasized(
              "legal.privacy.use.clause21",
              "legal.privacy.use.label22"
            )}
          </p>
          <h2>{t(locale, "legal.privacy.index.clause3")}</h2>
          <p>{t(locale, "legal.privacy.sharing.clause1")}</p>
          <p>
            {emphasized(
              "legal.privacy.sharing.clause2",
              "legal.privacy.sharing.label3"
            )}
          </p>
          <p>
            {emphasized(
              "legal.privacy.sharing.clause4",
              "legal.privacy.sharing.label5"
            )}
          </p>
          <p>
            {emphasized(
              "legal.privacy.sharing.clause6",
              "legal.privacy.sharing.label7"
            )}
          </p>
          <p>
            {emphasized(
              "legal.privacy.sharing.clause8",
              "legal.privacy.sharing.label9"
            )}
          </p>
          <p>
            {emphasized(
              "legal.privacy.sharing.clause10",
              "legal.privacy.sharing.label11"
            )}
          </p>
          <p>
            {emphasized(
              "legal.privacy.sharing.clause12",
              "legal.privacy.sharing.label13"
            )}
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
            {emphasized(
              "legal.privacy.choices.clause4",
              "legal.privacy.choices.label5"
            )}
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
            {emphasized(
              "legal.privacy.choices.clause8",
              "legal.privacy.choices.label9"
            )}
          </p>
          <p>
            {emphasized(
              "legal.privacy.choices.clause10",
              "legal.privacy.choices.label11"
            )}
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
            <span lang="en-US" dir="ltr">
              You have the right to be subject to a decision solely on automated
              processing, including profiling, which produces legal effects
              concerning you or similarly significantly affects you.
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
              <span lang="en-US" dir="ltr">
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
        </Col>
      </Row>
    </Container>
  );
}
