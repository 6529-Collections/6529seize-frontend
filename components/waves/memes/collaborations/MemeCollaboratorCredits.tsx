"use client";

import type { ApiMemeCollaboratorProfile } from "@/generated/models/ApiMemeCollaboratorProfile";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/meme-collaborations";
import { t } from "@/i18n/messages";
import { MemeCollaboratorIdentity } from "./MemeCollaboratorIdentity";

export function MemeCollaboratorCredits({
  collaborators,
  size = "compact",
  layout = size === "default" ? "stacked" : "inline",
}: {
  readonly collaborators?: ApiMemeCollaboratorProfile[] | undefined;
  readonly size?: "default" | "compact";
  readonly layout?: "inline" | "stacked";
}) {
  const locale = useBrowserLocale();
  if (!collaborators || collaborators.length === 0) return null;
  const inline = layout === "inline";
  return (
    <div
      className={
        inline
          ? "tailwind-scope tw-flex tw-min-w-0 tw-flex-wrap tw-items-start tw-gap-x-2.5 tw-gap-y-1.5"
          : "tailwind-scope tw-min-w-0 tw-space-y-2"
      }
    >
      <div
        className={
          inline
            ? "tw-flex-none tw-pt-px tw-text-xs tw-font-normal tw-leading-5 tw-text-iron-400"
            : "tw-text-xs tw-font-medium tw-text-iron-400"
        }
      >
        {t(locale, "memes.collaborations.title")}:
      </div>
      <ul
        aria-label={t(locale, "memes.collaborations.title")}
        className={
          inline
            ? "tw-m-0 tw-flex tw-min-w-0 tw-grow tw-basis-56 tw-list-none tw-flex-wrap tw-gap-x-5 tw-gap-y-2 tw-p-0 max-sm:tw-basis-full"
            : "tw-m-0 tw-flex tw-list-none tw-gap-x-5 tw-gap-y-3 tw-p-0 tw-flex-col tw-items-start"
        }
      >
        {collaborators.map((profile) => (
          <li key={profile.id} className="tw-min-w-0 tw-max-w-full">
            <MemeCollaboratorIdentity
              collaborator={profile}
              size={size}
              dense={inline}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
