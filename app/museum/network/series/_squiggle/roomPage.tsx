import { museumText } from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { QUIET_BUTTON } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import {
  SQUIGGLE_SERIES_SLUG,
  squiggleRoutes,
  type SquiggleRoom,
} from "@/lib/museum/squiggle/exhibition";

const locale = DEFAULT_LOCALE;

export interface SlugParams {
  readonly params: Promise<{ slug: string }>;
}

/** The exhibition's rooms exist only under the Chromie Squiggle series. */
export async function requireSquiggleSeries(
  params: Promise<{ slug: string }>
): Promise<void> {
  const { slug } = await params;
  if (slug !== SQUIGGLE_SERIES_SLUG) notFound();
}

/** A room's title and description, for the browser and search engines. */
export async function roomMetadata(
  params: Promise<{ slug: string }>,
  room: SquiggleRoom
): Promise<Metadata> {
  await requireSquiggleSeries(params);
  const roomTitle = t(locale, `museum.squiggle.room.${room}`);
  return museumMetadata({
    title: `${roomTitle} · ${t(locale, "museum.squiggle.rooms.hub")}`,
    description: t(locale, `museum.squiggle.meta.${room}`),
    path: squiggleRoutes.room(room),
  });
}

/** When the token set cannot be read: a line and a way to try again. */
export function TokenSetUnavailable({
  retryHref,
}: Readonly<{ retryHref: string }>) {
  return (
    <div className="tw-flex tw-flex-col tw-items-start tw-gap-4 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-p-6">
      <p className="tw-m-0 tw-text-iron-200">
        {museumText("museum.squiggle.explorer.unavailable")}
      </p>
      <a href={retryHref} className={QUIET_BUTTON}>
        {museumText("museum.squiggle.explorer.retry")}
      </a>
    </div>
  );
}
