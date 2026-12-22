import { useId, useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { signedDetails } from "@/lib/identity-content/networkStatements";
import Button from "@/components/utils/button/Button";
import { HELP, INPUT, LABEL, ROW, SELECT, SUBTITLE } from "./IdentityFormPanel";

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
  const titleId = useId();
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
    <div role="group" aria-labelledby={titleId} className={ROW}>
      <div>
        <h3 id={titleId} className={SUBTITLE}>
          {t(locale, "chainIdentity.profile.statements")}
        </h3>
        <p className={`${HELP} tw-mt-1.5`}>
          {t(locale, "chainIdentity.profile.statementHelp")}
        </p>
      </div>
      <div className="tw-min-w-0">
        {rows.length > 0 && (
          <ul className="tw-m-0 tw-mb-5 tw-list-none tw-p-0">
            {rows.map((row) => (
              <li
                key={row.key}
                className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.06] tw-py-3 first:tw-pt-0"
              >
                <div className="tw-min-w-0 tw-text-sm tw-leading-5 [overflow-wrap:anywhere]">
                  <strong className="tw-block tw-text-meta tw-font-medium tw-text-iron-400">
                    {row.label}
                  </strong>
                  <p className="tw-m-0 tw-mt-0.5 tw-whitespace-pre-wrap tw-font-medium tw-text-iron-100">
                    <bdi>{row.value}</bdi>
                  </p>
                  {row.comment && (
                    <p className="tw-m-0 tw-mt-0.5 tw-whitespace-pre-wrap tw-text-meta tw-text-iron-400">
                      <bdi>{row.comment}</bdi>
                    </p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="-tw-mr-3"
                  aria-label={t(locale, "chainIdentity.profile.removeNamed", {
                    value: row.value,
                  })}
                  onClick={() => remove(row.key)}
                >
                  {t(locale, "chainIdentity.profile.remove")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="tw-grid tw-content-start tw-items-end tw-gap-x-3 tw-gap-y-5 @lg/own:tw-grid-cols-[10rem_minmax(0,1fr)] @5xl/own:tw-grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <label className="tw-min-w-0">
            <span className={LABEL}>
              {t(locale, "chainIdentity.profile.type")}
            </span>
            <select
              className={SELECT}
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
          <label className="tw-min-w-0">
            <span className={LABEL}>
              {t(locale, "chainIdentity.profile.value")}
            </span>
            <input
              className={INPUT}
              autoComplete="off"
              maxLength={512}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          <label className="tw-min-w-0 @lg/own:tw-col-span-2 @5xl/own:tw-col-span-1">
            <span className={LABEL}>
              {t(locale, "chainIdentity.profile.comment")}
            </span>
            <input
              className={INPUT}
              autoComplete="off"
              maxLength={512}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </label>
          <div className="tw-flex tw-min-w-0 tw-items-center @lg/own:tw-col-span-2 @5xl/own:tw-col-span-1 @5xl/own:tw-h-11 [&>button]:tw-whitespace-normal">
            <Button
              className="tw-max-w-full"
              variant="secondary"
              size="sm"
              disabled={!value.trim()}
              onClick={insert}
            >
              {t(locale, "chainIdentity.profile.add")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
