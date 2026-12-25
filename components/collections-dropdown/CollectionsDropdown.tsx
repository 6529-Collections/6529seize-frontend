"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/art-browse";

import CommonDropdownItemsWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsWrapper";
import { publicEnv } from "@/config/env";
import {
  getDropdownTriggerClasses,
  DROPDOWN_CHEVRON_CLASSES,
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_SELECTED_OPTION_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { faCheck } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useId, useRef, useState } from "react";

type CollectionType =
  | "memes"
  | "gradient"
  | "nextgen"
  | "memelab"
  | "rememes"
  | "stream";
type CollectionsDropdownVariant = "default" | "title" | "brand";

interface CollectionItem {
  id: CollectionType;
  name: string;
  path: string;
}

const DEFAULT_COLLECTION: CollectionItem = {
  id: "memes",
  name: "The Memes",
  path: "/the-memes",
};

const COLLECTIONS: CollectionItem[] = [
  DEFAULT_COLLECTION,
  { id: "gradient", name: "6529 Gradient", path: "/6529-gradient" },
  { id: "nextgen", name: "NextGen", path: "/nextgen" },
  { id: "memelab", name: "Meme Lab", path: "/meme-lab" },
  { id: "rememes", name: "ReMemes", path: "/rememes" },
  // 6529 Stream is listed only where its pages run (where STREAM_ENABLED is on).
  ...(publicEnv.STREAM_ENABLED === true
    ? [{ id: "stream" as const, name: "6529 Stream", path: "/stream" }]
    : []),
];

interface Props {
  readonly activePage: CollectionType;
  readonly variant?: CollectionsDropdownVariant;
  readonly triggerContent?: ReactNode | undefined;
}

export default function CollectionsDropdown(props: Readonly<Props>) {
  const locale = useBrowserLocale();

  const variant = props.variant ?? "default";
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const buttonId = useId();
  const [isMobile, setIsMobile] = useState(false);
  const activeCollection =
    COLLECTIONS.find((c) => c.id === props.activePage) ?? DEFAULT_COLLECTION;

  const handleSelect = (collection: CollectionItem) => {
    setIsOpen(false);
    router.push(collection.path);
  };

  const triggerClassNames: Record<CollectionsDropdownVariant, string> = {
    default: `${getDropdownTriggerClasses({ variant: "regular", metrics: { y: 12, left: 12, right: 36, text: "xs" } })} tw-relative tw-block tw-w-full tw-truncate tw-whitespace-nowrap tw-text-left`,
    title:
      "tw-group tw-m-0 tw-inline-flex tw-min-w-0 tw-cursor-pointer tw-items-center tw-gap-2 tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-200 tw-transition tw-duration-200 hover:tw-text-white focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-primary-400 sm:tw-text-2xl md:tw-text-3xl",
    brand:
      "tw-group tw-m-0 tw-inline-flex tw-min-w-0 tw-cursor-pointer tw-items-center tw-gap-2 tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-transition tw-duration-200 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-primary-400",
  };
  const iconClassNames: Record<CollectionsDropdownVariant, string> = {
    default: DROPDOWN_CHEVRON_CLASSES,
    title:
      "tw-h-5 tw-w-5 tw-shrink-0 tw-text-iron-400 tw-transition-colors tw-duration-200 group-hover:tw-text-white md:tw-h-6 md:tw-w-6",
    brand:
      "tw-h-5 tw-w-5 tw-shrink-0 tw-text-iron-400 tw-transition-colors tw-duration-200 group-hover:tw-text-white",
  };
  const triggerContent = props.triggerContent ?? activeCollection.name;
  const isDefaultVariant = variant === "default";

  const chevron = (
    <svg
      className={`${iconClassNames[variant]} tw-transition-transform tw-duration-200 motion-reduce:tw-transition-none ${
        isOpen ? "tw-rotate-0" : "-tw-rotate-90"
      }`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M6 9L12 15L18 9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  const triggerButton = (
    <button
      ref={buttonRef}
      id={buttonId}
      type="button"
      aria-haspopup="true"
      aria-expanded={isOpen}
      aria-label={
        isDefaultVariant
          ? undefined
          : t(locale, "artBrowse.collectionSwitcherLabel", {
              name: activeCollection.name,
            })
      }
      onClick={() => setIsOpen(!isOpen)}
      className={triggerClassNames[variant]}
    >
      {isDefaultVariant ? (
        <>
          {triggerContent}
          <div className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-right-3 tw-flex tw-items-center">
            {chevron}
          </div>
        </>
      ) : (
        <>
          {variant === "title" ? (
            <span className="tw-min-w-0 tw-truncate">{triggerContent}</span>
          ) : (
            triggerContent
          )}
          {chevron}
        </>
      )}
    </button>
  );

  const renderTrigger = () => {
    if (variant === "title") {
      return <span className="tw-min-w-0">{triggerButton}</span>;
    }

    if (isDefaultVariant) {
      return <div className="tw-relative tw-w-full">{triggerButton}</div>;
    }

    return triggerButton;
  };

  return (
    <div
      className={`tailwind-scope ${
        isDefaultVariant ? "tw-h-full tw-w-full" : "tw-min-w-0"
      }`}
    >
      {renderTrigger()}
      <CommonDropdownItemsWrapper
        isOpen={isOpen}
        filterLabel={t(locale, "artBrowse.collection")}
        buttonRef={buttonRef}
        menuLabelledBy={buttonId}
        setOpen={setIsOpen}
        onIsMobile={setIsMobile}
      >
        {COLLECTIONS.map((collection) => (
          <li
            key={`collection-${collection.id}`}
            className="tw-h-full"
            role="none"
          >
            <button
              type="button"
              role="menuitem"
              aria-current={
                collection.id === props.activePage ? "true" : undefined
              }
              onClick={() => handleSelect(collection)}
              className={`${
                isMobile
                  ? "tw-min-h-12 tw-px-3 tw-py-3 max-lg:tw-rounded-lg max-lg:tw-text-[15px]"
                  : "tw-px-3 tw-py-2"
              } tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-2 tw-rounded-md tw-border-0 tw-text-left tw-text-sm tw-font-medium tw-transition tw-duration-200 tw-ease-out hover:tw-bg-iron-800 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400 ${
                collection.id === props.activePage
                  ? DROPDOWN_SELECTED_OPTION_CLASSES
                  : "tw-bg-transparent tw-text-iron-200"
              }`}
            >
              <span className="tw-truncate">{collection.name}</span>
              {collection.id === props.activePage && (
                <FontAwesomeIcon
                  icon={faCheck}
                  className={`tw-h-3.5 tw-w-3.5 tw-flex-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES}`}
                  aria-hidden="true"
                />
              )}
            </button>
          </li>
        ))}
      </CommonDropdownItemsWrapper>
    </div>
  );
}
