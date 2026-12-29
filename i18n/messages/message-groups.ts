type MessageEntry = readonly [key: string, value: string];

type NamespacedMessages<
  Prefix extends string,
  Entries extends readonly MessageEntry[],
> = {
  readonly [Entry in Entries[number] as `${Prefix}.${Entry[0]}`]: Entry[1];
};

export function namespaceMessages<
  Prefix extends string,
  Entries extends readonly MessageEntry[],
>(prefix: Prefix, entries: Entries): NamespacedMessages<Prefix, Entries> {
  return Object.fromEntries(
    entries.map(([key, value]) => [`${prefix}.${key}`, value])
  ) as NamespacedMessages<Prefix, Entries>;
}

type MessageMap = Record<string, string>;

export const PLEASE_TRY_AGAIN = "Please try again.";

type ObjectMessages<Prefix extends string, Entries extends MessageMap> = {
  readonly [Entry in keyof Entries as `${Prefix}.${Entry & string}`]: Entries[Entry];
};

export function objectMessages<Prefix extends string, Entries extends MessageMap>(
  prefix: Prefix,
  entries: Entries
): ObjectMessages<Prefix, Entries> {
  return Object.fromEntries(
    Object.entries(entries).map(([key, value]) => [`${prefix}.${key}`, value])
  ) as ObjectMessages<Prefix, Entries>;
}
