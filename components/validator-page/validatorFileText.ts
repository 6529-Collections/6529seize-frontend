import type { MessageLocale } from "@/i18n/locales";
import { type MessageKey, t } from "@/i18n/messages";
import "@/i18n/namespaces/validator-guide";

// Only known file descriptors from releaseFiles, never a filename or feed text.
const descriptions = new Map<string, MessageKey>([
  ["macOS 11 or newer · Apple silicon or Intel", "validator.guide.macSummary"],
  ["Windows 10 or 11 · 64-bit", "validator.guide.windowsSummary"],
  [
    "Ubuntu 22.04, Debian 12 or newer · Intel or AMD",
    "validator.guide.linuxSummary",
  ],
  [
    "Raspberry Pi 4 or 5, other ARM64 · 64-bit OS",
    "validator.guide.armSummary",
  ],
  [
    "Other Linux desktops · runs only while open",
    "validator.guide.imageSummary",
  ],
  ["Terminal archive", "validator.guide.terminalArchive"],
  ["notarized by Apple", "validator.guide.notarized"],
  ["Apple silicon or Intel", "validator.guide.apple"],
  ["Any", "validator.guide.any"],
  ["App (.dmg)", "validator.guide.app"],
  ["Installer (Setup.exe)", "validator.guide.exe"],
  [".deb package", "validator.guide.debPackage"],
  ["Installer (.msi)", "validator.guide.msi"],
  ["Installer (.msi), the one inside Setup.exe", "validator.guide.inside"],
  [
    "Source of lyrebird, Tor's bridge program in the validator (GPL 3.0 or later)",
    "validator.guide.source",
  ],
  [
    "release.json: its commit and each program's SHA-256",
    "validator.guide.record",
  ],
  ["Other file", "validator.guide.otherFile"],
]);

export function fileText(locale: MessageLocale, description: string): string {
  const key = descriptions.get(description);
  return key ? t(locale, key) : description;
}
