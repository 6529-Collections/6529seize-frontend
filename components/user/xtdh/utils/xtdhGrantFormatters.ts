const numberFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 0,
});

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

interface DateTimeFormatOptions {
  readonly fallbackLabel?: string | undefined;
  readonly includeTime?: boolean | undefined;
}

export const formatDateTime = (
  timestamp: number | null,
  options?: DateTimeFormatOptions
) => {
  if (timestamp == null || timestamp <= 0) {
    return options?.fallbackLabel ?? "No expiry";
  }

  // Normalize timestamp: values > 1 trillion are assumed milliseconds,
  // otherwise treat as seconds
  const normalizedTimestamp =
    timestamp > 1_000_000_000_000 ? timestamp : timestamp * 1000;
  const date = new Date(normalizedTimestamp);
  if (!Number.isFinite(date.getTime())) {
    return "Invalid date";
  }

  if (options?.includeTime === false) {
    return dateFormatter.format(date);
  }

  return dateTimeFormatter.format(date);
};

export const formatAmount = (value: number) => {
  if (!Number.isFinite(value)) {
    return "0";
  }

  return numberFormatter.format(Math.trunc(value));
};
