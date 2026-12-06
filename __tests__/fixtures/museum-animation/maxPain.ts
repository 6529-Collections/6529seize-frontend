import type { OnchainWorkAnimation } from "@/lib/museum/onchain/media";
import type { CatalogueAnimation } from "@/lib/museum/catalogue/types";

/*
 * XCOPY's MAX PAIN #4188/7394, as lot 6529NM.2026.004's presentation
 * manifest gives its animation: the token's GIF, its first-frame posters
 * and the display rules, with the size limit before and after the flash
 * review. The provisional state is the manifest as published, capped at
 * 512 CSS px. After the independent flash review the Museum set the cap at
 * 448 px, as registry release 9's manifest gives it, which the confirmed
 * state carries.
 */

export const MAX_PAIN_CID = "QmTcTzTPgCyvF933oeFvB4GkPgaXtF6dKuQgvg32qqLYGF";
export const MAX_PAIN_SHA256 =
  "3ba2c6c6a7b7da940b5780da8fe301e61366a0b5c738be16e537ee122630be2e";
export const MAX_PAIN_BYTES = 4541937;
export const MAX_PAIN_WARNING =
  "Flashing imagery. When played, this animation flickers continuously: black-and-white streaks and bright mint-green outlines flash up to ten times a second, and a large pink area changes color twenty times a second. Zooming in or screen magnification makes the flashing area larger. It may affect people with photosensitive epilepsy or other sensitivity to flashing light.";
export const MAX_PAIN_ANIMATION_ALT =
  "Flashing animated loop of a teal head on black: its pink band flickers to magenta, mint flames boil above two black eyes, checkered streaks flash.";

export type SizeStatus =
  | "provisional_pending_flash_review"
  | "confirmed_by_flash_review";

/** The size limit in CSS pixels: 512 before the flash review, 448 after. */
export function maxPainCap(status: SizeStatus): number {
  return status === "confirmed_by_flash_review" ? 448 : 512;
}

/** The manifest's `display_constraints`, with the size limit's status. */
export function maxPainConstraints(
  status: SizeStatus
): Record<string, unknown> {
  return {
    autoplay: false,
    initial_state: "poster",
    activation: "explicit_visitor_request_after_warning",
    reduced_motion: "poster_only_no_play_control_when_prefers_reduced_motion",
    warning_required: true,
    warning_text: MAX_PAIN_WARNING,
    play_control_accessible_name: "Play flashing animation",
    stop_control: "visible_keyboard_operable_stop_returns_to_poster",
    playback_source: "sha256_verified_bytes_only",
    css_size: `min(${maxPainCap(status)}px, 100%)`,
    max_css_width_px: maxPainCap(status),
    max_css_width_status: status,
    fullscreen_or_enlarged_animation: "not_permitted",
    basis: "Museum technical measurement of the composited frames.",
  };
}

/** The item's `source` block: the GIF the posters are the first frame of. */
export const maxPainSource: Record<string, unknown> = {
  role: "fixity_verified_token_source",
  mime_type: "image/gif",
  sha256: `sha256:${MAX_PAIN_SHA256}`,
  byte_size: MAX_PAIN_BYTES,
  pixel_width: 4000,
  pixel_height: 4000,
  frame_policy: "first_frame_poster",
  animation: {
    frame_count: 8,
    frame_duration_ms: 50,
    total_duration_ms: 400,
    loop: "infinite",
  },
};

/** The item's `animation_reference` block. */
export function maxPainAnimationReference(
  status: SizeStatus,
  constraints: Record<string, unknown> = maxPainConstraints(status)
): Record<string, unknown> {
  return {
    role: "token_linked_source_animation",
    media_reference_entity_id: "6529NM-MED-0060",
    binding: {
      kind: "ipfs_cidv0",
      cid: MAX_PAIN_CID,
      token_metadata_field: "image_hash",
      verification: "recomputed_cidv0_match",
    },
    uri: `ipfs://${MAX_PAIN_CID}`,
    mime_type: "image/gif",
    sha256: `sha256:${MAX_PAIN_SHA256}`,
    byte_size: MAX_PAIN_BYTES,
    pixel_width: 4000,
    pixel_height: 4000,
    display_constraints: constraints,
  };
}

/** The animation as the media layer reads it from the manifest. */
export function maxPainAnimation(status: SizeStatus): OnchainWorkAnimation {
  return {
    mediaEntityId: "6529NM-MED-0060",
    mediaType: "image/gif",
    cid: MAX_PAIN_CID,
    sha256: MAX_PAIN_SHA256,
    byteSize: MAX_PAIN_BYTES,
    width: 4000,
    height: 4000,
    frameCount: 8,
    rules: {
      warningText: MAX_PAIN_WARNING,
      playName: "Play flashing animation",
      maxCssWidthPx: maxPainCap(status),
      sizeConfirmed: status === "confirmed_by_flash_review",
    },
  };
}

/** The work page's model: held back, or confirmed and playable. */
export function maxPainCatalogueAnimation(
  status: SizeStatus
): CatalogueAnimation {
  return {
    frameCount: 8,
    playback:
      status === "confirmed_by_flash_review"
        ? {
            file: {
              width: 4000,
              height: 4000,
              cid: MAX_PAIN_CID,
              sha256: MAX_PAIN_SHA256,
              byteSize: MAX_PAIN_BYTES,
            },
            mediaType: "image/gif",
            altText: MAX_PAIN_ANIMATION_ALT,
            warningText: MAX_PAIN_WARNING,
            playName: "Play flashing animation",
            maxCssPx: maxPainCap(status),
          }
        : null,
  };
}
