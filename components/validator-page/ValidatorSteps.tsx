"use client";

import Image from "next/image";
import { type KeyboardEvent, type ReactNode, useId, useState } from "react";

import { ABOUT_CARD_CLASS_NAME } from "@/components/about/AboutLayout";
import {
  CONNECTED_TAB_INTERACTION_CLASSES,
  CONNECTED_TAB_SURFACE_CLASSES,
  getConnectedTabStateClasses,
} from "@/components/utils/select/tabs/connectedTabStyles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, type MessageKey, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/validator-guide";
import type { MessageLocale } from "@/i18n/locales";
import type { VisitorPlatform } from "@/lib/validator-page/detectSystem";
import ValidatorCopyButton from "./ValidatorCopyButton";
import { useVisitorPlatform } from "./useVisitorPlatform";
import ValidatorFold from "./ValidatorFold";
import { BODY, CODE, LINK } from "./validatorStyles";

type SystemKey = "mac" | "windows" | "linux";

/** This release's two .deb file names, or null while no release is out. */
type ValidatorDebs = {
  readonly x64: string;
  readonly arm64: string;
} | null;

type Picture = {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly alt: MessageKey;
  /** A drawing says so under it; a screenshot says where it is from. */
  readonly drawing: boolean;
};

type Step = {
  readonly title: string;
  readonly text: ReactNode;
  readonly picture: Picture | "linux-commands";
};

const OPEN_ON_MAC: Picture = {
  src: "/validator/mac-open.svg",
  width: 400,
  height: 240,
  alt: "validator.guide.macOpenAlt",
  drawing: true,
};
const OPEN_ON_WINDOWS: Picture = {
  src: "/validator/windows-smartscreen.svg",
  width: 400,
  height: 240,
  alt: "validator.guide.windowsOpenAlt",
  drawing: true,
};
const STOP_ON_MAC: Picture = {
  src: "/validator/mac-stop.svg",
  width: 400,
  height: 240,
  alt: "validator.guide.macStopAlt",
  drawing: true,
};
const WINDOWS_PERMISSION: Picture = {
  src: "/validator/windows-uac.svg",
  width: 400,
  height: 240,
  alt: "validator.guide.windowsPermissionAlt",
  drawing: true,
};
const AUTHORIZE: Picture = {
  src: "/validator/app-authorize.webp",
  width: 760,
  height: 358,
  alt: "validator.guide.authorizeAlt",
  drawing: false,
};
const TODAY: Picture = {
  src: "/validator/app-today.webp",
  width: 760,
  height: 372,
  alt: "validator.guide.todayAlt",
  drawing: false,
};

function getSystemSteps(
  system: SystemKey,
  locale: MessageLocale
): readonly Step[] {
  const sign = t(locale, "validator.guide.sign");
  const leave: Step = {
    title: t(locale, "validator.guide.leave"),
    text: t(locale, "validator.guide.running"),
    picture: TODAY,
  };
  if (system === "linux") {
    return [
      {
        title: t(locale, "validator.guide.install"),
        text: t(locale, "validator.guide.terminal"),
        picture: "linux-commands",
      },
      {
        title: t(locale, "validator.guide.followPage"),
        text: (
          <>
            {tRich(locale, "validator.guide.linuxOpen", {
              command: (
                <code key="command" className={CODE}>
                  validator open
                </code>
              ),
            })}{" "}
            {sign}
          </>
        ),
        picture: AUTHORIZE,
      },
      leave,
    ];
  }
  const mac = system === "mac";
  return [
    {
      title: t(locale, "validator.guide.open"),
      text: mac
        ? t(locale, "validator.guide.macOpen")
        : t(locale, "validator.guide.windowsOpen"),
      picture: mac ? OPEN_ON_MAC : OPEN_ON_WINDOWS,
    },
    {
      title: t(locale, "validator.guide.followApp"),
      text: sign,
      picture: AUTHORIZE,
    },
    leave,
  ];
}

const SYSTEMS: readonly { readonly key: SystemKey; readonly label: string }[] =
  [
    { key: "mac", label: "Mac" },
    { key: "windows", label: "Windows" },
    { key: "linux", label: "Linux" },
  ];

function defaultSystem(platform: VisitorPlatform): SystemKey {
  if (platform.system === "windows" || platform.system === "linux") {
    return platform.system;
  }
  return "mac";
}

function StepPicture({ picture }: { readonly picture: Picture }) {
  const locale = useBrowserLocale();
  return (
    <figure className="tw-m-0 tw-w-full max-lg:tw-max-w-md">
      <Image
        unoptimized
        src={picture.src}
        alt={t(locale, picture.alt)}
        width={picture.width}
        height={picture.height}
        className="tw-block tw-h-auto tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08]"
      />
      <figcaption className="tw-mt-2 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-500">
        {picture.drawing
          ? t(locale, "validator.guide.drawing")
          : t(locale, "validator.guide.screenshot")}
      </figcaption>
    </figure>
  );
}

function LinuxCommands({
  platform,
  debs,
}: {
  readonly platform: VisitorPlatform;
  readonly debs: ValidatorDebs;
}) {
  const locale = useBrowserLocale();
  if (!debs) {
    return (
      <p
        className={`tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-bg-black tw-p-4 ${BODY}`}
      >
        {t(locale, "validator.guide.pending")}
      </p>
    );
  }
  const commands = [
    { cpu: "x86-64", command: `sudo apt install ./${debs.x64}` },
    { cpu: "ARM64", command: `sudo apt install ./${debs.arm64}` },
  ].filter(
    (entry) =>
      platform.cpu === null ||
      (platform.cpu === "arm64") === (entry.cpu === "ARM64")
  );
  return (
    <div className="tw-flex tw-w-full tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-bg-black tw-p-4 max-lg:tw-max-w-md">
      <p className="tw-m-0 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-500">
        {t(locale, "validator.guide.systems")}
      </p>
      {commands.map((entry) => (
        <div key={entry.cpu}>
          {commands.length > 1 && (
            <p className="tw-mb-1 tw-mt-0 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-500">
              {entry.cpu}
            </p>
          )}
          <div className="tw-flex tw-items-start tw-gap-3">
            <code className="tw-min-w-0 tw-flex-1 tw-break-all tw-font-mono tw-text-[13px] tw-leading-6 tw-text-iron-100">
              {entry.command}
            </code>
            <ValidatorCopyButton
              value={entry.command}
              label={t(locale, "validator.guide.command", { cpu: entry.cpu })}
            />
          </div>
        </div>
      ))}
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
        {t(locale, "validator.guide.fedora")}
      </p>
    </div>
  );
}

function MoreForSystem({ system }: { readonly system: SystemKey }) {
  const locale = useBrowserLocale();
  if (system === "mac") {
    return (
      <ValidatorFold small title={t(locale, "validator.guide.macMore")}>
        <ul
          className={`tw-mb-4 tw-mt-0 tw-list-disc tw-space-y-2 tw-pl-6 ${BODY}`}
        >
          <li>{t(locale, "validator.guide.background")}</li>
          <li>{t(locale, "validator.guide.starting")}</li>
          <li>{t(locale, "validator.guide.macWarning")}</li>
        </ul>
        <div className="tw-max-w-sm">
          <StepPicture picture={STOP_ON_MAC} />
        </div>
      </ValidatorFold>
    );
  }
  if (system === "windows") {
    return (
      <ValidatorFold small title={t(locale, "validator.guide.windowsMore")}>
        <ol
          className={`tw-mb-4 tw-mt-0 tw-list-decimal tw-space-y-2 tw-pl-6 ${BODY}`}
        >
          <li>{t(locale, "validator.guide.installer")}</li>
          <li>{t(locale, "validator.guide.permission")}</li>
          <li>{t(locale, "validator.guide.launch")}</li>
          <li>{t(locale, "validator.guide.starting")}</li>
        </ol>
        <p className={`tw-mb-4 tw-mt-0 ${BODY}`}>
          {t(locale, "validator.guide.upgrade")}
        </p>
        <div className="tw-max-w-sm">
          <StepPicture picture={WINDOWS_PERMISSION} />
        </div>
      </ValidatorFold>
    );
  }
  return (
    <ValidatorFold small title={t(locale, "validator.guide.linuxMore")}>
      <p className={`tw-m-0 ${BODY}`}>
        {tRich(locale, "validator.guide.linuxRequirements", {
          link: (
            <a key="link" href="#linux-and-the-terminal" className={LINK}>
              {t(locale, "validator.guide.linuxTitle")}
            </a>
          ),
        })}
      </p>
    </ValidatorFold>
  );
}

/**
 * The three steps, for this computer's system first and the others one tab
 * away. The app explains everything else on its own screens.
 */
export default function ValidatorSteps({
  initial,
  debs,
}: {
  readonly initial: VisitorPlatform;
  /** The .deb file names, for the Linux install command. */
  readonly debs: ValidatorDebs;
}) {
  const platform = useVisitorPlatform(initial);
  const [chosen, setChosen] = useState<SystemKey | null>(null);
  const system = chosen ?? defaultSystem(platform);
  const locale = useBrowserLocale();
  const steps = getSystemSteps(system, locale);
  const baseId = useId();
  const tabId = (key: SystemKey) => `${baseId}-tab-${key}`;
  const panelId = `${baseId}-panel`;

  // Arrow keys, Home and End move between the tabs, as in the ARIA
  // Authoring Practices.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = SYSTEMS.findIndex((entry) => entry.key === system);
    const targets: Record<string, number> = {
      ArrowRight: (index + 1) % SYSTEMS.length,
      ArrowLeft: (index + SYSTEMS.length - 1) % SYSTEMS.length,
      Home: 0,
      End: SYSTEMS.length - 1,
    };
    const nextIndex = targets[event.key];
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    const next = SYSTEMS[nextIndex]!.key;
    setChosen(next);
    document.getElementById(tabId(next))?.focus();
  };

  return (
    <div lang={getMessageLocale(locale, "validator.guide.tabs")}>
      <div
        role="tablist"
        aria-label={t(locale, "validator.guide.tabs")}
        onKeyDown={onKeyDown}
        className={`${CONNECTED_TAB_SURFACE_CLASSES} tw-mb-4 tw-inline-flex tw-border tw-border-solid tw-p-1`}
      >
        {SYSTEMS.map((entry) => {
          const selected = entry.key === system;
          return (
            <button
              key={entry.key}
              id={tabId(entry.key)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => setChosen(entry.key)}
              className={`tw-min-h-9 tw-rounded-md tw-border-0 tw-px-4 tw-text-sm tw-font-medium ${CONNECTED_TAB_INTERACTION_CLASSES} ${getConnectedTabStateClasses({ isActive: selected })}`}
            >
              {entry.label}
            </button>
          );
        })}
      </div>
      <div id={panelId} role="tabpanel" aria-labelledby={tabId(system)}>
        <ol className="tw-m-0 tw-grid tw-list-none tw-gap-4 tw-p-0">
          {steps.map((step, index) => (
            <li
              key={
                typeof step.picture === "string"
                  ? step.picture
                  : step.picture.src
              }
              className={`${ABOUT_CARD_CLASS_NAME} tw-grid tw-items-center tw-gap-5 tw-p-5 md:tw-p-6 lg:tw-grid-cols-[minmax(0,1fr)_minmax(0,23rem)] lg:tw-gap-8`}
            >
              <div className="tw-min-w-0">
                <div className="tw-flex tw-items-center tw-gap-3">
                  <span
                    aria-hidden="true"
                    className="tw-text-primary-200 tw-flex tw-size-8 tw-flex-none tw-items-center tw-justify-center tw-rounded-full tw-bg-primary-500/15 tw-text-sm tw-font-semibold"
                  >
                    {index + 1}
                  </span>
                  <h3 className="tw-m-0 tw-text-xl tw-font-semibold tw-leading-8 tw-text-iron-50">
                    <span className="tw-sr-only">
                      {t(locale, "validator.guide.step", {
                        number: index + 1,
                      })}{" "}
                    </span>
                    {step.title}
                  </h3>
                </div>
                <p className={`tw-mb-0 tw-mt-2 ${BODY}`}>{step.text}</p>
              </div>
              {step.picture === "linux-commands" ? (
                <LinuxCommands platform={platform} debs={debs} />
              ) : (
                <StepPicture picture={step.picture} />
              )}
            </li>
          ))}
        </ol>
        <div className="tw-mt-4">
          <MoreForSystem system={system} />
        </div>
      </div>
    </div>
  );
}
