import { useId, useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { signedDetails } from "@/lib/identity-content/networkStatements";
import {
  getStatementPresentation,
  websitePlatform,
} from "@/components/user/identity/statements/utils/statement-presentation";
import { networkFields } from "@/components/user/identity/statements/utils/statement-sources";
import SocialStatementIcon from "@/components/user/utils/icons/SocialStatementIcon";
import {
  NFT_ACCOUNTS_STATEMENT_TYPES,
  SOCIAL_MEDIA_ACCOUNT_STATEMENT_TYPES,
  STATEMENT_GROUP,
  STATEMENT_META,
  STATEMENT_TYPE,
} from "@/helpers/Types";
import "@/i18n/namespaces/profile-identity-statements";
import Button from "@/components/utils/button/Button";
import IdentityFormSelect from "./IdentityFormSelect";
import { HELP, INPUT, LABEL, ROW, SUBTITLE } from "./IdentityFormPanel";

function platformIcon(type: string) {
  return (
    <span
      aria-hidden="true"
      className="tw-flex tw-size-5 tw-shrink-0 tw-items-center tw-justify-center"
    >
      <SocialStatementIcon statementType={type} />
    </span>
  );
}

function platformOptions(locale: ReturnType<typeof useBrowserLocale>) {
  const social = t(
    locale,
    "user.profile.identity.statements.socialMediaAccounts"
  );
  const nft = t(locale, "user.profile.identity.statements.nftAccounts");
  const contact = t(locale, "user.profile.identity.statements.contact");
  const option = (
    group: STATEMENT_GROUP,
    type: STATEMENT_TYPE,
    category: string,
    label = STATEMENT_META[type].title
  ) => ({
    value: `${group}.${type}`,
    label,
    category,
    icon: platformIcon(type),
    placeholder: STATEMENT_META[type].inputPlaceholder.startsWith("https://")
      ? STATEMENT_META[type].inputPlaceholder
      : undefined,
  });
  return [
    ...SOCIAL_MEDIA_ACCOUNT_STATEMENT_TYPES.map((type) =>
      option(STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT, type, social)
    ),
    {
      value: "THREADS",
      label: "Threads",
      category: social,
      icon: platformIcon("THREADS"),
      placeholder: "https://www.threads.com/@username",
    },
    option(
      STATEMENT_GROUP.CONTACT,
      STATEMENT_TYPE.WEBSITE,
      contact,
      t(locale, "chainIdentity.profile.website")
    ),
    ...[
      STATEMENT_TYPE.DISCORD,
      STATEMENT_TYPE.TELEGRAM,
      STATEMENT_TYPE.WECHAT,
    ].map((type) => option(STATEMENT_GROUP.CONTACT, type, contact)),
    ...NFT_ACCOUNTS_STATEMENT_TYPES.map((type) =>
      option(
        STATEMENT_GROUP.NFT_ACCOUNTS,
        type,
        nft,
        type === STATEMENT_TYPE.LINK
          ? t(locale, "chainIdentity.profile.nft")
          : STATEMENT_META[type].title
      )
    ),
  ];
}

interface Props {
  readonly disabled: boolean;
  readonly fields: ReadonlyMap<string, string>;
  readonly edit: (changes: Record<string, string>) => void;
}
export default function NetworkStatementEditor({
  fields,
  edit,
  disabled,
}: Props) {
  const titleId = useId();
  const locale = useBrowserLocale();
  const [group, setGroup] = useState("SOCIAL_MEDIA_ACCOUNT.X");
  const [value, setValue] = useState("");
  const [comment, setComment] = useState("");
  const rows = signedDetails(fields).statements ?? [];
  const options = platformOptions(locale);
  const selected = options.find((option) => option.value === group);
  const isThreads = group === "THREADS";
  const validThreadsUrl =
    !isThreads || websitePlatform(value.trim()) === "THREADS";
  const canAdd = !disabled && !!selected && !!value.trim() && validThreadsUrl;
  const insert = () => {
    if (!canAdd) return;
    // Threads has no dedicated network field. Use the existing Website key.
    const prefix = "statement." + (isThreads ? "CONTACT.WEBSITE" : group) + ".";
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
            {rows.map((row) => {
              const { platform, title } = getStatementPresentation(
                networkFields(row),
                row.label
              );
              return (
                <li
                  key={row.key}
                  className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.06] tw-py-3 first:tw-pt-0"
                >
                  {platformIcon(platform)}
                  <div className="tw-min-w-0 tw-flex-1 tw-text-sm tw-leading-5 [overflow-wrap:anywhere]">
                    <strong className="tw-block tw-text-meta tw-font-medium tw-text-iron-400">
                      {title}
                    </strong>
                    <p className="tw-m-0 tw-mt-0.5 tw-whitespace-pre-wrap tw-font-medium tw-text-iron-100">
                      <bdi>{row.value}</bdi>
                    </p>
                    {row.comment && row.comment !== title && (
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
              );
            })}
          </ul>
        )}
        <div className="tw-grid tw-content-start tw-items-end tw-gap-x-3 tw-gap-y-5 @lg/own:tw-grid-cols-[12rem_minmax(0,1fr)] @5xl/own:tw-grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <IdentityFormSelect
            id={`${titleId}-type`}
            label={t(locale, "chainIdentity.profile.type")}
            value={group}
            disabled={disabled}
            onChange={setGroup}
            options={options}
          />
          <label className="tw-min-w-0">
            <span className={LABEL}>
              {t(locale, "chainIdentity.profile.value")}
            </span>
            <input
              placeholder={selected?.placeholder}
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={!!value.trim() && !validThreadsUrl}
              aria-describedby={isThreads ? `${titleId}-threads` : undefined}
              className={INPUT}
              autoComplete="off"
              maxLength={512}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          {isThreads && (
            <p
              id={`${titleId}-threads`}
              className={`${HELP} tw-m-0 @lg/own:tw-col-span-full`}
            >
              {t(locale, "chainIdentity.profile.threadsHelp")}
            </p>
          )}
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
              disabled={!canAdd}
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
