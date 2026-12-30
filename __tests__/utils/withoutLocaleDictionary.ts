import * as localeDictionaries from "@/i18n/localeDictionaries";

// Exercise the English source copy while preserving locale-specific formatting.
export async function withoutLocaleDictionary(
  check: () => void | Promise<void>
): Promise<void> {
  const dictionary = jest
    .spyOn(localeDictionaries, "getLocaleDictionary")
    .mockReturnValue(undefined);
  try {
    await check();
  } finally {
    dictionary.mockRestore();
  }
}
