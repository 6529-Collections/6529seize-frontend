export function getAdminSigningError(
  error: Error | null | undefined
): string | undefined {
  const first = error?.message.split(".")[0];
  return first === "" ? undefined : first;
}

export function getAdminResponseError(payload: unknown): string | undefined {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("error" in payload)
  ) {
    return undefined;
  }
  const message = payload.error;
  return typeof message === "string" && message.length > 0
    ? message
    : undefined;
}

export function printAdminErrors(errors: string[]) {
  const occurrences = new Map<string, number>();

  return (
    <div className="tw-mb-4">
      <ul>
        {errors.map((error) => {
          const occurrence = (occurrences.get(error) ?? 0) + 1;
          occurrences.set(error, occurrence);

          return (
            <li key={`${error}-${occurrence}`} className="tw-text-error">
              {error}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
