import { formatDate, formatTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import {
  getCurrentMintTimelineDetails,
  getMintSchedule,
  getNextMintTimelineDetails,
} from "@/shared/memes-calendar";

const MINUTE = 60_000;

function offsetMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MINUTE);
}

export function getLaunchAutomationHelpSchedule(now = new Date(Date.now())) {
  const mint =
    getCurrentMintTimelineDetails(now) ?? getNextMintTimelineDetails(now);
  const { phases, mintStart, postMintAt } = getMintSchedule(mint.mintNumber);
  const [phaseZero, phaseOne, phaseTwo, publicMint] = phases;
  if (!phaseZero || !phaseOne || !phaseTwo || !publicMint) {
    throw new Error("The shared mint calendar must define all four phases");
  }
  return {
    mintStart,
    postMintAt,
    walletRetryAt: offsetMinutes(phaseZero.start, -40),
    rows: [
      {
        id: "phase0",
        firstAttempt: null,
        mint: phaseZero.start,
        watch: offsetMinutes(phaseZero.start, -20),
      },
      {
        id: "phase1",
        firstAttempt: offsetMinutes(phaseZero.end, 1),
        mint: phaseOne.start,
        watch: offsetMinutes(phaseOne.start, -2),
      },
      {
        id: "phase2",
        firstAttempt: offsetMinutes(phaseOne.end, 1),
        mint: phaseTwo.start,
        watch: offsetMinutes(phaseTwo.start, -2),
      },
      {
        id: "public",
        // The UI says "After" the preceding close. A gap gives Public a
        // scheduled opening, while older mints went live with the update.
        firstAttempt: phaseTwo.end,
        mint: publicMint.start > phaseTwo.end ? publicMint.start : null,
        watch: offsetMinutes(publicMint.start, 2),
      },
    ] as const,
  };
}

export function getLaunchHelpClock(
  locale: SupportedLocale,
  mintStart: Date,
  timeZone: string | undefined
) {
  const day = (instant: Date) =>
    formatDate(locale, instant, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone,
    });
  const mintDay = day(mintStart);
  const offset = new Intl.DateTimeFormat("en", {
    timeZone,
    timeZoneName: "shortOffset",
  })
    .formatToParts(mintStart)
    .find((part) => part.type === "timeZoneName")?.value;

  return {
    mintDay,
    offset: offset?.replace("GMT", "UTC") ?? "UTC",
    time(instant: Date, alwaysShowDate = false) {
      const time = formatTime(locale, instant, {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone,
      });
      if (!alwaysShowDate && day(instant) === mintDay) return time;
      return `${time} · ${day(instant)}`;
    },
  };
}
