import type { MessageLocale } from "@/i18n/locales";
import type { ReactNode } from "react";

const india = (
  <>
    <path fill="#ff9933" d="M0 0h24v5.33H0z" />
    <path fill="#138808" d="M0 10.67h24V16H0z" />
    <circle
      cx="12"
      cy="8"
      r="2"
      fill="none"
      stroke="#000080"
      strokeWidth=".65"
    />
    <path
      stroke="#000080"
      strokeWidth=".5"
      d="M10 8h4M12 6v4M10.6 6.6l2.8 2.8M10.6 9.4l2.8-2.8"
    />
  </>
);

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
  "af-ZA": (
    <>
      <path fill="#e03c31" d="M0 0h24v8H0z" />
      <path fill="#001489" d="M0 8h24v8H0z" />
      <path
        d="m-1 0 12 8h13M-1 16l12-8"
        stroke="white"
        strokeWidth="6"
        fill="none"
      />
      <path fill="#ffb81c" d="M0 0l12 8L0 16z" />
      <path
        d="m-1 0 12 8h13M-1 16l12-8"
        stroke="#007749"
        strokeWidth="3.5"
        fill="none"
      />
      <path d="m0 3 7.5 5L0 13z" />
    </>
  ),
  "az-Latn-AZ": (
    <>
      <path fill="#00b5e2" d="M0 0h24v6H0z" />
      <path fill="#ef3340" d="M0 5.33h24v5.34H0z" />
      <path fill="#509e2f" d="M0 10.67h24V16H0z" />
      <circle fill="white" cx="11.5" cy="8" r="2.25" />
      <circle fill="#ef3340" cx="12.2" cy="8" r="1.9" />
      <path fill="white" d="m14.5 6.7.4.9.9.4-.9.4-.4.9-.4-.9-.9-.4.9-.4z" />
    </>
  ),
  "bn-BD": (
    <>
      <path fill="#006a4e" d="M0 0h24v16H0z" />
      <circle fill="#f42a41" cx="10.8" cy="8" r="5" />
    </>
  ),
  "bs-Latn-BA": (
    <>
      <path fill="#002395" d="M0 0h24v16H0z" />
      <path fill="#fecb00" d="M3 0h16v16z" />
      <path
        stroke="white"
        strokeWidth="1.6"
        strokeDasharray="1.4 1.45"
        d="M.6 0l16 16"
      />
    </>
  ),
  "ca-ES": (
    <>
      <path fill="#fcdd09" d="M0 0h24v16H0z" />
      <path
        stroke="#da121a"
        strokeWidth="1.78"
        d="M0 2.67h24M0 6.22h24M0 9.78h24M0 13.33h24"
      />
    </>
  ),
  "cs-CZ": (
    <>
      <path fill="#d7141a" d="M0 8h24v8H0z" />
      <path fill="#11457e" d="M0 0l12 8-12 8z" />
    </>
  ),
  "da-DK": (
    <>
      <path fill="#c8102e" d="M0 0h24v16H0z" />
      <path stroke="white" strokeWidth="2.6" d="M8 0v16M0 8h24" />
    </>
  ),
  "el-GR": (
    <>
      <path fill="#0d5eaf" d="M0 0h24v16H0z" />
      <path
        stroke="white"
        strokeWidth="1.78"
        d="M8.89 2.67H24M8.89 6.22H24M0 9.78h24M0 13.33h24M4.44 0v8.89M0 4.44h8.89"
      />
    </>
  ),
  "gl-ES": <path stroke="#75b2dd" strokeWidth="4" d="m0 0 24 16" />,
  "hi-IN": india,
  "ka-GE": (
    <>
      <path stroke="#ff0000" strokeWidth="3.2" d="M0 8h24M12 0v16" />
      <path
        stroke="#ff0000"
        strokeWidth="1.3"
        d="M3 3h4M5 1v4M17 3h4M19 1v4M3 13h4M5 11v4M17 13h4M19 11v4"
      />
    </>
  ),
  "kk-Cyrl-KZ": (
    <>
      <path fill="#00abc2" d="M0 0h24v16H0z" />
      <path
        stroke="#ffec2d"
        strokeWidth="1.7"
        strokeDasharray="1.6 .6"
        d="M2 0v16"
      />
      <circle fill="#ffec2d" cx="13" cy="6.5" r="3" />
      <circle
        stroke="#ffec2d"
        fill="none"
        strokeDasharray=".5 .5"
        cx="13"
        cy="6.5"
        r="3.8"
      />
      <path fill="#ffec2d" d="m6 9 7 2 7-2-7 4z" />
    </>
  ),
  "lv-LV": <path fill="#9e3039" d="M0 0h24v6.4H0zM0 9.6h24V16H0z" />,
  "mk-MK": (
    <>
      <path fill="#d20000" d="M0 0h24v16H0z" />
      <path
        fill="#ffe600"
        d="M0 0h3l9 8L0 2zM21 0h3v2L12 8zM24 14v2h-3l-9-8zM3 16H0v-2l12-6zM10 0h4l-2 8zM24 6v4L12 8zM14 16h-4l2-8zM0 10V6l12 2z"
      />
      <circle cx="12" cy="8" r="3.25" stroke="#d20000" fill="#ffe600" />
    </>
  ),
  "ml-IN": india,
  "mr-IN": india,
  "ms-MY": (
    <>
      <path
        stroke="#cc0001"
        strokeWidth="1.15"
        d="M0 .57h24M0 2.86h24M0 5.14h24M0 7.43h24M0 9.71h24M0 12h24M0 14.29h24"
      />
      <path fill="#010066" d="M0 0h12v9.14H0z" />
      <circle fill="#fc0" cx="5" cy="4.5" r="3.3" />
      <circle fill="#010066" cx="6" cy="4.5" r="2.9" />
      <circle fill="#fc0" cx="8" cy="4.5" r="1.6" />
    </>
  ),
  "or-IN": india,
  "pa-Guru-IN": india,
  "ro-RO": (
    <>
      <path fill="#002b7f" d="M0 0h8v16H0z" />
      <path fill="#fcd116" d="M8 0h8v16H8z" />
      <path fill="#ce1126" d="M16 0h8v16h-8z" />
    </>
  ),
  "si-LK": (
    <>
      <path fill="#ffbe29" d="M0 0h24v16H0z" />
      <path fill="#00534e" d="M1 1h3v14H1z" />
      <path fill="#eb7400" d="M4 1h3v14H4z" />
      <path fill="#8d153a" d="M8 1h15v14H8z" />
      <path
        fill="#ffbe29"
        d="M10 3h1v4h2V5h2v2h4V4h-2V3h3v5h-1v4h-2l-1-3h-1l-1 3h-2l1-4h-2v2h-1z"
      />
    </>
  ),
  "sk-SK": (
    <>
      <path fill="#0b4ea2" d="M0 5.33h24v5.34H0z" />
      <path fill="#ee1c25" d="M0 10.67h24V16H0z" />
      <path
        fill="#ee1c25"
        stroke="white"
        strokeWidth=".75"
        d="M4 4h7v5q0 2-3.5 4Q4 11 4 9z"
      />
      <path stroke="white" d="M7.5 4.8v6M6 6h3M5 8h5" />
      <path fill="#0b4ea2" d="M4.7 9.8h5.6q0 1-2.8 2.7Q4.7 11 4.7 9.8" />
    </>
  ),
  "te-IN": india,
  "uz-Latn-UZ": (
    <>
      <path fill="#ce1126" d="M0 5h24v6H0z" />
      <path fill="#0099b5" d="M0 0h24v5H0z" />
      <path fill="white" d="M0 5.5h24v5H0z" />
      <path fill="#1eb53a" d="M0 11h24v5H0z" />
      <circle cx="3.4" cy="2.5" r="1.9" fill="white" />
      <circle cx="4.1" cy="2.5" r="1.8" fill="#0099b5" />
      <path
        stroke="white"
        strokeDasharray=".75 .65"
        d="M8.8 1h4.2M7.4 2.5H13M6 4h7"
      />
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
