import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";

export interface NetworkStatement {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly comment: string | null;
}

const STATEMENT =
  /^statement\.(CONTACT|SOCIAL_MEDIA_ACCOUNT|NFT_ACCOUNTS)\.([A-Z][A-Z0-9_]{0,60})\.[0-9]+$/;

/** Do not infer verification from text that anyone can publish. */
export function networkStatements(
  fields: ReadonlyMap<string, string>
): NetworkStatement[] {
  const statements: NetworkStatement[] = [];
  for (const [key, value] of fields) {
    const label = STATEMENT.exec(key)?.[2];
    if (!label || !value.trim()) continue;
    statements.push({
      key,
      label: label.replaceAll("_", " "),
      value,
      comment: fields.get(key + ".comment") ?? null,
    });
  }
  return statements;
}

export function signedDetails(fields: ReadonlyMap<string, string>) {
  const classification = Object.values(ApiProfileClassification).find(
    (v) => v === fields.get("classification")
  );
  const statements = networkStatements(fields);
  return {
    ...(classification !== undefined ? { classification } : {}),
    ...(statements.length ? { statements } : {}),
  };
}
