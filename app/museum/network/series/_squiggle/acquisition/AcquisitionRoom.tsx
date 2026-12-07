import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { ArtworkViewer } from "@/components/museum/catalogue/ArtworkViewer";
import { captionDate } from "@/components/museum/catalogue/captionDate";
import { isoDay, museumDate } from "@/components/museum/catalogue/museumDate";
import {
  LIST_LINK,
  QUIET_BUTTON,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { workCaptionText } from "@/components/museum/catalogue/WorkCard";
import { formatInteger, formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/museum-squiggle";
import type {
  CatalogueLink,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";
import { SquiggleImage } from "../SquiggleImage";
import {
  MUSEUM_SQUIGGLE_HASH,
  RECORD_DAYS,
  transferWhen,
  type AcquisitionRoomModel,
} from "./acquisitionModel";

const locale = DEFAULT_LOCALE;
const KEY = "museum.squiggle.acquisition";

const SECTION_HEADING =
  "tw-m-0 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";

type StepKey =
  | "proposal"
  | "offer"
  | "vote"
  | "proceeds"
  | "discussion"
  | "wallet"
  | "choice"
  | "price"
  | "art"
  | "delivery"
  | "accession";

interface Fact {
  readonly label: string;
  readonly value: string;
}

/** One dated entry of the chronology. */
interface RoomStep {
  readonly key: StepKey;
  /** ISO day or time. */
  readonly date: string;
  readonly body: ReactNode;
  readonly facts: readonly Fact[];
  readonly links: readonly CatalogueLink[];
}

/** A message with React parts in its placeholders. */
function Rich({
  messageKey,
  params,
}: Readonly<{
  messageKey: MessageKey;
  params: Readonly<Record<string, ReactNode>>;
}>) {
  const parts = tRich<ReactNode>(locale, messageKey, params);
  return (
    <>
      {parts.map((part, index) => (
        // The parts are the message's fixed order; they have no other identity.
        <Fragment key={index}>{part}</Fragment>
      ))}
    </>
  );
}

function eth(ether: string): string {
  return t(locale, `${KEY}.eth`, { amount: ether });
}

/** "13:54 UTC" from an ISO time; null for a bare day. */
function utcTime(value: string | null): string | null {
  if (value === null || !/T\d{2}:\d{2}/u.test(value)) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return t(locale, `${KEY}.time`, {
    time: date.toISOString().slice(11, 16),
  });
}

function present<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

/** Links each step can cite, built once from the model. */
function evidenceLinks(model: AcquisitionRoomModel) {
  const { vote, acquisition, accessioned, work } = model;
  const voteDate = museumDate(vote?.date ?? null);
  const link = (href: string | null, label: string): CatalogueLink | null =>
    href === null ? null : { label, href };
  const accessionDate = museumDate(accessioned?.date ?? null);
  return {
    vote:
      vote === null || voteDate === null
        ? null
        : link(
            vote.decision.href,
            t(locale, `${KEY}.link.vote`, { date: voteDate })
          ),
    chronology: link(model.chronologyHref, t(locale, `${KEY}.link.chronology`)),
    funding: link(model.fundingHref, t(locale, `${KEY}.link.funding`)),
    statements: link(model.statementsHref, t(locale, `${KEY}.link.statements`)),
    receipt: link(model.stepsHref, t(locale, `${KEY}.link.receipt`)),
    // Named by kind, not by title: since release 11 the work and its
    // acquisition record share the title "Chromie Squiggle #6529".
    work: { label: t(locale, `${KEY}.link.work`), href: work.href },
    acquisition:
      acquisition === null
        ? null
        : link(acquisition.href, t(locale, `${KEY}.link.acquisitionRecord`)),
    accession:
      accessionDate === null
        ? null
        : link(
            accessioned?.evidence?.href ?? null,
            t(locale, `${KEY}.link.accession`, { date: accessionDate })
          ),
  };
}

function paragraph(children: ReactNode, key: string): ReactNode {
  return (
    <p key={key} className="tw-m-0">
      {children}
    </p>
  );
}

/**
 * MadaCollects's transfer: on the entry's day, its time, or "the same day"
 * when the record gives no time; on another day, its date.
 */
function contributionSentence(
  model: AcquisitionRoomModel,
  entry: string
): ReactNode {
  const { contribution } = model;
  if (contribution === null) return null;
  const { ether } = contribution;
  if (ether === null) return null;
  const amount = eth(ether);
  const when = transferWhen(contribution.date, entry);
  if (when === null) return null;
  switch (when.kind) {
    case "time":
      return t(locale, `${KEY}.step.price.contributionTime`, {
        time: t(locale, `${KEY}.time`, { time: when.time }),
        amount,
      });
    case "sameDay":
      return t(locale, `${KEY}.step.price.contributionSameDay`, { amount });
    case "date": {
      const date = museumDate(when.day);
      return date === null
        ? null
        : t(locale, `${KEY}.step.price.contributionDate`, { date, amount });
    }
  }
}

function deliveryBody(model: AcquisitionRoomModel): ReactNode {
  const { received, paid, minted, price } = model;
  const receivedTime = utcTime(received?.date ?? null);
  if (receivedTime === null) return null;
  const mintDate = museumDate(minted?.date ?? null);
  const first =
    model.fromMinter && mintDate !== null
      ? t(locale, `${KEY}.step.delivery.received`, {
          time: receivedTime,
          mintDate,
        })
      : t(locale, `${KEY}.step.delivery.receivedPlain`, {
          time: receivedTime,
        });
  const paidTime = utcTime(paid?.date ?? null);
  const second =
    paidTime === null || price === null
      ? null
      : t(locale, `${KEY}.step.delivery.paid`, {
          time: paidTime,
          price: eth(price),
        });
  return [
    paragraph(first, "received"),
    second === null ? null : paragraph(second, "paid"),
  ];
}

function voteFacts(model: AcquisitionRoomModel): Fact[] {
  const { vote } = model;
  if (vote === null) return [];
  const time = utcTime(vote.date);
  return [
    vote.voters === null
      ? null
      : {
          label: t(locale, `${KEY}.fact.voters`),
          value: formatInteger(locale, vote.voters),
        },
    vote.tdh === null
      ? null
      : {
          label: t(locale, `${KEY}.fact.tdh`),
          value: formatInteger(locale, vote.tdh),
        },
    time === null
      ? null
      : { label: t(locale, `${KEY}.fact.decided`), value: time },
  ].filter(present);
}

/**
 * The chronology, from the proposal to the accession: each entry dated,
 * in one or two sentences, with the pages that record it. Dates and
 * amounts come from the catalogue; the days in `RECORD_DAYS` and the
 * facts the catalogue does not hold come from the lot's chronology, which
 * every such entry links.
 */
function roomSteps(model: AcquisitionRoomModel): RoomStep[] {
  const links = evidenceLinks(model);
  const text = (
    key: "proposal" | "offer" | "vote" | "discussion" | "wallet" | "accession"
  ) => t(locale, `${KEY}.step.${key}.text`);
  const cite = (...items: (CatalogueLink | null)[]) => items.filter(present);
  const { proceeds, price } = model;
  const voteDate = model.vote?.date ?? null;
  const proceedsEther = proceeds?.ether ?? null;
  const contributionEther = model.contribution?.ether ?? null;
  const receivedDate = model.received?.date ?? null;
  const accessionDate = model.accessioned?.date ?? null;
  const contributionLine = contributionSentence(model, RECORD_DAYS.price);
  const steps: (RoomStep | null)[] = [
    {
      key: "proposal",
      date: RECORD_DAYS.proposal,
      body: text("proposal"),
      facts: [],
      links: cite(links.vote, links.chronology),
    },
    {
      key: "offer",
      date: RECORD_DAYS.offer,
      body: text("offer"),
      facts: [],
      links: cite(links.chronology),
    },
    voteDate === null
      ? null
      : {
          key: "vote",
          date: voteDate,
          body: text("vote"),
          facts: voteFacts(model),
          links: cite(links.vote),
        },
    proceeds === null || proceedsEther === null
      ? null
      : {
          key: "proceeds",
          date: proceeds.date,
          body: t(locale, `${KEY}.step.proceeds.text`, {
            amount: eth(proceedsEther),
          }),
          facts: [],
          links: cite(links.funding, links.chronology),
        },
    {
      key: "discussion",
      date: RECORD_DAYS.discussion,
      body: text("discussion"),
      facts: [],
      links: cite(links.chronology),
    },
    model.agentFunding === null
      ? null
      : {
          key: "wallet",
          date: model.agentFunding.date,
          body: text("wallet"),
          facts: [],
          links: cite(links.statements, links.chronology),
        },
    {
      key: "choice",
      date: RECORD_DAYS.choice,
      body:
        contributionEther === null
          ? t(locale, `${KEY}.step.choice.textNoAmount`)
          : t(locale, `${KEY}.step.choice.text`, {
              amount: eth(contributionEther),
            }),
      facts: [],
      links: cite(links.chronology),
    },
    price === null
      ? null
      : {
          key: "price",
          date: RECORD_DAYS.price,
          body: [
            paragraph(
              t(locale, `${KEY}.step.price.text`, { price: eth(price) }),
              "price"
            ),
            contributionLine === null
              ? null
              : paragraph(contributionLine, "contribution"),
          ],
          facts: [],
          links: cite(links.statements, links.chronology),
        },
    {
      key: "art",
      date: RECORD_DAYS.art,
      body: paragraph(
        <Rich
          messageKey={`${KEY}.step.art.text`}
          params={{ title: <i>{t(locale, `${KEY}.step.art.title`)}</i> }}
        />,
        "art"
      ),
      facts: [],
      // The art vote was in its own Wave; the Main Stage decision is not it.
      links: cite(links.chronology),
    },
    receivedDate === null
      ? null
      : {
          key: "delivery",
          date: receivedDate,
          body: deliveryBody(model),
          facts: [],
          links: cite(links.receipt, links.statements),
        },
    accessionDate === null
      ? null
      : {
          key: "accession",
          date: accessionDate,
          body: text("accession"),
          facts: [],
          links: cite(links.work, links.acquisition, links.accession),
        },
  ];
  // In time order (a day alone counts as its first moment); entries at the
  // same moment keep the order above.
  const moment = (value: string) => {
    const time = Date.parse(value);
    return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
  };
  return steps
    .filter(present)
    .map((step, index) => ({ step, index }))
    .sort(
      (left, right) =>
        moment(left.step.date) - moment(right.step.date) ||
        left.index - right.index
    )
    .map(({ step }) => step);
}

/** #6529: the catalogue's verified still, else the token drawn from its hash. */
function WorkFigure({ work }: Readonly<{ work: CatalogueWork }>) {
  const date = captionDate(work);
  const artists = formatList(
    locale,
    work.artists.map((artist) => artist.label)
  );
  return (
    <figure className="tw-m-0 tw-mb-16 tw-max-w-4xl">
      {work.image === null ? (
        <div className="tw-overflow-hidden tw-rounded-sm tw-ring-1 tw-ring-iron-800">
          <SquiggleImage
            hash={MUSEUM_SQUIGGLE_HASH}
            label={t(locale, `${KEY}.drawnLabel`)}
          />
        </div>
      ) : (
        <ArtworkViewer
          image={work.image}
          caption={workCaptionText(work)}
          copyright={work.copyright}
          size="hero"
          priority
        />
      )}
      <figcaption className="tw-mt-2 tw-space-y-1 tw-text-sm tw-leading-6">
        <span className="tw-block tw-text-iron-100">
          <Link href={work.href} prefetch={false} className={TEXT_LINK}>
            {artists === "" ? null : `${artists}, `}
            <i>{work.title}</i>
            {date === null ? null : `, ${date}`}
          </Link>
        </span>
        {work.creditLine === null ? null : (
          <span className="tw-block tw-text-iron-400">{work.creditLine}</span>
        )}
        {work.image === null ? (
          <span className="tw-block tw-text-iron-500">
            {t(locale, `${KEY}.drawnNote`)}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

function StepFacts({ facts }: Readonly<{ facts: readonly Fact[] }>) {
  if (facts.length === 0) return null;
  return (
    <dl className="tw-m-0 tw-mt-4 tw-flex tw-flex-wrap tw-gap-x-8 tw-gap-y-2">
      {facts.map((fact) => (
        <div key={fact.label} className="tw-flex tw-flex-col">
          <dt className="tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500">
            {fact.label}
          </dt>
          <dd className="tw-m-0 tw-text-base tw-tabular-nums tw-text-iron-50">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The pages that record an entry, after a small label. One line of inline
 * items, so a long link wraps on its own instead of taking the label with it.
 */
function StepLinks({ links }: Readonly<{ links: readonly CatalogueLink[] }>) {
  if (links.length === 0) return null;
  return (
    <p className="tw-m-0 tw-mt-2 tw-text-sm">
      <span className="tw-mr-5 tw-inline-flex tw-min-h-11 tw-items-center tw-align-middle tw-text-xs tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500">
        {t(locale, `${KEY}.record`)}
      </span>
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          prefetch={false}
          className={`tw-mr-5 tw-inline-flex tw-min-h-11 tw-items-center tw-break-words tw-align-middle ${TEXT_LINK}`}
        >
          {link.label}
        </Link>
      ))}
    </p>
  );
}

/**
 * The entries on a rail: on a phone the date sits above each entry beside
 * the rail; from the small breakpoint up it takes its own column.
 */
function Chronology({ steps }: Readonly<{ steps: readonly RoomStep[] }>) {
  return (
    <section aria-labelledby="chronology" className="tw-mb-16 tw-min-w-0">
      <h2 id="chronology" className={`${SECTION_HEADING} tw-mb-8`}>
        {t(locale, `${KEY}.chronology`)}
      </h2>
      <ol className="tw-m-0 tw-max-w-4xl tw-list-none tw-p-0">
        {steps.map((step, index) => {
          const last = index === steps.length - 1;
          const day = isoDay(step.date);
          return (
            <li
              key={step.key}
              className="tw-grid tw-grid-cols-[1rem_minmax(0,1fr)] tw-gap-x-4 sm:tw-grid-cols-[10rem_1rem_minmax(0,1fr)] sm:tw-gap-x-6"
            >
              <div
                aria-hidden="true"
                className="tw-relative tw-col-start-1 tw-row-span-2 tw-row-start-1 sm:tw-col-start-2"
              >
                <span className="tw-absolute tw-left-1/2 tw-top-[0.45rem] tw-size-2.5 -tw-translate-x-1/2 tw-rounded-full tw-bg-iron-300" />
                {last ? null : (
                  <span className="tw-absolute tw-bottom-0 tw-left-1/2 tw-top-6 tw-w-px -tw-translate-x-1/2 tw-bg-iron-800" />
                )}
              </div>
              <p className="tw-col-start-2 tw-row-start-1 tw-m-0 tw-text-sm tw-font-medium tw-leading-6 tw-text-iron-400 sm:tw-col-start-1 sm:tw-pt-0.5 sm:tw-text-right">
                <time dateTime={day ?? step.date}>{museumDate(step.date)}</time>
              </p>
              <div
                className={`tw-col-start-2 tw-row-start-2 tw-min-w-0 sm:tw-col-start-3 sm:tw-row-span-2 sm:tw-row-start-1 ${last ? "" : "tw-pb-10"}`}
              >
                <h3 className="tw-m-0 tw-break-words tw-text-lg tw-font-semibold tw-leading-7 tw-text-iron-50">
                  {t(locale, `${KEY}.step.${step.key}.heading`)}
                </h3>
                <div className="tw-mt-2 tw-max-w-2xl tw-space-y-2 tw-break-words tw-text-base tw-leading-7 tw-text-iron-200">
                  {typeof step.body === "string" ? (
                    <p className="tw-m-0">{step.body}</p>
                  ) : (
                    step.body
                  )}
                </div>
                <StepFacts facts={step.facts} />
                <StepLinks links={step.links} />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The work, the acquisition, the vote and the Meme Card, each to its page. */
function CataloguePages({ model }: Readonly<{ model: AcquisitionRoomModel }>) {
  const voteDate = museumDate(model.vote?.date ?? null);
  const rows: { readonly label: string; readonly link: CatalogueLink }[] = [
    {
      label: t(locale, `${KEY}.pages.work`),
      link: { label: model.work.title, href: model.work.href },
    },
    model.acquisition === null
      ? null
      : {
          label: t(locale, `${KEY}.pages.acquisition`),
          link: {
            label: model.acquisition.title,
            href: model.acquisition.href,
          },
        },
    model.vote === null || voteDate === null
      ? null
      : {
          label: t(locale, `${KEY}.pages.decision`),
          link: {
            label: t(locale, `${KEY}.pages.voteName`, { date: voteDate }),
            href: model.vote.decision.href,
          },
        },
    model.memeCard === null
      ? null
      : { label: t(locale, `${KEY}.pages.memeCard`), link: model.memeCard },
  ].filter(present);
  return (
    <section aria-labelledby="catalogue-pages" className="tw-min-w-0">
      <h2 id="catalogue-pages" className={`${SECTION_HEADING} tw-mb-6`}>
        {t(locale, `${KEY}.pages.heading`)}
      </h2>
      <dl className="tw-m-0 tw-max-w-3xl">
        {rows.map((row) => (
          <div
            key={row.link.href}
            className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-3 sm:tw-grid sm:tw-grid-cols-[10rem_minmax(0,1fr)] sm:tw-items-center sm:tw-gap-x-6 sm:tw-py-1"
          >
            <dt className="tw-text-sm tw-font-medium tw-text-iron-400">
              {row.label}
            </dt>
            <dd className="tw-m-0 tw-min-w-0">
              <Link
                href={row.link.href}
                prefetch={false}
                className={`tw-inline-flex tw-min-h-11 tw-items-center tw-text-base ${LIST_LINK}`}
              >
                {row.link.label}
              </Link>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The Acquisition room: #6529, the chronology of its purchase, and its pages. */
export function AcquisitionRoom({
  model,
}: Readonly<{ model: AcquisitionRoomModel }>) {
  return (
    <>
      <WorkFigure work={model.work} />
      <Chronology steps={roomSteps(model)} />
      <CataloguePages model={model} />
    </>
  );
}

/** When the catalogue cannot be read: a line and a way to try again. */
export function AcquisitionUnavailable({
  retryHref,
}: Readonly<{ retryHref: string }>) {
  return (
    <div
      role="alert"
      className="tw-flex tw-max-w-3xl tw-flex-col tw-items-start tw-gap-4 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-p-6"
    >
      <p className="tw-m-0 tw-text-iron-200">
        {t(locale, `${KEY}.unavailable`)}
      </p>
      <a href={retryHref} className={QUIET_BUTTON}>
        {t(locale, `${KEY}.retry`)}
      </a>
    </div>
  );
}
