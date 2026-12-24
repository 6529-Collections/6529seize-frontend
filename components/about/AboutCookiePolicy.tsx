"use client";

import { LegalReader, useLegalView } from "@/components/legal/LegalReader";
import "@/i18n/namespaces/legal-cookies";

import {
  CONSENT_ESSENTIAL_COOKIE,
  CONSENT_EULA_COOKIE,
  CONSENT_PERFORMANCE_COOKIE,
} from "@/constants/constants";
import { formatDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import Toggle from "react-toggle";
import { useCookieConsent } from "../cookies/CookieConsentContext";
import {
  AboutCol as Col,
  AboutContainer as Container,
  AboutRow as Row,
  AboutTable as Table,
} from "./AboutLayout";

const COOKIE_POLICY_TABLE_CLASS = [
  "tw-min-w-[42rem] tw-border-separate tw-border-spacing-0 tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-text-left tw-text-sm tw-leading-6 tw-text-iron-300",
  "[&_th]:tw-bg-iron-950/60 [&_th]:tw-p-3 [&_th]:tw-font-semibold [&_th]:tw-text-iron-100",
  "[&_td]:tw-border-0 [&_td]:tw-border-t [&_td]:tw-border-solid [&_td]:tw-border-white/[0.07] [&_td]:tw-p-3 [&_td]:tw-align-top",
].join(" ");

const COOKIE_POLICY_LAST_UPDATED = "2026-11-06";

type CookiePolicyMessageKey = Extract<
  MessageKey,
  `about.cookiePolicy.${string}`
>;

interface AwsRumCookie {
  readonly name: string;
  readonly purposeKey: CookiePolicyMessageKey;
  readonly lifespanKey: CookiePolicyMessageKey;
}

// aws-rum-web (`allowCookies: true`) writes these with `Domain=<hostname>`,
// so on 6529.io they are `.6529.io` domain cookies.
const AWS_RUM_USER_ID_COOKIE = "cwr_u";
const AWS_RUM_SESSION_COOKIE = "cwr_s";

const AWS_RUM_COOKIES: readonly AwsRumCookie[] = [
  {
    name: AWS_RUM_USER_ID_COOKIE,
    purposeKey: "about.cookiePolicy.awsRum.userId.purpose",
    lifespanKey: "about.cookiePolicy.awsRum.userId.lifespan",
  },
  {
    name: AWS_RUM_SESSION_COOKIE,
    purposeKey: "about.cookiePolicy.awsRum.session.purpose",
    lifespanKey: "about.cookiePolicy.awsRum.session.lifespan",
  },
];

function CookieTableHead({ locale }: { readonly locale: SupportedLocale }) {
  return (
    <thead>
      <tr>
        <th>{t(locale, "about.cookiePolicy.table.domain")}</th>
        <th>{t(locale, "about.cookiePolicy.table.cookies")}</th>
        <th>{t(locale, "about.cookiePolicy.table.cookiesUsed")}</th>
        <th>{t(locale, "about.cookiePolicy.table.lifespan")}</th>
      </tr>
    </thead>
  );
}

function AwsRumCookieRows({
  locale,
  firstPartyLabel,
}: {
  readonly locale: SupportedLocale;
  readonly firstPartyLabel: string;
}) {
  return (
    <>
      {AWS_RUM_COOKIES.map((cookie) => (
        <tr key={cookie.name}>
          <td>.6529.io</td>
          <td>
            {t(locale, "about.cookiePolicy.cookieWithProvider", {
              cookie: cookie.name,
              provider: t(locale, "about.cookiePolicy.awsRum.provider"),
            })}
            <span className="tw-block tw-text-iron-400">
              {t(locale, cookie.purposeKey)}
            </span>
          </td>
          <td>{firstPartyLabel}</td>
          <td>{t(locale, cookie.lifespanKey)}</td>
        </tr>
      ))}
    </>
  );
}

const legalKeys = [
  "legal.cookies.list.heading",
  "legal.cookies.list.overview",
  "legal.cookies.necessary.heading",
  "legal.cookies.necessary.description",
  "legal.cookies.necessary.session",
  "legal.cookies.performance.heading",
  "legal.cookies.performance.description",
  "legal.cookies.retention.heading",
  "legal.cookies.retention.description",
  "legal.cookies.performance.enabled",
  "legal.cookies.performance.disabled",
  "about.contents.pages.cookiePolicy",
  "about.cookiePolicy.lastUpdated",
  "about.cookiePolicy.table.domain",
  "about.cookiePolicy.table.cookies",
  "about.cookiePolicy.table.cookiesUsed",
  "about.cookiePolicy.table.lifespan",
  "about.cookiePolicy.firstParty",
  "about.cookiePolicy.lifespan.sevenDays",
  "about.cookiePolicy.lifespan.oneYear",
  "about.cookiePolicy.cookieWithProvider",
  "about.cookiePolicy.awsRum.provider",
  "about.cookiePolicy.awsRum.userId.purpose",
  "about.cookiePolicy.awsRum.userId.lifespan",
  "about.cookiePolicy.awsRum.session.purpose",
  "about.cookiePolicy.awsRum.session.lifespan",
  "about.cookiePolicy.awsRum.sampling",
] as const;

export default function AboutCookiePolicy() {
  const view = useLegalView(legalKeys);
  const { locale } = view;
  const { showCookieConsent, consent, reject, performanceConsent } =
    useCookieConsent();
  const firstPartyLabel = t(locale, "about.cookiePolicy.firstParty");
  const sevenDaysLabel = t(locale, "about.cookiePolicy.lifespan.sevenDays");
  const oneYearLabel = t(locale, "about.cookiePolicy.lifespan.oneYear");

  // The toggle shows the consent provider's choice, so a change made in the
  // banner (or a failed save) is reflected here. The provider reads the
  // consent cookie after mounting, so server HTML and the hydration render
  // show "Disabled" until then.
  const isPerformanceCookiesEnabled = performanceConsent === true;

  const togglePerformanceCookies = () => {
    if (isPerformanceCookiesEnabled) {
      reject();
    } else {
      consent();
    }
  };

  return (
    <Container
      lang={locale}
      dir={view.documentDirection}
      fluid
      horizontalPadding={false}
    >
      <Row>
        <Col>
          <h1>{t(locale, "about.contents.pages.cookiePolicy")}</h1>
          <LegalReader view={view} />
        </Col>
      </Row>
      <Row>
        <Col
          lang={view.browser}
          dir={view.controlDirection}
          className="tw-pb-3 tw-pt-2 tw-text-left tw-text-sm tw-leading-6 tw-text-iron-500"
        >
          {t(view.browser, "about.cookiePolicy.lastUpdated", {
            date: formatDate(view.browser, COOKIE_POLICY_LAST_UPDATED, {
              year: "numeric",
              month: "long",
              day: "numeric",
            }),
          })}
        </Col>
      </Row>
      <Row>
        <Col>
          <Container fluid horizontalPadding={false}>
            <Row className="tw-pb-3">
              <Col>
                <h2 className="tw-mb-0">
                  {t(locale, "legal.cookies.list.heading")}
                </h2>
              </Col>
            </Row>
            <Row className="tw-pb-2 tw-pt-2">
              <Col>
                <p>{t(locale, "legal.cookies.list.overview")}</p>
              </Col>
            </Row>
          </Container>
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <Container fluid horizontalPadding={false}>
            <Row className="tw-pb-3">
              <Col>
                <h3
                  lang={view.browser}
                  dir={view.controlDirection}
                  id="strictly-necessary-cookies-heading"
                  className="tw-mb-0"
                >
                  {t(view.browser, "legal.cookies.necessary.heading")}
                </h3>
              </Col>
            </Row>
            <Row className="tw-pt-2">
              <Col>{t(locale, "legal.cookies.necessary.description")}</Col>
            </Row>
            <Row className="tw-pt-5">
              <Col
                role="region"
                aria-labelledby="strictly-necessary-cookies-heading"
                tabIndex={0}
                className="tw-overflow-x-auto tw-rounded-lg focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black"
              >
                <Table className={COOKIE_POLICY_TABLE_CLASS}>
                  <CookieTableHead locale={locale} />
                  <tbody>
                    <tr>
                      <td>6529.io</td>
                      <td>
                        <a
                          href="https://cookiepedia.co.uk/cookies/AWSALBTGCORS"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          AWSALBTGCORS
                        </a>{" "}
                        (Amazon Web Services)
                      </td>
                      <td>{firstPartyLabel}</td>
                      <td>{sevenDaysLabel}</td>
                    </tr>
                    <tr>
                      <td>6529.io</td>
                      <td>
                        <a
                          href="https://cookiepedia.co.uk/cookies/AWSALBTG"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          AWSALBTG
                        </a>{" "}
                        (Amazon Web Services)
                      </td>
                      <td>{firstPartyLabel}</td>
                      <td>{sevenDaysLabel}</td>
                    </tr>
                    <tr>
                      <td>6529.io</td>
                      <td>
                        {t(locale, "legal.cookies.necessary.session", {
                          cookie: "__Host-wallet-auth",
                        })}
                      </td>
                      <td>{firstPartyLabel}</td>
                      <td>{sevenDaysLabel}</td>
                    </tr>
                    <tr>
                      <td>6529.io</td>
                      <td>{CONSENT_ESSENTIAL_COOKIE}</td>
                      <td>{firstPartyLabel}</td>
                      <td>{oneYearLabel}</td>
                    </tr>
                    <tr>
                      <td>6529.io</td>
                      <td>{CONSENT_EULA_COOKIE}</td>
                      <td>{firstPartyLabel}</td>
                      <td>{oneYearLabel}</td>
                    </tr>
                  </tbody>
                </Table>
              </Col>
            </Row>
          </Container>
        </Col>
      </Row>
      <Row className="tw-pb-3 tw-pt-3">
        <Col>
          <Container fluid horizontalPadding={false}>
            <Row className="tw-pb-3">
              <Col
                lang={view.browser}
                dir={view.controlDirection}
                className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2"
              >
                <h3 id="performance-cookies-heading" className="tw-mb-0">
                  {t(view.browser, "legal.cookies.performance.heading")}
                </h3>
                <span className="tw-flex tw-items-center tw-gap-2">
                  <label
                    htmlFor={"performance-cookies-toggle"}
                    id="performance-cookies-state"
                    className="tw-text-iron-100"
                  >
                    <b>
                      {isPerformanceCookiesEnabled
                        ? t(view.browser, "legal.cookies.performance.enabled")
                        : t(view.browser, "legal.cookies.performance.disabled")}
                    </b>
                  </label>
                  <Toggle
                    disabled={showCookieConsent}
                    id={"performance-cookies-toggle"}
                    aria-labelledby="performance-cookies-heading performance-cookies-state"
                    checked={isPerformanceCookiesEnabled}
                    onChange={togglePerformanceCookies}
                  />
                </span>
              </Col>
            </Row>
            <Row className="tw-pt-2">
              <Col>{t(locale, "legal.cookies.performance.description")}</Col>
            </Row>
            <Row className="tw-pt-5">
              <Col
                role="region"
                aria-labelledby="performance-cookies-heading"
                tabIndex={0}
                className="tw-overflow-x-auto tw-rounded-lg focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black"
              >
                <Table className={COOKIE_POLICY_TABLE_CLASS}>
                  <CookieTableHead locale={locale} />
                  <tbody>
                    <tr>
                      <td>6529.io</td>
                      <td>{CONSENT_PERFORMANCE_COOKIE}</td>
                      <td>{firstPartyLabel}</td>
                      <td>{oneYearLabel}</td>
                    </tr>
                    <tr>
                      <td>.6529.io</td>
                      <td>
                        <a
                          href="https://cookiepedia.co.uk/cookies/_ga_"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          _ga_71NLVV3KY3
                        </a>{" "}
                        (Google Analytics)
                      </td>
                      <td>{firstPartyLabel}</td>
                      <td>{oneYearLabel}</td>
                    </tr>
                    <tr>
                      <td>.6529.io</td>
                      <td>
                        <a
                          href="https://cookiepedia.co.uk/cookies/_ga"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          _ga
                        </a>{" "}
                        (Google Analytics)
                      </td>
                      <td>{firstPartyLabel}</td>
                      <td>{oneYearLabel}</td>
                    </tr>
                    <tr>
                      <td>.6529.io</td>
                      <td>
                        <a
                          href="https://cookiepedia.co.uk/cookies/_gid"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          _gid
                        </a>{" "}
                        (Google Analytics)
                      </td>
                      <td>{firstPartyLabel}</td>
                      <td>{oneYearLabel}</td>
                    </tr>
                    <AwsRumCookieRows
                      locale={locale}
                      firstPartyLabel={firstPartyLabel}
                    />
                  </tbody>
                </Table>
              </Col>
            </Row>
            <Row className="tw-pt-3">
              <Col>
                {t(locale, "about.cookiePolicy.awsRum.sampling", {
                  userIdCookie: AWS_RUM_USER_ID_COOKIE,
                  sessionCookie: AWS_RUM_SESSION_COOKIE,
                })}
              </Col>
            </Row>
            <Row className="tw-pt-2">
              <Col>
                <Container fluid horizontalPadding={false}>
                  <Row className="tw-pb-3">
                    <Col>
                      <h4 className="tw-mb-0">
                        {t(locale, "legal.cookies.retention.heading")}
                      </h4>
                    </Col>
                  </Row>
                  <Row>
                    <Col>
                      {t(locale, "legal.cookies.retention.description")}
                    </Col>
                  </Row>
                </Container>
              </Col>
            </Row>
          </Container>
        </Col>
      </Row>
    </Container>
  );
}
