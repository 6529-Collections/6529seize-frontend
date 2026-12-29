// Creating an Intl formatter is far slower than using one, and a chat page
// formats hundreds of times and numbers. These helpers reuse a formatter for
// each locale and set of options.

const MAX_FORMATTERS_PER_KIND = 200;

function createFormatterCache<TOptions extends object, TFormatter>(
  getConstructor: () => new (
    locale?: Intl.LocalesArgument,
    options?: TOptions
  ) => TFormatter,
  canCache: (options: TOptions | undefined) => boolean = () => true
) {
  const formatters = new Map<string, TFormatter>();
  let cachedConstructor: unknown;

  return (locale?: Intl.LocalesArgument, options?: TOptions): TFormatter => {
    const Formatter = getConstructor();
    if (!canCache(options)) return new Formatter(locale, options);
    // A polyfill or a test can replace the constructor.
    if (cachedConstructor !== Formatter) {
      formatters.clear();
      cachedConstructor = Formatter;
    }

    const key = JSON.stringify([String(locale ?? ""), options ?? null]);
    const cached = formatters.get(key);
    if (cached !== undefined) return cached;

    const formatter = new Formatter(locale, options);
    if (formatters.size >= MAX_FORMATTERS_PER_KIND) formatters.clear();
    formatters.set(key, formatter);
    return formatter;
  };
}

export const getNumberFormatter = createFormatterCache<
  Intl.NumberFormatOptions,
  Intl.NumberFormat
>(() => Intl.NumberFormat);

export const getDateTimeFormatter = createFormatterCache<
  Intl.DateTimeFormatOptions,
  Intl.DateTimeFormat
>(
  () => Intl.DateTimeFormat,
  // Equal offsets do not imply the same device zone or historical rules.
  (options) => options?.timeZone !== undefined
);

export const getRelativeTimeFormatter = createFormatterCache<
  Intl.RelativeTimeFormatOptions,
  Intl.RelativeTimeFormat
>(() => Intl.RelativeTimeFormat);

export const getPluralRules = createFormatterCache<
  Intl.PluralRulesOptions,
  Intl.PluralRules
>(() => Intl.PluralRules);

export const getCollator = createFormatterCache<
  Intl.CollatorOptions,
  Intl.Collator
>(() => Intl.Collator);

export const getListFormatter = createFormatterCache<
  Intl.ListFormatOptions,
  Intl.ListFormat
>(() => Intl.ListFormat);
