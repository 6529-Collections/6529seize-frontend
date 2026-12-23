import { MuseumLabel } from "@/components/museum/catalogue/MuseumLanguage";
import {
  museumInteger,
  museumText,
} from "@/components/museum/catalogue/museumText";
import Link from "next/link";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";
import "@/i18n/namespaces/museum-squiggle";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import {
  neighbouringRooms,
  SQUIGGLE_ROOMS,
  squiggleRoutes,
  type SquiggleRoom,
} from "@/lib/museum/squiggle/exhibition";
import { RoomBarList } from "./RoomBarList";

export function roomName(room: SquiggleRoom) {
  return museumText(`museum.squiggle.room.${room}`);
}

export function roomLine(room: SquiggleRoom) {
  return museumText(`museum.squiggle.roomLine.${room}`);
}

function roomNumber(room: SquiggleRoom): number {
  return SQUIGGLE_ROOMS.indexOf(room) + 1;
}

/**
 * The exhibition's rooms in a row: the hub, then rooms 1 to 9, the current
 * one marked. From lg up the row wraps; below it the row scrolls sideways
 * (`RoomBarList`).
 */
export function RoomBar({
  current,
}: Readonly<{ current: SquiggleRoom | null }>) {
  const item = (
    href: string,
    label: ReactNode,
    active: boolean,
    number: number | null
  ) => (
    <li key={href} className="tw-shrink-0">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-whitespace-nowrap tw-rounded-full tw-border tw-border-solid tw-px-3.5 tw-text-sm tw-no-underline tw-transition-colors ${
          active
            ? "tw-border-iron-200 tw-bg-iron-100 tw-font-semibold tw-text-black"
            : "tw-border-iron-800 tw-bg-transparent tw-text-iron-200 hover:tw-border-iron-500 hover:tw-text-white"
        } ${FOCUS_RING} focus-visible:tw-rounded-full`}
      >
        {number === null ? null : (
          <span
            aria-hidden="true"
            className={`tw-tabular-nums ${active ? "tw-text-iron-700" : "tw-text-iron-500"}`}
          >
            {museumInteger(number)}
          </span>
        )}
        {number === null ? (
          label
        ) : (
          <>
            <span className="tw-sr-only">
              {museumText("museum.squiggle.rooms.number", {
                number: museumInteger(number),
              })}
              :{" "}
            </span>
            {label}
          </>
        )}
      </Link>
    </li>
  );
  return (
    <MuseumLabel
      as="nav"
      labelKey="museum.squiggle.rooms.navLabel"
      className="tw-mb-10 tw-w-full tw-min-w-0 tw-max-w-full tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-pb-4 [contain:inline-size]"
    >
      <RoomBarList
        current={
          current === null ? squiggleRoutes.hub : squiggleRoutes.room(current)
        }
      >
        {item(
          squiggleRoutes.hub,
          museumText("museum.squiggle.rooms.hub"),
          current === null,
          null
        )}
        {SQUIGGLE_ROOMS.map((room, index) =>
          item(
            squiggleRoutes.room(room),
            roomName(room),
            current === room,
            index + 1
          )
        )}
      </RoomBarList>
    </MuseumLabel>
  );
}

/**
 * Previous and next room, at the foot of a room. On a page inside a room (a
 * token's page in Room 1) the first link leads back to that room instead.
 */
function RoomPager({
  room,
  inside,
}: Readonly<{ room: SquiggleRoom; inside: boolean }>) {
  const { previous, next } = neighbouringRooms(room);
  const card = (
    href: string,
    eyebrow: ReactNode,
    label: ReactNode,
    direction: "previous" | "next"
  ) => (
    <Link
      href={href}
      rel={direction === "previous" ? "prev" : "next"}
      className={`tw-group tw-flex tw-min-h-11 tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-1 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3 tw-no-underline hover:tw-border-iron-500 ${
        direction === "next" ? "tw-items-end tw-text-right" : ""
      } ${FOCUS_RING} focus-visible:tw-rounded-lg`}
    >
      <span className="tw-text-xs tw-uppercase tw-tracking-wider tw-text-iron-500">
        {eyebrow}
      </span>
      <span className="tw-break-words tw-text-base tw-font-medium tw-text-iron-100 group-hover:tw-text-white">
        {label}
      </span>
    </Link>
  );
  const link = (
    target: SquiggleRoom | null,
    direction: "previous" | "next"
  ) => {
    // The hub is the entrance, not a room before the first or after the last.
    if (target === null) {
      return card(
        squiggleRoutes.hub,
        museumText("museum.squiggle.rooms.backToEntrance"),
        museumText("museum.squiggle.rooms.backToHub"),
        direction
      );
    }
    return card(
      squiggleRoutes.room(target),
      direction === "previous"
        ? museumText("museum.squiggle.rooms.previous")
        : museumText("museum.squiggle.rooms.next"),
      roomName(target),
      direction
    );
  };
  return (
    <MuseumLabel
      as="nav"
      labelKey="museum.squiggle.rooms.navLabel"
      className="tw-mt-16 tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row"
    >
      {inside
        ? card(
            squiggleRoutes.room(room),
            museumText("museum.squiggle.rooms.backToRoom"),
            roomName(room),
            "previous"
          )
        : link(previous, "previous")}
      {link(next, "next")}
    </MuseumLabel>
  );
}

/**
 * A room of the exhibition: the trail, the room bar, the room's name and
 * line, its content, and the way to the rooms on either side.
 */
export function RoomShell({
  room,
  children,
  trailEnd,
  lead,
}: Readonly<{
  room: SquiggleRoom;
  children: ReactNode;
  /** A last crumb after the room (a token's page). */
  trailEnd?: { readonly label: string; readonly href: string };
  /** Replaces the room's standard line under the heading. */
  lead?: ReactNode;
}>) {
  return (
    <article className="tw-min-w-0">
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.collection.title",
            href: museumRoutes.collection,
          },
          {
            labelKey: "museum.squiggle.rooms.hub",
            href: squiggleRoutes.hub,
          },
          {
            labelKey: `museum.squiggle.room.${room}`,
            href: squiggleRoutes.room(room),
          },
          ...(trailEnd === undefined ? [] : [trailEnd]),
        ]}
      />
      <RoomBar current={room} />
      {trailEnd === undefined ? (
        <header className="tw-mb-10 tw-max-w-3xl">
          <p className="tw-m-0 tw-mb-2 tw-text-sm tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500">
            {museumText("museum.squiggle.rooms.number", {
              number: museumInteger(roomNumber(room)),
            })}
          </p>
          <h1 className="tw-m-0 tw-break-words tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-5xl">
            {roomName(room)}
          </h1>
          <div className="tw-m-0 tw-mt-4 tw-text-lg tw-leading-8 tw-text-iron-300">
            {lead ?? <p className="tw-m-0">{roomLine(room)}</p>}
          </div>
        </header>
      ) : null}
      {children}
      <RoomPager room={room} inside={trailEnd !== undefined} />
    </article>
  );
}
