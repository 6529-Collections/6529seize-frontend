import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import {
  isReservedIdentitySubmissionMetadataKey,
  getReservedIdentityMetadataError,
} from "@/helpers/waves/identity-submission-metadata";

type MetadataWithId = {
  readonly id: string;
  readonly key: string | null | undefined;
};

export const getIdentitySubmissionMetadataErrors = ({
  locale = DEFAULT_LOCALE,
  isIdentitySubmissionExperience,
  metadata,
}: {
  readonly locale?: SupportedLocale | undefined;
  readonly isIdentitySubmissionExperience: boolean;
  readonly metadata: readonly MetadataWithId[];
}): Record<string, string> => {
  if (!isIdentitySubmissionExperience) {
    return {};
  }

  return metadata.reduce<Record<string, string>>((acc, item) => {
    if (
      typeof item.key === "string" &&
      isReservedIdentitySubmissionMetadataKey(item.key)
    ) {
      acc[item.id] = getReservedIdentityMetadataError(locale);
    }

    return acc;
  }, {});
};
