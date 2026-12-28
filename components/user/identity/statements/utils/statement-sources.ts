import type { CicStatement } from "@/entities/IProfile";
import { STATEMENT_GROUP, STATEMENT_TYPE } from "@/helpers/Types";
import type { NetworkStatement } from "@/lib/identity-content/networkStatements";
import type { IdentityContent } from "@/lib/identity-content/profileContent";
import { statementGroup, type StatementFields } from "./statement-presentation";

export function networkFields(item: NetworkStatement): StatementFields {
  const [, group, type] = item.key.split(".");
  let category = STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT;
  if (group === "CONTACT") category = STATEMENT_GROUP.CONTACT;
  if (group === "NFT_ACCOUNTS") category = STATEMENT_GROUP.NFT_ACCOUNTS;
  return {
    id: item.key,
    statement_group: category,
    statement_type: type ?? item.label,
    statement_value: item.value,
    statement_comment: item.comment,
  };
}

function groupStatements<T extends StatementFields>(rows: readonly T[]) {
  const groups = {
    socialMediaAccounts: [] as T[],
    nftAccounts: [] as T[],
    contacts: [] as T[],
    socialMediaVerificationPosts: [] as T[],
  };
  for (const item of rows) {
    switch (statementGroup(item)) {
      case STATEMENT_GROUP.GENERAL:
        break;
      case STATEMENT_GROUP.SOCIAL_MEDIA_ACCOUNT:
        groups.socialMediaAccounts.push(item);
        break;
      case STATEMENT_GROUP.NFT_ACCOUNTS:
        groups.nftAccounts.push(item);
        break;
      case STATEMENT_GROUP.CONTACT:
        groups.contacts.push(item);
        break;
      case STATEMENT_GROUP.SOCIAL_MEDIA_VERIFICATION_POST:
        groups.socialMediaVerificationPosts.push(item);
        break;
    }
  }
  return groups;
}

export type NetworkGroups = ReturnType<typeof groupStatements<StatementFields>>;

// Match URLs verbatim. A bare handle belongs to a specific platform.
function matchKey(row: StatementFields): string {
  const value = row.statement_value;
  if (/^https?:\/\//i.test(value)) return value;
  return JSON.stringify([row.statement_type, value]);
}

export function statementSources(
  content: IdentityContent | null,
  statements: readonly CicStatement[]
) {
  const details = content?.imported ? null : content;
  const signed = (details?.statements ?? []).map(networkFields);
  const keys = new Set(signed.map(matchKey));
  const matches: CicStatement[] = [];
  const distinct: CicStatement[] = [];
  const sorted = [...statements].sort(
    (a, b) => new Date(b.crated_at).getTime() - new Date(a.crated_at).getTime()
  );
  for (const site of sorted) {
    if (site.statement_group === STATEMENT_GROUP.GENERAL) continue;
    if (
      site.statement_group !== STATEMENT_GROUP.SOCIAL_MEDIA_VERIFICATION_POST &&
      keys.has(matchKey(site))
    ) {
      matches.push(site);
    } else {
      distinct.push(site);
    }
  }
  const site = groupStatements(distinct);
  site.nftAccounts.sort(
    (a, b) =>
      Number(a.statement_type === (STATEMENT_TYPE.LINK as string)) -
      Number(b.statement_type === (STATEMENT_TYPE.LINK as string))
  );
  return {
    network: groupStatements(signed),
    classification: details?.classification,
    hasNetwork: signed.length > 0 || details?.classification !== undefined,
    site,
    matches,
    count: signed.length + distinct.length,
  };
}
