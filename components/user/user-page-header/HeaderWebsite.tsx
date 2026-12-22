import type { CicStatement } from "@/entities/IProfile";
import { STATEMENT_TYPE } from "@/helpers/Types";
import WebsiteIcon from "../utils/icons/WebsiteIcon";

const WEBSITE_STATEMENT_TYPE: CicStatement["statement_type"] =
  STATEMENT_TYPE.WEBSITE;

export function getWebsiteStatement(
  statements: CicStatement[] | null | undefined
): CicStatement | null {
  return (
    statements?.find(
      (statement) => statement.statement_type === WEBSITE_STATEMENT_TYPE
    ) ?? null
  );
}

/**
 * The longest website label the header shows, in characters.
 * @api Tests read it.
 */
export const WEBSITE_LABEL_MAX = 60;

function shortLabel(label: string): string {
  const characters = Array.from(label);
  return characters.length <= WEBSITE_LABEL_MAX
    ? label
    : `${characters.slice(0, WEBSITE_LABEL_MAX - 1).join("")}…`;
}

/** The website's address as a link; null when it isn't a web address. */
function websiteLink(
  value: string
): { readonly href: string; readonly label: string } | null {
  const raw = value.trim();
  const withScheme = /^https?:/i.test(raw) ? raw : "https://" + raw;
  if (!URL.canParse(withScheme)) {
    return null;
  }
  const url = new URL(withScheme);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return null;
  }
  const path = url.pathname === "/" ? "" : url.pathname;
  return { href: url.href, label: shortLabel(url.host + path) };
}

/** The identity's website, beside the figures. */
export default function HeaderWebsite({ value }: { readonly value: string }) {
  const link = websiteLink(value);
  if (!link) {
    return null;
  }
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="tw-inline-flex tw-max-w-full tw-items-center tw-gap-2 tw-text-sm tw-font-medium tw-text-iron-200 tw-no-underline tw-underline-offset-[3px] focus-visible:tw-text-iron-50 focus-visible:tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-iron-50 desktop-hover:hover:tw-underline"
      title={link.href}
      data-header-website=""
    >
      <span className="tw-inline-flex tw-shrink-0">
        <WebsiteIcon />
      </span>
      {/* A long path wraps inside the header rather than widening it. */}
      <span className="tw-min-w-0 tw-self-baseline tw-break-all">
        {link.label}
      </span>
    </a>
  );
}
