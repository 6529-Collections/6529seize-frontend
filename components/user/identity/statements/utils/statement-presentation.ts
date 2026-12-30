import type { CicStatement } from "@/entities/IProfile";
import {
  getStatementMeta,
  STATEMENT_GROUP,
  STATEMENT_TYPE,
} from "@/helpers/Types";

export type StatementFields = Pick<
  CicStatement,
  | "id"
  | "statement_type"
  | "statement_group"
  | "statement_value"
  | "statement_comment"
>;

export const SOCIAL_HOSTS: ReadonlyMap<string, string> = new Map([
  ["threads.net", "THREADS"],
  ["threads.com", "THREADS"],
  ["substack.com", STATEMENT_TYPE.SUBSTACK],
  ["instagram.com", STATEMENT_TYPE.INSTAGRAM],
  ["x.com", STATEMENT_TYPE.X],
  ["twitter.com", STATEMENT_TYPE.X],
  ["github.com", STATEMENT_TYPE.GITHUB],
  ["youtube.com", STATEMENT_TYPE.YOUTUBE],
  ["tiktok.com", STATEMENT_TYPE.TIK_TOK],
  ["facebook.com", STATEMENT_TYPE.FACEBOOK],
  ["linkedin.com", STATEMENT_TYPE.LINKED_IN],
  ["linktr.ee", STATEMENT_TYPE.LINKTREE],
  ["medium.com", STATEMENT_TYPE.MEDIUM],
]);

function getExternalUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

// Infer a platform only for generic websites. Keep the saved fields intact.
export function websitePlatform(value: string): string | undefined {
  const url = getExternalUrl(value);
  if (!url || url.port) return undefined;
  const host = url.hostname.replace(/^www\./, "");
  if (host.endsWith(".substack.com")) return STATEMENT_TYPE.SUBSTACK;
  return SOCIAL_HOSTS.get(host);
}

function statementPlatform(statement: StatementFields): string {
  if (
    statement.statement_group === STATEMENT_GROUP.CONTACT &&
    statement.statement_type === (STATEMENT_TYPE.WEBSITE as string)
  ) {
    return websitePlatform(statement.statement_value) ?? STATEMENT_TYPE.WEBSITE;
  }
  return statement.statement_type;
}

export function statementGroup(statement: StatementFields): STATEMENT_GROUP {
  return statementPlatform(statement) === statement.statement_type
    ? statement.statement_group
    : STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT;
}

export function getStatementPresentation(
  statement: StatementFields,
  fallbackTitle: string
): {
  readonly platform: string;
  readonly canOpen: boolean;
  readonly displayValue: string;
  readonly title: string;
} {
  const platform = statementPlatform(statement);
  const isThreads = platform === "THREADS";
  const statementMeta = getStatementMeta(platform);
  const externalUrl = getExternalUrl(statement.statement_value);
  const isCustomArtLink =
    statement.statement_group === STATEMENT_GROUP.NFT_ACCOUNTS &&
    statement.statement_type === (STATEMENT_TYPE.LINK as string);
  const isNftAccount =
    statement.statement_group === STATEMENT_GROUP.NFT_ACCOUNTS;
  const hasAllowedProtocol =
    externalUrl !== null &&
    (!isNftAccount || externalUrl.protocol === "https:");
  const customLabel = statement.statement_comment?.trim();
  let title = isThreads ? "Threads" : (statementMeta?.title ?? fallbackTitle);
  if (isCustomArtLink && customLabel) {
    title = customLabel;
  }

  return {
    platform,
    canOpen:
      hasAllowedProtocol &&
      (isThreads || (statementMeta?.canOpenStatement ?? isNftAccount)),
    displayValue:
      isCustomArtLink && externalUrl
        ? externalUrl.hostname
        : statement.statement_value,
    title,
  };
}
