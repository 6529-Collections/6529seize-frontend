"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/about-contact";
import { Fragment } from "react";
import Link from "next/link";
import {
  ABOUT_BODY_TEXT_CLASS_NAME,
  ABOUT_LEAD_TEXT_CLASS_NAME,
  ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS,
  ABOUT_PAGE_TITLE_CLASS_NAME,
  ABOUT_SECTION_DIVIDER_CLASS_NAME,
  ABOUT_SECTION_HEADING_CLASS_NAME,
  ABOUT_SUPPORTING_TEXT_CLASS_NAME,
} from "./AboutLayout";

const CONTACT_LINK_CLASS =
  "tw-rounded-sm tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

export default function AboutContactUs() {
  const locale = useBrowserLocale();

  return (
    <article
      lang={getMessageLocale(locale, "about.contact.contactUsHeading")}
      className={`tw-w-full tw-pb-16 tw-text-iron-100 ${ABOUT_MOBILE_COLUMN_GUTTER_BREAKOUT_CLASS}`}
    >
      <div className="tw-mx-auto tw-w-full tw-max-w-3xl">
        <header
          className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-px-1 tw-pb-10 tw-pt-4 sm:tw-px-2 sm:tw-pb-12 sm:tw-pt-8`}
        >
          <h1 className={ABOUT_PAGE_TITLE_CLASS_NAME}>
            {t(locale, "about.contact.contactUsHeading")}
          </h1>
          <p
            className={`tw-m-0 tw-mt-6 tw-text-pretty ${ABOUT_LEAD_TEXT_CLASS_NAME}`}
          >
            {tRich(locale, "about.contact.bestWayToFindUs", {
              link1: (
                <Fragment key="link1">
                  <Link
                    className={`${CONTACT_LINK_CLASS} tw-break-all`}
                    href="https://x.com/6529collections"
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    https://x.com/6529collections
                  </Link>
                </Fragment>
              ),
            })}
          </p>
          <p className={`tw-m-0 tw-mt-4 ${ABOUT_SUPPORTING_TEXT_CLASS_NAME}`}>
            {tRich(locale, "about.contact.orEmailUsAt", {
              link1: (
                <Fragment key="link1">
                  <a
                    className={CONTACT_LINK_CLASS}
                    href="mailto:support@6529.io"
                  >
                    support@6529.io
                  </a>
                </Fragment>
              ),
            })}
          </p>
        </header>

        <section
          aria-labelledby="alternative-contact-heading"
          className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-px-1 tw-py-10 sm:tw-px-2 sm:tw-py-12`}
        >
          <h2
            className={ABOUT_SECTION_HEADING_CLASS_NAME}
            id="alternative-contact-heading"
          >
            {t(locale, "about.contact.alternativeContactMethodsHeading")}
          </h2>
          <ul
            className={`tw-m-0 tw-mt-6 tw-space-y-4 tw-pl-5 marker:tw-text-iron-500 ${ABOUT_BODY_TEXT_CLASS_NAME}`}
          >
            <li className="tw-pl-1">
              {tRich(locale, "about.contact.twitterAccounts", {
                link1: (
                  <Fragment key="link1">
                    <Link
                      className={CONTACT_LINK_CLASS}
                      href="https://x.com/punk6529"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      punk6529
                    </Link>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <Link
                      className={CONTACT_LINK_CLASS}
                      href="https://x.com/6529er"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      6529er
                    </Link>
                  </Fragment>
                ),
                link3: (
                  <Fragment key="link3">
                    <Link
                      className={CONTACT_LINK_CLASS}
                      href="https://x.com/teexels"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      teexels
                    </Link>
                  </Fragment>
                ),
              })}
            </li>
            <li className="tw-pl-1">
              {tRich(locale, "about.contact.otherAccounts", {
                link1: (
                  <Fragment key="link1">
                    <Link
                      className={CONTACT_LINK_CLASS}
                      href="https://x.com/punk6529"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      punk6529
                    </Link>
                  </Fragment>
                ),
                link2: (
                  <Fragment key="link2">
                    <Link
                      className={CONTACT_LINK_CLASS}
                      href="https://x.com/6529er"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      6529er
                    </Link>
                  </Fragment>
                ),
                link3: (
                  <Fragment key="link3">
                    <Link
                      className={CONTACT_LINK_CLASS}
                      href="https://x.com/teexels"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      teexels
                    </Link>
                  </Fragment>
                ),
              })}
            </li>
          </ul>
        </section>

        <section
          aria-labelledby="postal-address-intro"
          className="tw-px-1 tw-py-10 sm:tw-px-2 sm:tw-py-12"
        >
          <p
            className={`tw-m-0 ${ABOUT_BODY_TEXT_CLASS_NAME}`}
            id="postal-address-intro"
          >
            {t(locale, "about.contact.sendLetterOrPostcardHere")}
          </p>
          <address
            className={`tw-mt-6 tw-not-italic ${ABOUT_BODY_TEXT_CLASS_NAME}`}
          >
            6529 Collection LLC
            <br />
            2810 N Church St
            <br />
            #76435 Wilmington, DE 19802-4447
            <br />
            United States of America
          </address>
        </section>
      </div>
    </article>
  );
}
