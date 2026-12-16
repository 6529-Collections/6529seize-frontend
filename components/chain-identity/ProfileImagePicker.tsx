import { useState } from "react";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { prepareImage } from "@/lib/identity-content/prepareImage";
import {
  pinImage,
  type PublicationContext,
} from "@/lib/identity-content/publication";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import Button from "@/components/utils/button/Button";
import {
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  CHAIN_HINT_CLASS,
} from "./chainIdentityUi";

interface Props {
  readonly context: PublicationContext;
  readonly field: "avatar" | "banner1";
  readonly onStored: (cid: string) => void;
  readonly onBusy: (busy: boolean) => void;
}
export default function ProfileImagePicker({
  context,
  field,
  onStored,
  onBusy,
}: Props) {
  const { locale } = context;
  const [preview, setPreview] = useState<Blob | null>(null);
  const src = useObjectUrl(preview);
  const [message, setMessage] = useState("");
  const picture = field === "avatar";
  const label = t(
    locale,
    picture ? "chainIdentity.profile.picture" : "chainIdentity.profile.banner"
  );
  const select = async (file: File) => {
    setPreview(null);
    setMessage(t(locale, "chainIdentity.profile.processing"));
    onBusy(true);
    try {
      setPreview(await prepareImage(file));
      setMessage("");
    } catch {
      setMessage(t(locale, "chainIdentity.profile.imageError"));
    } finally {
      onBusy(false);
    }
  };
  const upload = async () => {
    if (!preview) return;
    onBusy(true);
    setMessage(t(locale, "chainIdentity.profile.uploading"));
    try {
      const cid = await pinImage(
        context,
        new Uint8Array(await preview.arrayBuffer())
      );
      onStored(cid);
      setPreview(null);
      setMessage(t(locale, "chainIdentity.profile.uploaded"));
    } catch (error) {
      setMessage(
        error instanceof ChainOperationError
          ? error.message
          : t(locale, "chainIdentity.profile.uploadError")
      );
    } finally {
      onBusy(false);
    }
  };
  return (
    <div className="tw-min-w-0 tw-space-y-2">
      <label className={CHAIN_LABEL_CLASS} htmlFor={"network-file-" + field}>
        {label}
      </label>
      <input
        id={"network-file-" + field}
        type="file"
        className={CHAIN_INPUT_CLASS}
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-describedby="network-media-policy"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void select(file);
        }}
      />
      {src && (
        <>
          <div
            className="tw-h-32 tw-rounded-md tw-bg-iron-900 tw-bg-contain tw-bg-center tw-bg-no-repeat"
            role="img"
            aria-label={label}
            style={{ backgroundImage: "url(" + src + ")" }}
          />
          <p className={CHAIN_HINT_CLASS}>
            {t(locale, "chainIdentity.profile.beforeUpload")}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void upload()}>
            {t(
              locale,
              picture
                ? "chainIdentity.profile.uploadPicture"
                : "chainIdentity.profile.uploadBanner"
            )}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>
            {t(locale, "chainIdentity.profile.discard")}
          </Button>
        </>
      )}
      <p role="status" className={CHAIN_HINT_CLASS}>
        {message}
      </p>
    </div>
  );
}
