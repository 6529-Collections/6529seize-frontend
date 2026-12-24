import { formatInteger } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";

const digitValues = new Map(
  [
    "٠١٢٣٤٥٦٧٨٩",
    "۰۱۲۳۴۵۶۷۸۹",
    "০১২৩৪৫৬৭৮৯",
    "०१२३४५६७८९",
    "၀၁၂၃၄၅၆၇၈၉",
    "０１２３４５６７８９",
    "੦੧੨੩੪੫੬੭੮੯",
    "૦૧૨૩૪૫૬૭૮૯",
    "୦୧୨୩୪୫୬୭୮୯",
    "௦௧௨௩௪௫௬௭௮௯",
    "౦౧౨౩౪౫౬౭౮౯",
    "೦೧೨೩೪೫೬೭೮೯",
    "൦൧൨൩൪൫൬൭൮൯",
    "෦෧෨෩෪෫෬෭෮෯",
    "๐๑๒๓๔๕๖๗๘๙",
    "໐໑໒໓໔໕໖໗໘໙",
    "꧐꧑꧒꧓꧔꧕꧖꧗꧘꧙",
  ].flatMap((digits) =>
    Array.from(digits, (digit, index) => [digit, String(index)] as const)
  )
);

function normalizeDigits(text: string): string {
  return Array.from(text, (char) => digitValues.get(char) ?? char).join("");
}

export function parseMyVotesDraft(
  locale: MessageLocale,
  text: string
): string | null {
  const input = normalizeDigits(text.trim());
  if (/^-?\d*$/.test(input)) return input;

  // A copied minus can include a direction mark. Match the complete prefix.
  const parts = new Intl.NumberFormat(locale).formatToParts(-123456);
  const prefix = parts
    .slice(
      0,
      parts.findIndex((part) => part.type === "integer")
    )
    .map((part) => part.value)
    .join("");
  const signed =
    prefix && input.startsWith(prefix)
      ? `-${input.slice(prefix.length)}`
      : input.replace(/^[−－]/u, "-");
  if (/^-?\d*$/.test(signed)) return signed;

  const group = parts.find((part) => part.type === "group")?.value;
  if (!group || !signed.includes(group)) return null;
  const magnitude = signed.replace(/^-/, "");
  const digits = magnitude.replaceAll(group, "");
  if (!/^\d+$/.test(digits) || !Number.isSafeInteger(Number(digits)))
    return null;

  // Only accept separators where the selected locale displays them.
  const formatted = normalizeDigits(formatInteger(locale, Number(digits)));
  return formatted === magnitude ? signed.replaceAll(group, "") : null;
}
