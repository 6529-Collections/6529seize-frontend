import { formatList } from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/desktop-download";

import {
  getDesktopInstallers,
  hasDesktopInstaller,
  hasUniversalMacInstaller,
  requiresManualMacUpgrade,
  type DesktopInstallerKind,
} from "./releaseFiles";
import type { DesktopRelease } from "./releases";

/**
 * The name Windows shows for the code signature of the installer and of the
 * programs it installs. Shown as it is in every language.
 */
export const DESKTOP_WINDOWS_PUBLISHER = "6529 Collection LLC";

/**
 * The public "6529 Desktop" wave (a subwave of Ministry of Validation),
 * where testers report problems with 6529 Desktop.
 */
export const DESKTOP_FEEDBACK_WAVE_ID = "10a98e11-a843-49d4-89c8-892fe8da3185";

/**
 * An installer's file name as the verified list gives it for the release,
 * or undefined when the release offers none for that system (or there is
 * no release). A name is never made up.
 */
function getDesktopInstallerName(
  release: DesktopRelease | undefined,
  kind: DesktopInstallerKind
): string | undefined {
  return release
    ? getDesktopInstallers(release).find((entry) => entry.kind === kind)?.file
        .name
    : undefined;
}

/**
 * How the guide names an installer: its file name from the verified list,
 * as code, or a description in words when the list names none.
 */
function guideFileRef(
  release: DesktopRelease | undefined,
  kind: "windows" | "macos",
  locale: MessageLocale
): string {
  const name = getDesktopInstallerName(release, kind);
  if (name !== undefined) {
    return `\`${name}\``;
  }
  const description: MessageKey =
    kind === "windows"
      ? "desktopPage.guide.file.windows"
      : "desktopPage.guide.file.macos";
  return t(locale, description);
}

// The Mac as each list names it: Intel Macs only once the newest release
// lists the universal image.
const MAC_SYSTEM: Readonly<
  Record<"full" | "short", Record<"appleSilicon" | "universal", MessageKey>>
> = {
  full: {
    appleSilicon: "desktopPage.systems.macos",
    universal: "desktopPage.systems.macosUniversal",
  },
  short: {
    appleSilicon: "desktopPage.systems.short.macos",
    universal: "desktopPage.systems.short.macosUniversal",
  },
};

/**
 * The systems 6529 Desktop runs on, as a list in words. Windows and Mac are
 * always named; Intel Macs and Linux only when the newest release lists
 * their installers, so nothing claims them before a release offers them.
 */
export function getDesktopSystemsText(
  release: DesktopRelease | undefined,
  style: "full" | "short",
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const mac =
    MAC_SYSTEM[style][
      hasUniversalMacInstaller(release) ? "universal" : "appleSilicon"
    ];
  const keys: MessageKey[] = [
    style === "full"
      ? "desktopPage.systems.windows"
      : "desktopPage.systems.short.windows",
    mac,
  ];
  if (hasDesktopInstaller(release, "linux")) {
    keys.push(
      style === "full"
        ? "desktopPage.systems.linux"
        : "desktopPage.systems.short.linux"
    );
  }
  return formatList(
    locale,
    keys.map((key) => t(locale, key))
  );
}

/**
 * "Windows (64-bit, Intel or AMD) and Macs (Apple silicon) with macOS 13.5
 * or later. Linux comes later."
 */
export function getDesktopRunsOnText(
  release: DesktopRelease | undefined,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(
    locale,
    hasDesktopInstaller(release, "linux")
      ? "desktopPage.about.facts.runsOn.valueWithLinux"
      : "desktopPage.about.facts.runsOn.value",
    { systems: getDesktopSystemsText(release, "full", locale) }
  );
}

/** A section of the guide, so the page can put a screenshot after it. */
export type DesktopGuideSection =
  | "before"
  | "windows"
  | "mac"
  | "linux"
  | "signIn"
  | "browserSigning"
  | "update"
  | "logs"
  | "uninstall";

/** The guide's lead: Linux is named once the newest release offers it. */
export function getDesktopGuideLead(
  release: DesktopRelease | undefined,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(
    locale,
    hasDesktopInstaller(release, "linux")
      ? "desktopPage.guide.leadWithLinux"
      : "desktopPage.guide.lead"
  );
}

/**
 * The guide, section by section: what you need, installing on each
 * system, signing in, signing with a browser wallet, updating, where the
 * logs are and uninstalling. File names come from the newest release, or
 * are described in words while there is none. The Linux parts appear only
 * when the newest release lists a Linux installer.
 */
export function getDesktopGuideSections(
  release: DesktopRelease | undefined,
  locale: MessageLocale = DEFAULT_LOCALE
): readonly { readonly id: DesktopGuideSection; readonly markdown: string }[] {
  const linuxName = getDesktopInstallerName(release, "linux");
  const linuxSection =
    linuxName === undefined
      ? []
      : [
          {
            id: "linux" as const,
            markdown: t(locale, "desktopPage.guide.linux", {
              appImage: `\`${linuxName}\``,
              fileName: linuxName,
            }),
          },
        ];
  // A section's text, with its Linux part after it once Linux is listed:
  // a paragraph ("\n\n") or one more list item ("\n").
  const withLinux = (
    key: MessageKey,
    linuxKey: MessageKey,
    separator: "\n" | "\n\n"
  ): string =>
    linuxName === undefined
      ? t(locale, key)
      : `${t(locale, key)}${separator}${t(locale, linuxKey)}`;
  return [
    {
      id: "before",
      markdown: [
        t(locale, "desktopPage.guide.before", {
          runsOn: getDesktopRunsOnText(release, locale),
        }),
        requiresManualMacUpgrade(release)
          ? t(locale, "desktopPage.download.manualMac")
          : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
    {
      id: "windows",
      markdown: t(locale, "desktopPage.guide.windows", {
        setup: guideFileRef(release, "windows", locale),
        publisher: DESKTOP_WINDOWS_PUBLISHER,
      }),
    },
    {
      id: "mac",
      markdown: t(locale, "desktopPage.guide.mac", {
        dmg: guideFileRef(release, "macos", locale),
      }),
    },
    ...linuxSection,
    { id: "signIn", markdown: t(locale, "desktopPage.guide.signIn") },
    {
      id: "browserSigning",
      markdown: t(locale, "desktopPage.guide.browserSigning"),
    },
    {
      id: "update",
      markdown: withLinux(
        "desktopPage.guide.update",
        "desktopPage.guide.update.linux",
        "\n\n"
      ),
    },
    {
      id: "logs",
      markdown: withLinux(
        "desktopPage.guide.logs",
        "desktopPage.guide.logs.linux",
        "\n"
      ),
    },
    {
      id: "uninstall",
      markdown: withLinux(
        "desktopPage.guide.uninstall",
        "desktopPage.guide.uninstall.linux",
        "\n"
      ),
    },
  ];
}

/**
 * The known issues of the test release, as the release notes verify them.
 * The entries about systems follow the newest release: what it offers for
 * Linux, and whether its Mac image runs on Intel Macs too. Every Mac
 * release needs macOS 13.5 or later, so the Mac entry always says what to
 * do on an older macOS, without naming a release. The last entry tells
 * Classic users what 6529 Desktop does not carry over.
 */
export function getDesktopKnownIssuesMarkdown(
  release: DesktopRelease | undefined,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return [
    t(locale, "desktopPage.knownIssues.body", {
      publisher: DESKTOP_WINDOWS_PUBLISHER,
    }),
    t(locale, "desktopPage.knownIssues.systems.heading"),
    t(
      locale,
      hasDesktopInstaller(release, "linux")
        ? "desktopPage.knownIssues.linux.listed"
        : "desktopPage.knownIssues.linux.none"
    ),
    t(
      locale,
      hasUniversalMacInstaller(release)
        ? "desktopPage.knownIssues.mac.universal"
        : "desktopPage.knownIssues.mac.appleSilicon"
    ),
    t(
      locale,
      requiresManualMacUpgrade(release)
        ? "desktopPage.download.manualMac"
        : "desktopPage.knownIssues.mac.olderMacos"
    ),
    t(locale, "desktopPage.knownIssues.classic"),
  ].join("\n\n");
}
