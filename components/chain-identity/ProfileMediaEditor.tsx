"use client";

import { PhotoIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import Button from "@/components/utils/button/Button";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import { useIdentityImages } from "@/hooks/useIdentityImages";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { parseContentCid } from "@/lib/identity-content/contentCid";
import type { PublicationContext } from "@/lib/identity-content/publication";
import { HELP, LABEL, ROW } from "./IdentityFormPanel";
import ProfileImagePicker, {
  fileInputId,
  useProfileImagePreview,
} from "./ProfileImagePicker";

type BannerTab = "gradient" | "image";
const COLOR_KEYS = {
  banner1: "chainIdentity.profile.banner1",
  banner2: "chainIdentity.profile.banner2",
} as const;

/** The name of each colour's Clear button, for a screen reader. */
const CLEAR_KEYS = {
  banner1: "chainIdentity.profile.banner1Clear",
  banner2: "chainIdentity.profile.banner2Clear",
} as const;

/** A colour the picker can show: "#1f3a8a". */
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** The colour picker as a round swatch, as 6529.io's settings show it. */
const COLOR_SWATCH_CLASS =
  "tw-block tw-size-9 tw-shrink-0 tw-cursor-pointer tw-overflow-hidden tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-ring-1 tw-ring-inset tw-ring-white/15 contrast-more:tw-outline contrast-more:tw-outline-1 contrast-more:tw-outline-iron-500 contrast-more:focus-visible:tw-outline-primary-400 focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 [&::-moz-color-swatch]:tw-rounded-full [&::-moz-color-swatch]:tw-border-0 [&::-webkit-color-swatch-wrapper]:tw-p-0 [&::-webkit-color-swatch]:tw-rounded-full [&::-webkit-color-swatch]:tw-border-0";

function BannerColor({
  field,
  value,
  saved,
  errorId,
  locale,
  onChange,
}: {
  readonly field: keyof typeof COLOR_KEYS;
  readonly value: string;
  readonly saved: string;
  readonly errorId?: string | undefined;
  readonly locale: PublicationContext["locale"];
  readonly onChange: (value: string) => void;
}) {
  const swatch = useRef<HTMLInputElement>(null);
  const hasColor = HEX_COLOR.test(value);
  const noneId = `chain-profile-${field}-none`;
  const describedBy = [errorId, hasColor ? undefined : noneId]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="tw-min-w-0 [overflow-wrap:anywhere]">
      <label htmlFor={`chain-profile-${field}`} className={LABEL}>
        {t(locale, COLOR_KEYS[field])}
      </label>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-1.5">
        <input
          ref={swatch}
          id={`chain-profile-${field}`}
          type="color"
          className={COLOR_SWATCH_CLASS}
          value={hasColor ? value.toLowerCase() : "#000000"}
          aria-invalid={errorId ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(event) => {
            const picked = event.target.value;
            // The saved colour picked again is no change: it would cost
            // a fee for nothing.
            onChange(
              picked.toLowerCase() === saved.toLowerCase() ? saved : picked
            );
          }}
        />
        {hasColor ? (
          // A colour set is taken off by saving the field empty.
          <Button
            variant="ghost"
            size="xs"
            className="!tw-h-auto tw-min-h-8 tw-max-w-full !tw-whitespace-normal"
            aria-label={t(locale, CLEAR_KEYS[field])}
            onClick={() => {
              // The swatch then reads "Not set" where the button was.
              flushSync(() => onChange(""));
              swatch.current?.focus();
            }}
          >
            {t(locale, "chainIdentity.profile.colorClear")}
          </Button>
        ) : (
          <span id={noneId} className={HELP}>
            {t(locale, "chainIdentity.profile.colorNone")}
          </span>
        )}
      </div>
    </div>
  );
}

// A chosen file has a named preview. Saved and empty backgrounds are decorative.
function previewAccessibility(src: string | null, label: string) {
  return src ? { role: "img", "aria-label": label } : { "aria-hidden": true };
}

const BANNER_STRIP =
  "tw-h-24 tw-rounded-lg tw-bg-iron-900 tw-bg-cover tw-bg-center";

function BannerImageSlot({
  src,
  canUpload,
  disabled,
}: {
  readonly src: string | null;
  readonly canUpload: boolean;
  readonly disabled: boolean;
}) {
  const backgroundImage = src ? `url(${src})` : undefined;
  if (!canUpload) {
    return (
      <div
        aria-hidden="true"
        className={BANNER_STRIP}
        style={{ backgroundImage }}
      />
    );
  }

  return (
    <label
      htmlFor={fileInputId("banner1")}
      aria-hidden="true"
      className={clsx(
        "tw-h-24 tw-rounded-lg",
        src
          ? "tw-block tw-bg-cover tw-bg-center"
          : "tw-flex tw-items-center tw-justify-center tw-border tw-border-dashed tw-border-white/[0.16] tw-bg-white/[0.02] tw-text-iron-500 tw-transition-colors tw-duration-150 motion-reduce:tw-transition-none",
        disabled ? "tw-cursor-not-allowed tw-opacity-50" : "tw-cursor-pointer",
        !disabled &&
          !src &&
          "desktop-hover:hover:tw-border-white/[0.28] desktop-hover:hover:tw-bg-white/[0.04] desktop-hover:hover:tw-text-iron-300"
      )}
      style={{ backgroundImage }}
    >
      {!src && <PhotoIcon className="tw-size-6" aria-hidden="true" />}
    </label>
  );
}

const AVATAR_ERROR_ID = "chain-profile-avatar-error";
const BANNER_ERROR_ID = "chain-profile-banner-error";

function ImageProblem({
  id,
  locale,
}: {
  readonly id: string;
  readonly locale: PublicationContext["locale"];
}) {
  return (
    <p id={id} role="alert" className={`${HELP} tw-mt-3`}>
      {t(locale, "chainIdentity.profile.uploadError")}
    </p>
  );
}

type Media = Readonly<Record<"avatar" | "banner1" | "banner2", string>>;

interface Props {
  readonly context: PublicationContext;
  readonly draft: Media;
  readonly saved: Media;
  /** The edited fields whose values 6529.io would not show. */
  readonly problems: ReadonlySet<string>;
  readonly canUpload: boolean;
  readonly cooling: boolean;
  readonly locked: boolean;
  readonly edit: (changes: Record<string, string>) => void;
  readonly onBusy: (busy: boolean) => void;
}

export default function ProfileMediaEditor({
  context,
  draft,
  saved,
  problems,
  canUpload,
  cooling,
  locked,
  edit,
  onBusy,
}: Props) {
  const { locale } = context;
  const banner = parseContentCid(draft.banner1);
  const { picture, bannerImage } = useIdentityImages(
    parseContentCid(draft.avatar),
    banner
  );
  const picturePreview = useProfileImagePreview();
  const bannerPreview = useProfileImagePreview();
  const pictureSrc =
    picturePreview.src ?? (picture?.kind === "shown" ? picture.src : null);
  const bannerSrc =
    bannerPreview.src ??
    (bannerImage?.kind === "shown" ? bannerImage.src : null);
  const gradient =
    HEX_COLOR.test(draft.banner1) && HEX_COLOR.test(draft.banner2)
      ? `linear-gradient(45deg, ${draft.banner1}, ${draft.banner2})`
      : undefined;

  // The document may arrive after the first render. Follow it until the
  // owner chooses a tab, without editing the draft on a tab change.
  const [selected, setSelected] = useState<BannerTab | null>(null);
  const showTabs = canUpload || banner !== null;
  const initialTab = parseContentCid(saved.banner1) ? "image" : "gradient";
  const active = showTabs ? (selected ?? initialTab) : "gradient";
  const gradientLabel = t(locale, "chainIdentity.profile.bannerGradient");
  const imageLabel = t(locale, "chainIdentity.profile.bannerImage");
  const gradientId = "network-banner-gradient";
  const imageId = "network-banner-image";

  const imageField = (field: "avatar" | "banner1") => {
    const isPicture = field === "avatar";
    const updateImage = (cid: string) => {
      if (isPicture) edit({ avatar: cid });
      else edit({ banner1: cid, banner2: "" });
    };
    const hasImage = isPicture
      ? !!draft.avatar
      : banner !== null || problems.has("banner1");
    const removeButton = hasImage && (
      <Button
        variant="ghost"
        size="sm"
        className="-tw-mx-3"
        onClick={() => updateImage("")}
      >
        {t(
          locale,
          isPicture
            ? "chainIdentity.profile.removePicture"
            : "chainIdentity.profile.removeBanner"
        )}
      </Button>
    );
    const errorId = isPicture
      ? problems.has("avatar")
        ? AVATAR_ERROR_ID
        : undefined
      : problems.has("banner1") || problems.has("banner2")
        ? BANNER_ERROR_ID
        : undefined;
    return canUpload ? (
      <ProfileImagePicker
        field={field}
        image={isPicture ? picturePreview : bannerPreview}
        context={context}
        onBusy={onBusy}
        onStored={updateImage}
        cooling={cooling}
        errorId={errorId}
        removeButton={removeButton}
      />
    ) : (
      <div className="tw-min-w-0 [&_button]:tw-max-w-full [&_button]:tw-whitespace-normal">
        <span className={LABEL}>
          {t(
            locale,
            isPicture
              ? "chainIdentity.profile.picture"
              : "chainIdentity.profile.banner"
          )}
        </span>
        {removeButton}
      </div>
    );
  };

  return (
    <div className={ROW}>
      <p className={HELP} id="network-media-policy">
        {t(
          locale,
          canUpload
            ? "chainIdentity.profile.media"
            : "chainIdentity.profile.noMedia"
        )}
      </p>
      <div className="tw-min-w-0">
        <div className="tw-flex tw-items-start tw-gap-4">
          <span
            {...previewAccessibility(
              picturePreview.src,
              t(locale, "chainIdentity.profile.picture")
            )}
            className="tw-size-16 tw-shrink-0 tw-rounded-lg tw-bg-iron-800 tw-bg-cover tw-bg-center"
            style={{
              backgroundImage: pictureSrc ? `url(${pictureSrc})` : undefined,
            }}
          />
          {imageField("avatar")}
        </div>
        {problems.has("avatar") && (
          <ImageProblem id={AVATAR_ERROR_ID} locale={locale} />
        )}
        <div className="tw-mt-7 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-pt-7">
          {active === "image" ? (
            <div
              {...previewAccessibility(
                bannerPreview.src,
                t(locale, "chainIdentity.profile.banner")
              )}
            >
              <BannerImageSlot
                src={bannerSrc}
                canUpload={canUpload}
                disabled={locked || cooling}
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className={BANNER_STRIP}
              style={{ backgroundImage: gradient }}
            />
          )}
          {showTabs && (
            <div className="tw-mt-4">
              <CommonTabs<BannerTab>
                items={[
                  {
                    key: "gradient",
                    label: gradientLabel,
                    value: "gradient",
                    panelId: gradientId,
                  },
                  {
                    key: "image",
                    label: imageLabel,
                    value: "image",
                    panelId: imageId,
                  },
                ]}
                activeItem={active}
                setSelected={setSelected}
                filterLabel={t(locale, "chainIdentity.profile.bannerTabs")}
                variant="sub-view"
                fill={false}
                disabled={locked}
              />
            </div>
          )}
          {/* Let wrapped color labels reserve the same space on both tabs. */}
          <div className="tw-mt-4 tw-grid">
            <div
              id={gradientId}
              role={showTabs ? "tabpanel" : undefined}
              aria-label={showTabs ? gradientLabel : undefined}
              inert={active !== "gradient"}
              aria-hidden={active !== "gradient"}
              className={`tw-col-start-1 tw-row-start-1 tw-min-w-0 ${active === "gradient" ? "" : "tw-invisible"}`}
            >
              <div className="tw-grid tw-grid-cols-2 tw-gap-5 @lg/own:tw-flex @lg/own:tw-gap-12">
                <BannerColor
                  field="banner1"
                  value={draft.banner1}
                  saved={saved.banner1}
                  errorId={
                    problems.has("banner1") ? BANNER_ERROR_ID : undefined
                  }
                  locale={locale}
                  onChange={(value) => edit({ banner1: value })}
                />
                <BannerColor
                  field="banner2"
                  value={draft.banner2}
                  saved={saved.banner2}
                  errorId={
                    problems.has("banner2") ? BANNER_ERROR_ID : undefined
                  }
                  locale={locale}
                  onChange={(value) =>
                    edit(
                      banner && value
                        ? { banner1: "", banner2: value }
                        : { banner2: value }
                    )
                  }
                />
              </div>
            </div>
            <div
              id={imageId}
              role="tabpanel"
              aria-label={imageLabel}
              hidden={active !== "image"}
              className="tw-col-start-1 tw-row-start-1 tw-min-w-0"
            >
              {showTabs && imageField("banner1")}
            </div>
          </div>
          {(problems.has("banner1") || problems.has("banner2")) && (
            <ImageProblem id={BANNER_ERROR_ID} locale={locale} />
          )}
          {cooling && (
            <p role="status" className={`${HELP} tw-mt-3`}>
              {t(locale, "chainIdentity.profile.pause")}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
