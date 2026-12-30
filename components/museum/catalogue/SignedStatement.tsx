"use client";
import type { MessageLocale } from "@/i18n/locales";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import AiCopyButton from "@/components/ai-page/AiCopyButton";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type {
  CatalogueSignedStatement,
  CatalogueSource,
} from "@/lib/museum/catalogue/types";
import { shortenValue } from "./explorer";
import { RecordProof } from "./RecordProof";
import { SignedStatementVerify } from "./SignedStatementVerify";
import { SCROLL_AREA, TEXT_LINK } from "./styles";

interface SignedStatementProps {
  readonly statement: CatalogueSignedStatement;
  /** The registry the statement's record sits on, for its Record rows. */
  readonly source: CatalogueSource;
  /** Level of the statement's title; its Sources heading is one below. */
  readonly headingLevel?: 2 | 3 | 4;
  /** Accession number to the page of that acquisition, to link the lots. */
  readonly lotHrefs?: Readonly<Record<string, string>> | undefined;
}

const SUBHEADING_LEVEL = { 2: "h3", 3: "h4", 4: "h5" } as const;

const FACT_LABEL = "tw-text-sm tw-font-medium tw-text-iron-400";
const FACT_VALUE =
  "tw-m-0 tw-min-w-0 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-100";

/** "29 November 2026"; null when the recorded value is not a date. */
function signedOnText(
  value: string | null,
  locale: MessageLocale
): string | null {
  return museumDate(value, locale);
}

/** A long value shown short, read in full by assistive technology, copyable. */
function LongValue({
  value,
  spoken,
  copyLabel,
}: Readonly<{ value: string; spoken: string; copyLabel: string }>) {
  const locale = useBrowserLocale();

  return (
    <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1">
      <span title={value}>
        <code
          aria-hidden="true"
          className="tw-font-mono tw-text-[0.8125rem] tw-text-iron-100"
        >
          {shortenValue(value, 10, 8)}
        </code>
        <span className="tw-sr-only">{spoken}</span>
      </span>
      <AiCopyButton
        plain
        value={value}
        text={t(locale, "museum.catalogue.shell.record.copy")}
        copiedText={t(locale, "museum.catalogue.shell.record.copied")}
        failedText={t(locale, "museum.catalogue.shell.record.copyFailed")}
        label={copyLabel}
      />
    </span>
  );
}

function Fact({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="tw-contents">
      <dt className={FACT_LABEL}>{label}</dt>
      <dd className={FACT_VALUE}>{children}</dd>
    </div>
  );
}

function Lots({
  lots,
  hrefs,
}: Readonly<{
  lots: readonly string[];
  hrefs: Readonly<Record<string, string>> | undefined;
}>) {
  return (
    <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-p-0 tw-tabular-nums">
      {lots.map((lot) => {
        const href = hrefs?.[lot];
        return (
          <li key={lot}>
            {href === undefined ? (
              lot
            ) : (
              <Link href={href} className={TEXT_LINK}>
                {lot}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A statement signed with an Ethereum key, shown from its own record: the
 * exact signed text, the signer, the date, the lots it covers and a Verify
 * signature control that recovers the signer in the browser. The record's
 * proof is the source; other publications are a secondary link.
 */
export function SignedStatement({
  statement,
  source,
  headingLevel = 3,
  lotHrefs,
}: SignedStatementProps) {
  const locale = useBrowserLocale();

  const Heading = `h${headingLevel}` as const;
  const SubHeading = SUBHEADING_LEVEL[headingLevel];
  const headingId = `statement-${statement.proof.subjectId.slice(2, 14)}`;
  const [primaryName, ...otherNames] = statement.signerNames;
  const signedOn = signedOnText(statement.signedOn, locale);

  return (
    <article aria-labelledby={headingId} className="tw-min-w-0 tw-max-w-3xl">
      <Heading
        id={headingId}
        className="tw-m-0 tw-break-words tw-text-xl tw-font-semibold tw-leading-snug tw-text-iron-50"
      >
        {statement.title}
      </Heading>

      {/* Focusable so a keyboard can scroll the text where it is clipped. */}
      <section
        aria-label={t(locale, "museum.catalogue.shell.statement.text")}
        tabIndex={0}
        className={`tw-mt-4 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-4 tw-py-4 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 sm:tw-px-6 sm:tw-py-5 md:tw-max-h-[28rem] md:tw-overflow-y-auto md:tw-pb-0 ${SCROLL_AREA}`}
      >
        <blockquote
          lang="en-US"
          className="tw-m-0 tw-whitespace-pre-wrap tw-text-[0.9375rem] tw-leading-7 tw-text-iron-100 [overflow-wrap:anywhere]"
        >
          {statement.message}
        </blockquote>
        {/* From md up the box scrolls: the text fades at its lower edge
            while more follows, and at the end the fade is the box's bottom
            padding, over no text. */}
        <div
          aria-hidden="true"
          className="tw-pointer-events-none tw-sticky tw-bottom-0 tw-hidden tw-h-8 tw-bg-gradient-to-t tw-from-iron-950 tw-to-transparent md:tw-block"
        />
      </section>

      <dl className="tw-m-0 tw-mt-6 tw-grid tw-gap-x-6 tw-gap-y-3 sm:tw-grid-cols-[minmax(8rem,10rem)_minmax(0,1fr)]">
        <Fact label={t(locale, "museum.catalogue.shell.statement.signer")}>
          {primaryName === undefined ? null : (
            <span className="tw-block">{primaryName}</span>
          )}
          <LongValue
            value={statement.signer}
            spoken={t(locale, "museum.catalogue.shell.statement.addressFull", {
              address: statement.signer,
            })}
            copyLabel={t(
              locale,
              "museum.catalogue.shell.statement.copyAddress"
            )}
          />
          {otherNames.length === 0 ? null : (
            <span className="tw-block tw-text-iron-400">
              {t(locale, "museum.catalogue.shell.statement.otherNames", {
                names: otherNames.join(", "),
              })}
            </span>
          )}
        </Fact>
        {signedOn === null || statement.signedOn === null ? null : (
          <Fact label={t(locale, "museum.catalogue.shell.statement.signedOn")}>
            <time dateTime={statement.signedOn}>{signedOn}</time>
          </Fact>
        )}
        {statement.lots.length === 0 ? null : (
          <Fact
            label={t(
              locale,
              statement.lots.length === 1
                ? "museum.catalogue.shell.statement.lotsOne"
                : "museum.catalogue.shell.statement.lots"
            )}
          >
            <Lots lots={statement.lots} hrefs={lotHrefs} />
          </Fact>
        )}
        <Fact label={t(locale, "museum.catalogue.shell.statement.signature")}>
          <LongValue
            value={statement.signature}
            spoken={t(
              locale,
              "museum.catalogue.shell.statement.signatureFull",
              { signature: statement.signature }
            )}
            copyLabel={t(
              locale,
              "museum.catalogue.shell.statement.copySignature"
            )}
          />
        </Fact>
      </dl>

      <div className="tw-mt-6 tw-space-y-3">
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(locale, "museum.catalogue.shell.statement.verifyExplain")}
        </p>
        <SignedStatementVerify
          message={statement.message}
          signature={statement.signature}
          signer={statement.signer}
          // The check proves the address, so the result names the address.
          signerName={statement.signer}
        />
      </div>

      <div className="tw-mt-8 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6">
        <SubHeading className="tw-m-0 tw-mb-4 tw-text-base tw-font-semibold tw-text-iron-100">
          {t(locale, "museum.catalogue.shell.statement.sources")}
        </SubHeading>
        <RecordProof proof={statement.proof} source={source} />
        {statement.publishedAt.length === 0 ? null : (
          <p className="tw-m-0 tw-mt-4 tw-text-xs tw-leading-5 tw-text-iron-400">
            {t(locale, "museum.catalogue.shell.statement.alsoPublished")}{" "}
            {statement.publishedAt.map((link, index) => (
              <Fragment key={link.href}>
                {index === 0 ? null : ", "}
                <a href={link.href} rel="noreferrer" className={TEXT_LINK}>
                  {link.label}
                </a>
              </Fragment>
            ))}
          </p>
        )}
      </div>
    </article>
  );
}
