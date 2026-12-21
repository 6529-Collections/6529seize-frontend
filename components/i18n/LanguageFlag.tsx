import type { MessageLocale } from "@/i18n/locales";
import type { ReactNode } from "react";

// Decorative miniatures. The adjacent autonym identifies the language and script.
const marks = {
  "en-US": (
    <>
      <path fill="#b22234" d="M0 0h24v16H0z" />
      <path
        stroke="white"
        strokeWidth="1.23"
        d="M0 1.85h24M0 4.31h24M0 6.77h24M0 9.23h24M0 11.69h24M0 14.15h24"
      />
      <path fill="#3c3b6e" d="M0 0h11v8.62H0z" />
      <path stroke="white" strokeDasharray="1 1" d="M1 2h9M1 4h9M1 6h9" />
    </>
  ),
  "en-GB": (
    <>
      <path fill="#012169" d="M0 0h24v16H0z" />
      <path stroke="white" strokeWidth="3" d="M0 0l24 16M24 0 0 16" />
      <path stroke="#c8102e" d="M0 0l24 16M24 0 0 16" />
      <path stroke="white" strokeWidth="5" d="M12 0v16M0 8h24" />
      <path stroke="#c8102e" strokeWidth="3" d="M12 0v16M0 8h24" />
    </>
  ),
  "pt-BR": (
    <>
      <path fill="#009c3b" d="M0 0h24v16H0z" />
      <path fill="#ffdf00" d="M2 8 12 1.5 22 8 12 14.5z" />
      <circle cx="12" cy="8" r="4" fill="#002776" />
      <path stroke="white" fill="none" d="M8.2 7q4-.5 7.4 2.4" />
    </>
  ),
  "es-ES": (
    <>
      <path fill="#aa151b" d="M0 0h24v16H0z" />
      <path fill="#f1bf00" d="M0 4h24v8H0z" />
      <path fill="#aa151b" d="M5 6h4v3q-2 3-4 0zM5 4.5h4v1H5z" />
      <path fill="white" d="M7 6h2v2H7zM5 8h2v2H6l-1-1z" />
    </>
  ),
  "de-DE": (
    <>
      <path fill="black" d="M0 0h24v5.33H0z" />
      <path fill="#d00" d="M0 5.33h24v5.34H0z" />
      <path fill="#ffce00" d="M0 10.67h24V16H0z" />
    </>
  ),
  "fr-FR": (
    <>
      <path fill="#002654" d="M0 0h8v16H0z" />
      <path fill="#ed2939" d="M16 0h8v16h-8z" />
    </>
  ),
  "ja-JP": <circle cx="12" cy="8" r="4.8" fill="#bc002d" />,
  "ko-KR": (
    <>
      <circle cx="12" cy="8" r="4" fill="#0047a0" />
      <path
        fill="#cd2e3a"
        d="M8.67 5.78a4 4 0 0 1 6.66 4.44A2 2 0 0 0 12 8a2 2 0 0 1-3.33-2.22"
      />
      <path
        stroke="black"
        strokeWidth=".7"
        d="M6 1 3 5M7 2 4 6M8 3 5 7M18 1l3 4M17 2l3 4M16 3l3 4M3 11l3 4M4 10l3 4M5 9l3 4M21 11l-3 4M20 10l-3 4M19 9l-3 4"
      />
      <path stroke="white" d="m16 6 2-1.5M19 4l2-1.5M4 11l3 2M16 10l5 4" />
    </>
  ),
  "zh-Hans": (
    <>
      <path fill="#de2910" d="M0 0h24v16H0z" />
      <path
        fill="#ffde00"
        d="m4 1 2 6-5-4h6L2 7zM8 1h1v1H8zM10 3h1v1h-1zM10 5h1v1h-1zM8 7h1v1H8z"
      />
    </>
  ),
  "zh-Hant": (
    <>
      <path fill="#fe0000" d="M0 0h24v16H0z" />
      <path fill="#000095" d="M0 0h12v8H0z" />
      <circle fill="white" cx="6" cy="4" r="1.7" />
      <circle
        fill="none"
        stroke="white"
        strokeDasharray=".65 .66"
        cx="6"
        cy="4"
        r="2.5"
      />
    </>
  ),
  "tr-TR": (
    <>
      <path fill="#e30a17" d="M0 0h24v16H0z" />
      <circle fill="white" cx="9" cy="8" r="4.8" />
      <circle fill="#e30a17" cx="10.5" cy="8" r="3.9" />
      <path fill="white" d="m16 5 2 5.5-5-3.5h6l-5 3.5z" />
    </>
  ),
  "ru-RU": (
    <>
      <path fill="#0039a6" d="M0 5.33h24v5.34H0z" />
      <path fill="#d52b1e" d="M0 10.67h24V16H0z" />
    </>
  ),
} satisfies Record<MessageLocale, ReactNode>;

export default function LanguageFlag({
  locale,
  trigger = false,
}: {
  readonly trigger?: boolean;
  readonly locale: MessageLocale;
}) {
  return (
    <svg
      viewBox="0 0 24 16"
      width={trigger ? 18 : 24}
      height={trigger ? 12 : 16}
      aria-hidden="true"
      focusable="false"
      className={
        trigger
          ? "tw-shrink-0 tw-bg-white"
          : "tw-shrink-0 tw-overflow-hidden tw-rounded-[2px] tw-bg-white tw-ring-1 tw-ring-white/20"
      }
    >
      {marks[locale]}
    </svg>
  );
}
