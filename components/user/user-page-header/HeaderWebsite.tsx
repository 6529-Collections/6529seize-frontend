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
  return { href: url.href, label: url.host + path };
}

/** The identity's website from its statements, beside the figures. */
export default function HeaderWebsite({
  statement,
}: {
  readonly statement: CicStatement;
}) {
  const link = websiteLink(statement.statement_value);
  if (!link) {
    return null;
  }
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="tw-inline-flex tw-max-w-full tw-items-center tw-gap-2 tw-text-sm tw-font-medium tw-text-iron-200 tw-no-underline desktop-hover:hover:tw-text-iron-50"
      data-header-website=""
    >
      <span className="tw-inline-flex tw-h-4 tw-w-4 tw-shrink-0 tw-text-iron-400">
        <WebsiteIcon />
      </span>
      {/* A long path wraps inside the header rather than widening it. */}
      <span className="tw-min-w-0 tw-break-all">{link.label}</span>
    </a>
  );
}
