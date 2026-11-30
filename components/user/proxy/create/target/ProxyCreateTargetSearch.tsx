"use client";

import IconButton from "@/components/utils/button/IconButton";
import {
  DROPDOWN_LISTBOX_FOCUS_CLASSES,
  getDropdownOptionStateClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";

import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  Label,
} from "@headlessui/react";
import Image from "next/image";
import { useContext, useRef, useState } from "react";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import { useDebounce } from "react-use";
import { useQuery } from "@tanstack/react-query";
import { commonApiFetch } from "@/services/api/common-api";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import { AuthContext } from "@/components/auth/Auth";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { SIDEBAR_MOBILE_BREAKPOINT } from "@/constants/sidebar";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";

const MIN_SEARCH_LENGTH = 3;
function classNames(...classes: unknown[]) {
  return classes.filter(Boolean).join(" ");
}

export default function ProxyCreateTargetSearch({
  profileProxy,
  loading,
  onTargetSelect,
}: {
  readonly profileProxy: ApiProfileProxy | null;
  readonly loading: boolean;
  readonly onTargetSelect: (target: CommunityMemberMinimal | null) => void;
}) {
  const { connectedProfile } = useContext(AuthContext);
  const locale = useBrowserLocale();
  const labelRef = useRef<HTMLLabelElement>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState<string | null>(query);
  useDebounce(
    () => {
      setDebouncedQuery(query);
    },
    200,
    [query]
  );

  const { data: profiles } = useQuery<CommunityMemberMinimal[]>({
    queryKey: [
      QueryKey.PROFILE_SEARCH,
      {
        param: debouncedQuery,
        only_profile_owners: "true",
      },
    ],
    queryFn: async () =>
      await commonApiFetch<CommunityMemberMinimal[]>({
        endpoint: "community-members",
        params: {
          param: debouncedQuery ?? "",
          only_profile_owners: "true",
        },
      }),
    enabled: !!debouncedQuery && debouncedQuery.length >= MIN_SEARCH_LENGTH,
  });

  const filteredProfiles = connectedProfile
    ? (profiles ?? []).filter(
        (profile) => profile.handle !== connectedProfile.handle
      )
    : [];

  return (
    <Combobox as="div" value={null} onChange={onTargetSelect}>
      <Label
        ref={labelRef}
        className="tw-mb-2 tw-block tw-scroll-mt-[81px] tw-text-[11px] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-wider tw-text-iron-500"
      >
        {t(locale, "user.proxy.assignedTo")}
      </Label>
      {profileProxy ? (
        <div>
          <div className="tw-inline-flex tw-max-w-full tw-items-center tw-gap-2.5 tw-rounded-lg tw-bg-iron-900 tw-p-1">
            {profileProxy.granted_to.pfp ? (
              <Image
                src={getScaledImageUri(
                  profileProxy.granted_to.pfp,
                  ImageScale.W_AUTO_H_50
                )}
                alt=""
                width={28}
                height={28}
                unoptimized
                loading="eager"
                className="tw-size-7 tw-flex-none tw-rounded-md tw-bg-iron-800 tw-object-cover tw-ring-1 tw-ring-white/[0.08]"
              />
            ) : (
              <div className="tw-size-7 tw-flex-none tw-rounded-md tw-bg-iron-800 tw-object-cover tw-ring-1 tw-ring-white/[0.08]" />
            )}
            <span className="tw-truncate tw-text-[15px] tw-font-semibold tw-leading-5 tw-text-iron-100">
              {profileProxy.granted_to.handle}
            </span>
            <IconButton
              type="button"
              aria-label={t(locale, "user.proxy.removeProfile")}
              onClick={() => onTargetSelect(null)}
              size={28}
              variant="ghost"
              shape="rounded"
            >
              <svg
                className="tw-size-4"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M18 6L6 18M6 6L18 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </IconButton>
          </div>
        </div>
      ) : (
        <div className="tw-relative tw-w-full lg:tw-max-w-xs">
          <div className="tw-relative">
            <ComboboxInput
              className="tw-form-input tw-block tw-h-11 tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-950 tw-py-0 tw-pl-11 tw-pr-4 tw-text-base tw-font-normal tw-text-iron-50 tw-caret-primary-400 tw-shadow-none tw-ring-1 tw-ring-inset tw-ring-white/[0.08] tw-transition-shadow tw-duration-200 placeholder:tw-text-iron-500 focus:tw-bg-iron-950 focus:tw-outline-none focus:tw-ring-primary-400 desktop-hover:hover:tw-ring-white/[0.14] lg:tw-text-[15px]"
              placeholder={t(locale, "user.proxy.searchProfile")}
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => {
                if (window.innerWidth < SIDEBAR_MOBILE_BREAKPOINT) {
                  labelRef.current?.scrollIntoView({
                    block: "start",
                    behavior: "smooth",
                  });
                }
              }}
              displayValue={(person: CommunityMemberMinimal | null) =>
                person?.handle ?? ""
              }
            />
            <svg
              className="tw-pointer-events-none tw-absolute tw-left-4 tw-top-1/2 tw-size-5 -tw-translate-y-1/2 tw-text-iron-400"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
                clipRule="evenodd"
              ></path>
            </svg>
          </div>
          {!!filteredProfiles.length && (
            <ComboboxOptions
              className={`tw-mt-1 tw-w-full tw-list-none tw-p-0 focus:tw-outline-none lg:tw-absolute lg:tw-z-10 lg:tw-mt-1.5 lg:tw-max-h-72 lg:tw-overflow-auto lg:tw-rounded-lg lg:tw-bg-iron-900 lg:tw-p-1.5 lg:tw-shadow-lg lg:tw-ring-1 lg:tw-ring-white/10 ${DROPDOWN_LISTBOX_FOCUS_CLASSES}`}
            >
              {filteredProfiles.map((profile) => (
                <ComboboxOption
                  key={profile.handle}
                  value={profile}
                  disabled={loading}
                  className={({ active }) =>
                    classNames(
                      "tw-group tw-relative -tw-mx-2 tw-flex tw-h-14 tw-cursor-pointer tw-select-none tw-items-center tw-rounded-lg tw-px-2 tw-transition-colors tw-duration-150 max-lg:data-[focus]:tw-bg-transparent max-lg:active:tw-bg-white/5 lg:tw-mx-0 lg:tw-h-11",
                      getDropdownOptionStateClasses(active)
                    )
                  }
                >
                  {({ selected }) => (
                    <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-3 tw-self-stretch">
                      {profile.pfp ? (
                        <Image
                          src={getScaledImageUri(
                            profile.pfp,
                            ImageScale.W_AUTO_H_50
                          )}
                          alt=""
                          width={36}
                          height={36}
                          unoptimized
                          loading="eager"
                          className="tw-size-9 tw-flex-none tw-rounded-lg tw-bg-iron-800 tw-object-cover tw-ring-1 tw-ring-white/[0.08] lg:tw-size-7 lg:tw-rounded-md"
                        />
                      ) : (
                        <div className="tw-size-9 tw-flex-none tw-rounded-lg tw-bg-iron-800 tw-object-cover tw-ring-1 tw-ring-white/[0.08] lg:tw-size-7 lg:tw-rounded-md" />
                      )}
                      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-self-stretch tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-text-base tw-font-medium tw-text-iron-100 group-first:tw-border-t-0 lg:tw-border-t-0 lg:tw-text-[15px]">
                        <span
                          className={classNames(
                            "tw-truncate",
                            selected && "tw-font-semibold"
                          )}
                        >
                          {profile.handle}
                        </span>
                      </div>
                    </div>
                  )}
                </ComboboxOption>
              ))}
            </ComboboxOptions>
          )}
        </div>
      )}
    </Combobox>
  );
}
