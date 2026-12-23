import {
  museumLabel,
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import {
  type LabelText,
  MuseumLabel,
} from "@/components/museum/catalogue/MuseumLanguage";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  FOCUS_RING,
  SCROLL_AREA,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import type { SquiggleFacts } from "@/lib/museum/squiggle/facts";
import {
  SQUIGGLE_TYPES,
  type SquiggleType,
} from "@/lib/museum/squiggle/script";
import { SQUIGGLE_SPECTRUMS } from "@/lib/museum/squiggle/traits";
import { proseCount } from "../numbers/numbersText";
import { SquiggleImage } from "../SquiggleImage";
import {
  BY_EYE,
  COMMUNITY_GROUPS,
  countWhere,
  firstTokens,
  nameGroups,
  SPECTRUM_LINES,
  spectrumIs,
  TYPE_BYTES,
  TYPE_LINES,
  typeIs,
  type NameGroup,
} from "./typesModel";

const H2 =
  "tw-m-0 tw-mb-4 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";
const H3 =
  "tw-m-0 tw-scroll-mt-24 tw-text-xl tw-font-semibold tw-tracking-tight tw-text-iron-50";
const PROSE = "tw-m-0 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-200";

function Code({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <pre
      tabIndex={0}
      className={`tw-m-0 tw-max-w-full tw-overflow-x-auto tw-rounded-md tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-4 tw-py-3 tw-text-xs tw-leading-5 tw-text-iron-200 ${SCROLL_AREA} ${FOCUS_RING}`}
    >
      <code>{children}</code>
    </pre>
  );
}

/** The 32 bytes of a hash, the ones a rule reads lit. */
function ByteStrip({
  bytes,
  lit,
  label,
}: Readonly<{
  bytes: readonly number[];
  lit: readonly number[];
  label: LabelText;
}>) {
  return (
    <figure className="tw-m-0 tw-@container/bytes">
      <MuseumLabel
        as="ol"
        {...label}
        className="tw-m-0 tw-grid tw-list-none tw-grid-cols-4 tw-gap-1 tw-p-0 @[17rem]/bytes:tw-grid-cols-8 @[34rem]/bytes:tw-grid-cols-[repeat(16,minmax(0,1fr))]"
      >
        {bytes.map((byte, position) => {
          const on = lit.includes(position);
          return (
            <MuseumLabel
              as="li"
              key={position}
              labelKey="museum.squiggle.types.byte"
              labelValues={{
                position,
                value: byte,
              }}
              className={`tw-flex tw-flex-col tw-items-center tw-rounded tw-py-1 tw-font-mono tw-text-xs tw-leading-4 ${
                on
                  ? "tw-bg-iron-100 tw-text-black"
                  : "tw-bg-iron-900 tw-text-iron-200"
              }`}
            >
              <span
                aria-hidden="true"
                className={on ? "tw-text-iron-600" : "tw-text-iron-400"}
              >
                {position}
              </span>
              <span aria-hidden="true" className="tw-font-semibold">
                {byte}
              </span>
            </MuseumLabel>
          );
        })}
      </MuseumLabel>
    </figure>
  );
}

function Examples({ facts }: Readonly<{ facts: readonly SquiggleFacts[] }>) {
  return (
    <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-2 tw-gap-3 tw-p-0 sm:tw-grid-cols-3 xl:tw-grid-cols-6">
      {facts.map((fact) => (
        <li key={fact.token.tokenId} className="tw-min-w-0">
          <Link
            href={squiggleRoutes.token(fact.token.tokenId)}
            className={`tw-group tw-block tw-no-underline ${FOCUS_RING}`}
          >
            <span className="tw-block tw-overflow-hidden tw-rounded tw-ring-1 tw-ring-iron-800 group-hover:tw-ring-iron-400">
              <SquiggleImage
                hash={fact.token.hash}
                lazy
                label={museumLabel("museum.squiggle.explorer.cardLabel", {
                  number: fact.token.tokenId,
                  type: fact.traits.type,
                })}
              />
            </span>
            <span className="tw-mt-1.5 tw-block tw-text-sm tw-tabular-nums tw-text-iron-300 group-hover:tw-text-white">
              {`#${fact.token.tokenId}`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function CountLine({
  count,
  total,
}: Readonly<{ count: number; total: number }>) {
  return (
    <p className="tw-m-0 tw-text-sm tw-tabular-nums tw-text-iron-400">
      {museumText("museum.squiggle.types.count", {
        count: museumInteger(count),
        total: museumInteger(total),
      })}
    </p>
  );
}

function Block({
  id,
  title,
  count,
  total,
  children,
}: Readonly<{
  id: string;
  title: ReactNode;
  count: number;
  total: number;
  children: ReactNode;
}>) {
  return (
    <section
      aria-labelledby={id}
      className="tw-flex tw-min-w-0 tw-flex-col tw-gap-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8"
    >
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-4 tw-gap-y-1">
        <h3 id={id} className={H3}>
          {title}
        </h3>
        <CountLine count={count} total={total} />
      </div>
      {children}
    </section>
  );
}

const GROUP_LABEL =
  "tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500";

/**
 * On narrow screens the count can wrap below the name. The rule and
 * lowest-numbered token follow. From sm up the table takes its place.
 */
function NamesList({
  groups,
  total,
}: Readonly<{ groups: readonly NameGroup[]; total: number }>) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-6 sm:tw-hidden">
      {groups.map(({ group, rows }) => (
        <section key={group} aria-labelledby={`names-${group}`}>
          <h3 id={`names-${group}`} className={`tw-m-0 ${GROUP_LABEL}`}>
            {museumText(`museum.squiggle.types.group.${group}`)}
          </h3>
          <ul className="tw-m-0 tw-list-none tw-p-0 tw-text-sm tw-leading-6">
            {rows.map((row) => (
              <li
                key={row.trait}
                className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-900 tw-py-2"
              >
                <p className="tw-m-0 tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3 tw-gap-y-1">
                  <span className="tw-min-w-0 tw-font-medium tw-text-iron-100 [overflow-wrap:anywhere]">
                    {row.trait}
                  </span>
                  <span className="tw-shrink-0 tw-tabular-nums tw-text-iron-100">
                    {museumText("museum.squiggle.types.count", {
                      count: museumInteger(row.count),
                      total: museumInteger(total),
                    })}
                  </span>
                </p>
                <p className="tw-m-0 tw-mt-1 tw-text-iron-300">
                  {museumText(`museum.squiggle.types.def.${row.trait}`)}
                </p>
                {row.first === null ? null : (
                  <p className="tw-m-0 tw-flex tw-items-center tw-gap-2 tw-text-iron-400">
                    {museumText("museum.squiggle.types.colFirst")}
                    <Link
                      href={squiggleRoutes.token(row.first)}
                      className={`${TEXT_LINK} tw-inline-flex tw-min-h-11 tw-items-center tw-tabular-nums`}
                    >
                      {`#${row.first}`}
                    </Link>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The names as a table, from sm up. */
function NamesTable({ groups }: Readonly<{ groups: readonly NameGroup[] }>) {
  return (
    <div
      className={`tw-relative tw-hidden tw-max-w-full tw-overflow-x-auto sm:tw-block ${SCROLL_AREA}`}
    >
      <table className="tw-w-full tw-min-w-[36rem] tw-border-collapse tw-text-left tw-text-sm tw-leading-6">
        <caption className="tw-sr-only">
          {museumText("museum.squiggle.types.namesCaption")}
        </caption>
        <thead>
          <tr className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-700 tw-text-iron-400">
            <th scope="col" className="tw-py-2 tw-pr-4 tw-font-medium">
              {museumText("museum.squiggle.types.colName")}
            </th>
            <th scope="col" className="tw-py-2 tw-pr-4 tw-font-medium">
              {museumText("museum.squiggle.types.colRule")}
            </th>
            <th
              scope="col"
              className="tw-py-2 tw-pr-4 tw-text-right tw-font-medium"
            >
              {museumText("museum.squiggle.types.colCount")}
            </th>
            <th scope="col" className="tw-py-2 tw-font-medium">
              {museumText("museum.squiggle.types.colFirst")}
            </th>
          </tr>
        </thead>
        {groups.map(({ group, rows }) => (
          <tbody key={group}>
            <tr>
              <th
                scope="rowgroup"
                colSpan={4}
                className={`tw-pb-1 tw-pt-5 ${GROUP_LABEL}`}
              >
                {museumText(`museum.squiggle.types.group.${group}`)}
              </th>
            </tr>
            {rows.map((row) => (
              <tr
                key={row.trait}
                className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-900 tw-align-top"
              >
                <th
                  scope="row"
                  className="tw-py-2 tw-pr-4 tw-font-medium tw-text-iron-100"
                >
                  {row.trait}
                </th>
                <td className="tw-py-2 tw-pr-4 tw-text-iron-300">
                  {museumText(`museum.squiggle.types.def.${row.trait}`)}
                </td>
                <td className="tw-py-2 tw-pr-4 tw-text-right tw-tabular-nums tw-text-iron-100">
                  {museumInteger(row.count)}
                </td>
                <td className="tw-py-2 tw-tabular-nums">
                  {row.first === null ? null : (
                    <Link
                      href={squiggleRoutes.token(row.first)}
                      className={TEXT_LINK}
                    >
                      {`#${row.first}`}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function typeSlug(type: SquiggleType): string {
  return `type-${type.toLowerCase()}`;
}

/** The six types, the spectrums, and SquiggleDAO's names, with real tokens. */
export function TypesRoom({
  facts,
}: Readonly<{ facts: readonly SquiggleFacts[] }>) {
  const total = facts.length;
  const names = nameGroups(facts);
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-16">
      <section
        aria-labelledby="types"
        className="tw-flex tw-flex-col tw-gap-10"
      >
        <div className="tw-flex tw-flex-col tw-gap-4">
          <h2 id="types" className={H2}>
            {museumText("museum.squiggle.types.typesHeading")}
          </h2>
          <p className={PROSE}>
            {museumText("museum.squiggle.types.typesIntro")}
          </p>
          <p className={PROSE}>
            {museumText("museum.squiggle.types.typesOrder")}
          </p>
        </div>
        {SQUIGGLE_TYPES.map((type) => {
          const examples = firstTokens(facts, typeIs(type));
          const first = examples[0];
          return (
            <Block
              key={type}
              id={typeSlug(type)}
              title={type}
              count={countWhere(facts, typeIs(type))}
              total={total}
            >
              <p className={PROSE}>
                {museumText(`museum.squiggle.types.rule.${type}`)}
              </p>
              <div className="tw-grid tw-min-w-0 tw-gap-4 lg:tw-grid-cols-2 lg:tw-items-start">
                <Code>{TYPE_LINES[type]}</Code>
                {first === undefined ? null : (
                  <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-2">
                    <ByteStrip
                      bytes={first.params.bytes}
                      lit={TYPE_BYTES[type]}
                      label={museumLabel("museum.squiggle.types.bytesOf", {
                        number: first.token.tokenId,
                      })}
                    />
                    <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-500">
                      {museumText("museum.squiggle.types.bytesCaption", {
                        number: first.token.tokenId,
                      })}
                    </p>
                  </div>
                )}
              </div>
              <Examples facts={examples} />
            </Block>
          );
        })}
      </section>

      <section
        aria-labelledby="spectrums"
        className="tw-flex tw-flex-col tw-gap-10"
      >
        <div className="tw-flex tw-flex-col tw-gap-4">
          <h2 id="spectrums" className={H2}>
            {museumText("museum.squiggle.types.spectrumsHeading")}
          </h2>
          <p className={PROSE}>
            {museumText("museum.squiggle.types.spectrumsIntro")}
          </p>
          <Code>{SPECTRUM_LINES}</Code>
          <p className={PROSE}>
            {museumText("museum.squiggle.types.spectrumsLabels")}
          </p>
          <p className={PROSE}>
            {museumText("museum.squiggle.types.spectrumsVonMises")}
          </p>
        </div>
        {SQUIGGLE_SPECTRUMS.filter((spectrum) => spectrum !== "Normal").map(
          (spectrum) => (
            <Block
              key={spectrum}
              id={`spectrum-${spectrum.toLowerCase().replace(/\s+/gu, "-")}`}
              title={spectrum}
              count={countWhere(facts, spectrumIs(spectrum))}
              total={total}
            >
              <p className={PROSE}>
                {museumText(`museum.squiggle.types.spectrum.${spectrum}`)}
              </p>
              <Examples facts={firstTokens(facts, spectrumIs(spectrum))} />
            </Block>
          )
        )}
      </section>

      <section aria-labelledby="names" className="tw-flex tw-flex-col tw-gap-6">
        <h2 id="names" className={H2}>
          {museumText("museum.squiggle.types.namesHeading")}
        </h2>
        <p className={PROSE}>
          {museumText("museum.squiggle.types.namesIntro", {
            count: proseCount(
              COMMUNITY_GROUPS.flatMap((entry) => entry.traits).length
            ),
          })}
        </p>
        <NamesList groups={names} total={total} />
        <NamesTable groups={names} />
        <p className={PROSE}>
          {museumText("museum.squiggle.types.byEye", {
            names: BY_EYE.join(", "),
          })}
        </p>
        <p className="tw-m-0 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-400">
          {museumText("museum.squiggle.types.namesSource")}{" "}
          <a
            href="https://www.squiggledao.com/en/traits-list"
            className={TEXT_LINK}
            rel="noopener noreferrer"
          >
            {museumText("museum.squiggle.types.namesSourceLink")}
          </a>
        </p>
      </section>
    </div>
  );
}
