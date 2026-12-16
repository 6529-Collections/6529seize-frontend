import { useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { signedDetails } from "@/lib/identity-content/networkStatements";
import Button from "@/components/utils/button/Button";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
} from "./chainIdentityUi";

const groups = {
  "SOCIAL_MEDIA_ACCOUNT.X": "chainIdentity.profile.x",
  "SOCIAL_MEDIA_ACCOUNT.GITHUB": "chainIdentity.profile.github",
  "CONTACT.WEBSITE": "chainIdentity.profile.website",
  "NFT_ACCOUNTS.LINK": "chainIdentity.profile.nft",
} as const;
interface Props {
  readonly fields: ReadonlyMap<string, string>;
  readonly edit: (changes: Record<string, string>) => void;
}
export default function NetworkStatementEditor({ fields, edit }: Props) {
  const locale = useBrowserLocale();
  const [group, setGroup] = useState("SOCIAL_MEDIA_ACCOUNT.X");
  const [value, setValue] = useState("");
  const [comment, setComment] = useState("");
  const rows = signedDetails(fields).statements ?? [];
  const insert = () => {
    if (!value.trim() || !Object.hasOwn(groups, group)) return;
    const prefix = "statement." + group + ".";
    let index = 0;
    while (
      fields.has(prefix + index) ||
      fields.has(prefix + index + ".comment")
    )
      index++;
    const key = prefix + index;
    edit({ [key]: value.trim(), [key + ".comment"]: comment.trim() });
    setComment("");
    setValue("");
  };
  const remove = (key: string) => edit({ [key]: "", [key + ".comment"]: "" });
  return (
    <fieldset className="tw-min-w-0 tw-space-y-3 tw-border-0 tw-p-0 sm:tw-col-span-2">
      <legend className={CHAIN_LABEL_CLASS}>
        {t(locale, "chainIdentity.profile.statements")}
      </legend>
      <p className={CHAIN_HINT_CLASS}>
        {t(locale, "chainIdentity.profile.statementHelp")}
      </p>
      {rows.map((row) => (
        <div
          className="tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm [overflow-wrap:anywhere]"
          key={row.key}
        >
          <strong>{row.label}</strong>
          <p className="tw-mb-1 tw-whitespace-pre-wrap">
            <bdi>{row.value}</bdi>
          </p>
          {row.comment && (
            <p className="tw-mb-1 tw-whitespace-pre-wrap tw-text-iron-300">
              <bdi>{row.comment}</bdi>
            </p>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label={t(locale, "chainIdentity.profile.removeNamed", {
              value: row.value,
            })}
            onClick={() => remove(row.key)}
          >
            {t(locale, "chainIdentity.profile.remove")}
          </Button>
        </div>
      ))}
      <div className="tw-grid tw-gap-3 sm:tw-grid-cols-2">
        <label className={CHAIN_LABEL_CLASS}>
          {t(locale, "chainIdentity.profile.type")}
          <select
            className={CHAIN_INPUT_CLASS}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            {Object.entries(groups).map(([id, label]) => (
              <option key={id} value={id}>
                {t(locale, label)}
              </option>
            ))}
          </select>
        </label>
        <label className={CHAIN_LABEL_CLASS}>
          {t(locale, "chainIdentity.profile.value")}
          <input
            className={CHAIN_INPUT_CLASS}
            autoComplete="off"
            maxLength={512}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
      </div>
      <label className={CHAIN_LABEL_CLASS}>
        {t(locale, "chainIdentity.profile.comment")}
        <input
          className={CHAIN_INPUT_CLASS}
          autoComplete="off"
          maxLength={512}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </label>
      <Button
        variant="secondary"
        size="sm"
        disabled={!value.trim()}
        onClick={insert}
      >
        {t(locale, "chainIdentity.profile.add")}
      </Button>
    </fieldset>
  );
}
