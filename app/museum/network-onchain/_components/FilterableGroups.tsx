"use client";

import Link from "next/link";
import {
  useDeferredValue,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  VerifiedImage,
  type VerifiedImageCopy,
  type VerifiedImageDerivative,
} from "./VerifiedImage";

export interface FilterableItem {
  readonly key: string;
  readonly href: string;
  readonly label: string;
  /** Shown under the label, for example the record a short text belongs to. */
  readonly secondary?: string | undefined;
  /** Shown only for records that are not verified. */
  readonly badge?:
    | { readonly label: string; readonly tone: string }
    | undefined;
  /** A verified presentation image, shown in image groups. */
  readonly image?:
    | {
        readonly derivatives: readonly VerifiedImageDerivative[];
        readonly alt: string;
      }
    | undefined;
  /** A link beside the item, such as a generative work's live generator. */
  readonly action?:
    | {
        readonly href: string;
        readonly label: string;
        /** Contains the visible label. */
        readonly accessibleName: string;
      }
    | undefined;
}

export interface FilterableGroup {
  readonly key: string;
  readonly anchor: string;
  readonly heading: string;
  readonly kicker?: string | undefined;
  /** Shown under the kicker, with the first group of a run that shares it. */
  readonly intro?: string | undefined;
  readonly headingHref?: string | undefined;
  /** Lines under the heading, such as the accession the works are part of. */
  readonly description?: ReactNode;
  /** An element in `description` that also names the group's lists. */
  readonly descriptionLabelId?: string | undefined;
  /**
   * `gallery`: images at their own proportions, captions aligned in each
   * row. `thumbnails`: smaller images in square frames. Items without an
   * image follow as a list.
   */
  readonly layout?: "list" | "gallery" | "thumbnails" | undefined;
  /** In an image group: the caption under the items that have no image. */
  readonly noImageNote?: string | undefined;
  /** Items shown before a "Show all" disclosure; every item when unset. */
  readonly preview?: number | undefined;
  /** A rule above the group sets it apart from the groups before it. */
  readonly divider?: boolean | undefined;
  readonly items: readonly FilterableItem[];
}

export interface FilterableGroupsCopy {
  readonly image: VerifiedImageCopy;
  readonly label: string;
  /** Contains {count}. */
  readonly showAll: string;
  /** The open disclosure's label. */
  readonly showFewer?: string | undefined;
  readonly placeholder: string;
  readonly empty: string;
  /** Contains {shown} and {total}. */
  readonly count: string;
}

const FOCUS =
  "focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";
const LINK = `tw-break-words tw-text-primary-300 tw-no-underline hover:tw-text-primary-200 hover:tw-underline ${FOCUS}`;
/** Tall images keep a museum-wall height: their width follows this cap. */
const GALLERY_MAX_HEIGHT_REM = 24;

function normalize(value: string): string {
  return value.toLocaleLowerCase().normalize("NFKD").replaceAll(/\p{M}/gu, "");
}

function Badge({ item }: Readonly<{ item: FilterableItem }>) {
  return item.badge === undefined ? null : (
    <span
      className={`tw-inline-flex tw-shrink-0 tw-items-center tw-whitespace-nowrap tw-rounded-md tw-border tw-border-solid tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium ${item.badge.tone}`}
    >
      {item.badge.label}
    </span>
  );
}

function Action({ item }: Readonly<{ item: FilterableItem }>) {
  const { action } = item;
  return action === undefined ? null : (
    <a
      href={action.href}
      rel="noreferrer"
      aria-label={action.accessibleName}
      className={`tw-mt-0.5 tw-flex tw-min-h-6 tw-w-fit tw-items-center tw-gap-1 tw-text-sm ${LINK}`}
    >
      {action.label}
      <span aria-hidden="true">↗</span>
    </a>
  );
}

function ListRow({ item }: Readonly<{ item: FilterableItem }>) {
  return (
    <li className="tw-flex tw-min-w-0 tw-items-baseline tw-justify-between tw-gap-3 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-py-2.5">
      <span className="tw-min-w-0">
        <Link href={item.href} className={`tw-text-base ${LINK}`}>
          {item.label}
        </Link>
        {item.secondary === undefined ? null : (
          <span className="tw-mt-0.5 tw-block tw-text-sm tw-leading-6 tw-text-iron-400">
            {item.secondary}
          </span>
        )}
        <Action item={item} />
      </span>
      <Badge item={item} />
    </li>
  );
}

function ItemList({
  items,
  labelledBy,
}: Readonly<{ items: readonly FilterableItem[]; labelledBy: string }>) {
  // Bare names fit three to a row on wide screens; rows with a second line two.
  const bare = items.every(
    (item) => item.secondary === undefined && item.action === undefined
  );
  return (
    <ul
      aria-labelledby={labelledBy}
      className={`tw-m-0 tw-grid tw-list-none tw-gap-x-8 tw-p-0 md:tw-grid-cols-2 ${
        bare ? "lg:tw-grid-cols-3" : ""
      }`}
    >
      {items.map((item) => (
        <ListRow key={item.key} item={item} />
      ))}
    </ul>
  );
}

function Caption({
  item,
  small,
}: Readonly<{ item: FilterableItem; small: boolean }>) {
  return (
    <div className="tw-mt-2 tw-flex tw-items-start tw-justify-between tw-gap-2">
      <span className="tw-min-w-0">
        <Link
          href={item.href}
          className={`${small ? "tw-text-sm" : "tw-text-base"} ${LINK}`}
        >
          {item.label}
        </Link>
        {item.secondary === undefined ? null : (
          <span
            className={`tw-mt-0.5 tw-block tw-text-iron-400 ${
              small ? "tw-text-xs tw-leading-5" : "tw-text-sm tw-leading-6"
            }`}
          >
            {item.secondary}
          </span>
        )}
      </span>
      <Badge item={item} />
    </div>
  );
}

type Pictured = {
  readonly item: FilterableItem;
  readonly image: NonNullable<FilterableItem["image"]>;
};

/** Works at their own proportions; each row's captions start on one line. */
function Gallery({
  pictured,
  labelledBy,
  copy,
}: Readonly<{
  pictured: readonly Pictured[];
  labelledBy: string;
  copy: FilterableGroupsCopy;
}>) {
  return (
    <ul
      aria-labelledby={labelledBy}
      className="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-gap-x-6 tw-gap-y-10 tw-p-0 min-[480px]:tw-grid-cols-2 lg:tw-grid-cols-3"
    >
      {pictured.map(({ item, image }) => {
        const largest = image.derivatives.at(-1);
        const ratio =
          largest === undefined ? 1 : largest.width / largest.height;
        return (
          <li key={item.key} className="tw-flex tw-min-w-0 tw-flex-col">
            <div className="tw-flex tw-flex-1 tw-items-end">
              <div
                className="tw-w-full"
                style={{
                  maxWidth: `calc(${GALLERY_MAX_HEIGHT_REM}rem * ${ratio.toFixed(4)})`,
                }}
              >
                <VerifiedImage
                  derivatives={image.derivatives}
                  alt={image.alt}
                  copy={copy.image}
                />
              </div>
            </div>
            <Caption item={item} small={false} />
          </li>
        );
      })}
    </ul>
  );
}

/** Smaller works in square frames, so captions line up across the grid. */
function Thumbnails({
  pictured,
  labelledBy,
  copy,
}: Readonly<{
  pictured: readonly Pictured[];
  labelledBy: string;
  copy: FilterableGroupsCopy;
}>) {
  return (
    <ul
      aria-labelledby={labelledBy}
      className="tw-m-0 tw-grid tw-list-none tw-grid-cols-2 tw-gap-x-4 tw-gap-y-6 tw-p-0 min-[480px]:tw-grid-cols-3 sm:tw-grid-cols-4 lg:tw-grid-cols-6"
    >
      {pictured.map(({ item, image }) => (
        <li key={item.key} className="tw-min-w-0">
          <VerifiedImage
            derivatives={image.derivatives}
            alt={image.alt}
            copy={copy.image}
            fit="square"
          />
          <Caption item={item} small />
        </li>
      ))}
    </ul>
  );
}

/** An image group: works with images, then the rest as a list. */
function ImageGroup({
  group,
  labelledBy,
  copy,
}: Readonly<{
  group: FilterableGroup;
  labelledBy: string;
  copy: FilterableGroupsCopy;
}>) {
  const pictured = group.items.flatMap((item) =>
    item.image === undefined ? [] : [{ item, image: item.image }]
  );
  const without = group.items.filter((item) => item.image === undefined);
  const Images = group.layout === "thumbnails" ? Thumbnails : Gallery;
  return (
    <>
      {pictured.length === 0 ? null : (
        <Images pictured={pictured} labelledBy={labelledBy} copy={copy} />
      )}
      {without.length === 0 ? null : (
        <div className={pictured.length === 0 ? undefined : "tw-mt-8"}>
          <ItemList items={without} labelledBy={labelledBy} />
          {group.noImageNote === undefined ? null : (
            <p className="tw-m-0 tw-mt-3 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-400">
              {group.noImageNote}
            </p>
          )}
        </div>
      )}
    </>
  );
}

function GroupItems({
  group,
  labelledBy,
  copy,
  filtering,
}: Readonly<{
  group: FilterableGroup;
  labelledBy: string;
  copy: FilterableGroupsCopy;
  filtering: boolean;
}>) {
  if (group.layout === "gallery" || group.layout === "thumbnails") {
    return <ImageGroup group={group} labelledBy={labelledBy} copy={copy} />;
  }
  const limit =
    filtering || group.preview === undefined
      ? group.items.length
      : group.preview;
  const shown = group.items.slice(0, limit);
  const rest = group.items.slice(limit);
  return (
    <>
      {shown.length === 0 ? null : (
        <ItemList items={shown} labelledBy={labelledBy} />
      )}
      {rest.length === 0 ? null : (
        <details className={`tw-group ${shown.length === 0 ? "" : "tw-mt-2"}`}>
          <summary
            className={`hover:tw-text-primary-200 tw-inline-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-gap-2 tw-text-sm tw-text-primary-300 [&::-webkit-details-marker]:tw-hidden ${FOCUS}`}
          >
            <span
              aria-hidden="true"
              className="tw-inline-block group-open:tw-rotate-90 motion-safe:tw-transition-transform"
            >
              ›
            </span>
            <span
              className={
                copy.showFewer === undefined
                  ? undefined
                  : "group-open:tw-hidden"
              }
            >
              {copy.showAll.replace("{count}", String(group.items.length))}
            </span>
            {copy.showFewer === undefined ? null : (
              <span className="tw-hidden group-open:tw-inline">
                {copy.showFewer}
              </span>
            )}
          </summary>
          <div className="tw-mt-1">
            <ItemList items={rest} labelledBy={labelledBy} />
          </div>
        </details>
      )}
    </>
  );
}

function GroupHeading({
  group,
  level,
}: Readonly<{ group: FilterableGroup; level: 2 | 3 }>) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <Heading
      id={group.anchor}
      className="tw-m-0 tw-mt-1 tw-scroll-mt-24 tw-break-words tw-text-xl tw-font-semibold tw-text-iron-50"
    >
      {group.headingHref === undefined ? (
        group.heading
      ) : (
        <Link href={group.headingHref} className={LINK}>
          {group.heading}
        </Link>
      )}{" "}
      <span className="tw-text-sm tw-font-normal tw-text-iron-400">
        ({group.items.length})
      </span>
    </Heading>
  );
}

/**
 * Grouped record lists with a title filter. The groups arrive fully rendered
 * from the server; the filter only hides rows, and disclosures are native,
 * so the page works without script.
 */
export function FilterableGroups({
  groups,
  copy,
  headingLevel = 3,
  afterFilter,
}: Readonly<{
  groups: readonly FilterableGroup[];
  copy: FilterableGroupsCopy;
  headingLevel?: 2 | 3;
  /** Rendered between the filter and the groups, such as a jump row. */
  afterFilter?: ReactNode;
}>) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const needle = normalize(deferred.trim());
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const filtered = useMemo(
    () =>
      groups.map((group) => ({
        ...group,
        items:
          needle === ""
            ? group.items
            : group.items.filter((item) =>
                normalize(`${item.label} ${item.secondary ?? ""}`).includes(
                  needle
                )
              ),
      })),
    [groups, needle]
  );
  const visible = filtered.filter((group) => group.items.length > 0);
  const shown = visible.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <div>
      <div className="tw-mb-6 tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-items-center sm:tw-gap-4">
        <label
          htmlFor={inputId}
          className="tw-text-sm tw-font-medium tw-text-iron-300"
        >
          {copy.label}
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={copy.placeholder}
          className="tw-min-h-11 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-px-3 tw-text-base tw-text-iron-50 placeholder:tw-text-iron-500 focus:tw-border-primary-400 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 sm:tw-max-w-sm"
        />
        <p aria-live="polite" className="tw-m-0 tw-text-sm tw-text-iron-400">
          {needle === ""
            ? null
            : copy.count
                .replace("{shown}", String(shown))
                .replace("{total}", String(total))}
        </p>
      </div>
      {afterFilter}
      {shown === 0 ? (
        <p className="tw-m-0 tw-text-base tw-text-iron-300">{copy.empty}</p>
      ) : null}
      {visible.map((group, index) => {
        const showKicker =
          group.kicker !== undefined &&
          visible[index - 1]?.kicker !== group.kicker;
        const labelledBy =
          group.descriptionLabelId === undefined
            ? group.anchor
            : `${group.anchor} ${group.descriptionLabelId}`;
        return (
          <section
            key={group.key}
            aria-labelledby={group.anchor}
            id={`${group.anchor}-section`}
            className={`tw-mb-12 tw-scroll-mt-24 ${
              group.divider === true
                ? "tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8"
                : ""
            }`}
          >
            {showKicker ? (
              <p className="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-[0.14em] tw-text-iron-400">
                {group.kicker}
              </p>
            ) : null}
            {showKicker && group.intro !== undefined ? (
              <p className="tw-m-0 tw-mb-5 tw-mt-2 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
                {group.intro}
              </p>
            ) : null}
            <GroupHeading group={group} level={headingLevel} />
            {group.description === undefined ? (
              <div className="tw-mb-3" />
            ) : (
              <div className="tw-mb-4 tw-mt-1 tw-max-w-4xl tw-text-sm tw-leading-6 tw-text-iron-400">
                {group.description}
              </div>
            )}
            <GroupItems
              group={group}
              labelledBy={labelledBy}
              copy={copy}
              filtering={needle !== ""}
            />
          </section>
        );
      })}
    </div>
  );
}
