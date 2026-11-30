import Link from "next/link";
import type { ReactNode } from "react";
import { formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { onchainMuseumRecordHref } from "@/lib/museum/onchain/fields";
import type { OnchainWorkImage } from "@/lib/museum/onchain/media";
import { refusedUses } from "@/lib/museum/onchain/recordFormat";
import type {
  OnchainRightsView,
  OnchainWorkImageView,
} from "@/lib/museum/onchain/works";
import { usesList } from "../../_components/labels";
import { TEXT_LINK } from "../../_components/OnchainParts";
import {
  VerifiedImage,
  type VerifiedImageCopy,
} from "../../_components/VerifiedImage";

const locale = DEFAULT_LOCALE;

/**
 * The tallest the image may be: three quarters of the viewport, less the
 * page header above it, so the whole work fits the first screen of a
 * 1440 x 1000 window; never shorter than 18rem.
 */
const HEIGHT_CAP = "max(18rem, min(75vh, 100vh - 23rem))";

function verifiedImageCopy(): VerifiedImageCopy {
  return {
    checking: t(locale, "museum.onchain.image.checking"),
    failed: t(locale, "museum.onchain.image.failed"),
    unavailable: t(locale, "museum.onchain.image.unavailable"),
    retry: t(locale, "museum.onchain.image.retry"),
    recordVerified: t(locale, "museum.onchain.image.recordVerified"),
  };
}

/** The credit as recorded, else built from the work's artists and title. */
function workCredit(view: OnchainWorkImageView): string | null {
  if (view.recordedCredit !== null) return view.recordedCredit;
  if (view.artists.length === 0) return null;
  const artists = formatList(locale, view.artists);
  // A title that already ends a sentence ("Take the Key!") takes no period.
  const title = /[.!?…]$/u.test(view.title) ? view.title : `${view.title}.`;
  return view.program === null
    ? t(locale, "museum.onchain.image.creditBuiltNoProgram", {
        artists,
        title,
      })
    : t(locale, "museum.onchain.image.creditBuilt", {
        artists,
        title,
        program: view.program,
      });
}

/** A restricted statement's line: the uses it refuses, or where they are named. */
function restrictedLine(
  record: OnchainRightsView["record"],
  licence: string,
  named: boolean
): string {
  const refused = refusedUses(record);
  if (refused.length === 0) {
    return named
      ? t(locale, "museum.onchain.rights.seeStatement")
      : t(locale, "museum.onchain.rights.licenceSeeStatement", { licence });
  }
  const uses = usesList(refused);
  return named
    ? t(locale, "museum.onchain.rights.refused", { uses })
    : t(locale, "museum.onchain.rights.licenceRefused", { licence, uses });
}

/** The presentation manifest's rights status, unless the credit states it. */
function manifestRightsLine(
  manifestStatus: string | null,
  creditText: string | null
): string | null {
  if (manifestStatus === null) return null;
  const lead = manifestStatus.split(";")[0]?.trim() ?? "";
  if (lead !== "" && creditText?.includes(lead) === true) return null;
  return t(locale, "museum.onchain.image.rights", { status: manifestStatus });
}

/**
 * The rights the registry records for the work (PRV_RIGHTS), naming the
 * uses a restricted statement refuses, else the presentation manifest's
 * rights status. A licence the credit already names is not repeated.
 */
function rightsLine(
  rights: readonly OnchainRightsView[],
  manifestStatus: string | null,
  creditText: string | null
): string | null {
  const recorded = rights.find((item) => item.licence !== null);
  const licence = recorded?.licence ?? null;
  if (recorded === undefined || licence === null) {
    return manifestRightsLine(manifestStatus, creditText);
  }
  const named = creditText?.includes(licence) === true;
  if (recorded.status === "restricted") {
    return restrictedLine(recorded.record, licence, named);
  }
  if (named) return null;
  if (recorded.status === "licensed") {
    return t(locale, "museum.onchain.image.rightsLicensed", { licence });
  }
  return manifestRightsLine(manifestStatus, creditText);
}

/** The manifest's reuse terms, unless the caption already names the license. */
function termsLine(
  terms: readonly string[],
  named: readonly (string | null)[]
): string | null {
  if (terms.length === 0) return t(locale, "museum.onchain.image.noTerms");
  const text = terms.join(" ");
  const licence = /CC [A-Z-]+ \d\.\d/u.exec(text)?.[0];
  if (
    licence !== undefined &&
    named.some((line) => line?.includes(licence) === true)
  ) {
    return null;
  }
  return text;
}

/** A thumbnail's width: a media record points to the work's full image. */
const THUMBNAIL_WIDTH = "12rem";

/**
 * A verified image whole, at its proportions, no taller than the cap (or as a
 * thumbnail), with its caption directly beside its right edge on wide screens
 * and under it on narrow ones.
 */
function ImageWithCaption({
  image,
  eager,
  caption,
  thumbnail = false,
}: Readonly<{
  image: OnchainWorkImage;
  eager: boolean;
  caption: ReactNode;
  thumbnail?: boolean;
}>) {
  const largest = image.derivatives.at(-1);
  const ratio = largest === undefined ? 1 : largest.width / largest.height;
  const width = thumbnail
    ? THUMBNAIL_WIDTH
    : `calc(${HEIGHT_CAP} * ${ratio.toFixed(4)})`;
  return (
    <figure className="tw-m-0 tw-mb-10 tw-max-w-6xl lg:tw-flex lg:tw-items-start lg:tw-gap-8">
      <div
        className="tw-min-w-0"
        style={{ maxWidth: width, flex: `0 1 ${width}` }}
      >
        <VerifiedImage
          derivatives={image.derivatives}
          alt={image.altText}
          copy={verifiedImageCopy()}
          eager={eager}
        />
      </div>
      <figcaption className="tw-mt-3 tw-max-w-prose tw-space-y-1 tw-text-sm tw-leading-6 tw-text-iron-300 lg:tw-mt-0 lg:tw-w-72 lg:tw-flex-none">
        {caption}
      </figcaption>
    </figure>
  );
}

/**
 * A work's principal image with its credit, rights and reuse terms as the
 * caption beside it. The image appears only after the browser has checked
 * its bytes.
 */
export function RecordFigure({
  view,
  eager = false,
}: Readonly<{ view: OnchainWorkImageView; eager?: boolean }>) {
  const { image } = view;
  const creditText = workCredit(view);
  const rights = rightsLine(view.rights, image.rightsStatus, creditText);
  const terms = termsLine(image.rightsTerms, [creditText, rights]);
  // The statement the rights line was taken from: the first with a licence.
  const statement = (
    view.rights.find((item) => item.licence !== null) ?? view.rights[0]
  )?.record;
  return (
    <ImageWithCaption
      image={image}
      eager={eager}
      caption={
        <>
          {creditText === null ? null : (
            <p className="tw-m-0 tw-text-iron-100">{creditText}</p>
          )}
          {rights === null ? null : (
            <p className="tw-m-0">
              {rights}
              {statement === undefined ? null : (
                <>
                  {" "}
                  <Link
                    href={onchainMuseumRecordHref(statement.subjectId)}
                    className={TEXT_LINK}
                  >
                    {t(locale, "museum.onchain.image.rightsLink")}
                  </Link>
                </>
              )}
            </p>
          )}
          {terms === null ? null : (
            <p className="tw-m-0 tw-text-iron-400">{terms}</p>
          )}
        </>
      }
    />
  );
}

/**
 * A media record's file as a thumbnail: the work's own record shows it in
 * full, so the image appears at full size once.
 */
export function MediaFigure({
  image,
  caption,
}: Readonly<{ image: OnchainWorkImage; caption: ReactNode }>) {
  return (
    <ImageWithCaption
      image={image}
      eager
      thumbnail
      caption={<p className="tw-m-0 tw-text-iron-100">{caption}</p>}
    />
  );
}
