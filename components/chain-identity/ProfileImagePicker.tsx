import clsx from "clsx";
import { useRef, useState, type ReactNode } from "react";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { parseContentCid } from "@/lib/identity-content/contentCid";
import { prepareImage } from "@/lib/identity-content/prepareImage";
import {
  pinImage,
  type PublicationContext,
} from "@/lib/identity-content/publication";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import Button from "@/components/utils/button/Button";
import { HELP, LABEL } from "./IdentityFormPanel";

export function useProfileImagePreview() {
  const [preview, setPreview] = useState<Blob | null>(null);
  const src = useObjectUrl(preview);
  return { preview, setPreview, src };
}

export const fileInputId = (field: "avatar" | "banner1") =>
  "network-file-" + field;

interface Props {
  readonly image: ReturnType<typeof useProfileImagePreview>;
  readonly cooling?: boolean;
  readonly errorId?: string | undefined;
  readonly removeButton?: ReactNode;
  readonly context: PublicationContext;
  readonly field: "avatar" | "banner1";
  readonly onStored: (cid: string) => void;
  readonly onBusy: (busy: boolean) => void;
}
export default function ProfileImagePicker({
  context,
  image,
  field,
  cooling,
  errorId,
  removeButton,
  onStored,
  onBusy,
}: Props) {
  const { locale } = context;
  const { preview, setPreview, src } = image;
  const selection = useRef(0);
  const storing = useRef(false);
  const [message, setMessage] = useState("");
  const picture = field === "avatar";
  const label = t(
    locale,
    picture ? "chainIdentity.profile.picture" : "chainIdentity.profile.banner"
  );
  const select = async (file: File) => {
    if (storing.current) return;
    const generation = ++selection.current;
    setPreview(null);
    setMessage(t(locale, "chainIdentity.profile.processing"));
    onBusy(true);
    try {
      const next = await prepareImage(file);
      if (generation !== selection.current) return;
      setPreview(next);
      setMessage("");
    } catch {
      if (generation === selection.current)
        setMessage(t(locale, "chainIdentity.profile.imageError"));
    } finally {
      if (generation === selection.current) onBusy(false);
    }
  };
  const upload = async () => {
    if (!preview || storing.current) return;
    storing.current = true;
    onBusy(true);
    setMessage(t(locale, "chainIdentity.profile.uploading"));
    try {
      const cid = await pinImage(
        context,
        new Uint8Array(await preview.arrayBuffer())
      );
      onStored(cid);
      setPreview(null);
      setMessage(
        parseContentCid(cid) ? t(locale, "chainIdentity.profile.uploaded") : ""
      );
    } catch (error) {
      setMessage(
        error instanceof ChainOperationError
          ? error.message
          : t(locale, "chainIdentity.profile.uploadError")
      );
    } finally {
      storing.current = false;
      onBusy(false);
    }
  };
  return (
    <div className="tw-min-w-0 [&_button]:tw-max-w-full [&_button]:tw-whitespace-normal">
      <label className={LABEL} htmlFor={fileInputId(field)}>
        {label}
      </label>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-1">
        <input
          id={fileInputId(field)}
          type="file"
          className={clsx(
            "tw-block tw-h-9 tw-w-auto tw-max-w-full tw-cursor-pointer tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-[0px] tw-font-normal [font-family:inherit]",
            "file:tw-m-0 file:tw-h-9 file:tw-cursor-pointer file:tw-rounded-lg file:tw-border file:tw-border-solid file:tw-border-white/10 file:tw-bg-white/[0.07] file:tw-px-3 file:tw-text-xs file:tw-font-semibold file:tw-text-iron-100 file:[font-family:inherit]",
            "hover:file:tw-border-white/20 hover:file:tw-bg-white/10 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50",
            "[.mobile-wrapper-dialog_&[type=file]]:!tw-text-xs [.mobile-wrapper-dialog_&]:file:tw-me-3",
            // Resetting the input for repeat picks also resets its native caption.
            preview || message ? "tw-text-transparent" : "tw-text-iron-400"
          )}
          disabled={cooling}
          accept="image/png,image/jpeg,image/webp,image/gif"
          aria-invalid={errorId ? true : undefined}
          aria-describedby={
            errorId ? `${errorId} network-media-policy` : "network-media-policy"
          }
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void select(file);
          }}
        />
        {removeButton}
      </div>
      {src && (
        <>
          <p className={`${HELP} tw-mt-3 tw-max-w-2xl`}>
            {t(locale, "chainIdentity.profile.beforeUpload")}
          </p>
          <div className="tw-mt-3 tw-flex tw-flex-wrap tw-gap-2">
            <Button
              disabled={cooling}
              variant="secondary"
              size="sm"
              onClick={() => void upload()}
            >
              {t(
                locale,
                picture
                  ? "chainIdentity.profile.uploadPicture"
                  : "chainIdentity.profile.uploadBanner"
              )}
            </Button>
            <Button
              disabled={cooling}
              variant="ghost"
              size="sm"
              onClick={() => {
                setPreview(null);
                setMessage("");
              }}
            >
              {t(locale, "chainIdentity.profile.discard")}
            </Button>
          </div>
        </>
      )}
      <p role="status" className={message ? `${HELP} tw-mt-2` : HELP}>
        {message}
      </p>
    </div>
  );
}
