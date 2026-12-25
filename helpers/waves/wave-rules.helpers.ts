import type { SupportedLocale } from "@/i18n/locales";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveMetadata } from "@/generated/models/ApiWaveMetadata";
import type { DisplayTimeZone } from "@/lib/display-time-zone/displayTimeZone";
import type { CreateWaveConfig } from "@/types/waves.types";
import { getCreateRules } from "./wave-create-rules.helpers";
import { getWaveRules } from "./wave-existing-rules.helpers";
import type { WaveRules } from "./wave-rules.shared";

export type { WaveCustomRules, WaveRules } from "./wave-rules.shared";

type BuildWaveRulesInput =
  | {
      readonly locale?: SupportedLocale | undefined;
      readonly wave: ApiWave;
      readonly metadata?: readonly ApiWaveMetadata[] | null | undefined;
      /** The viewer's display time zone for schedule times. */
      readonly zone?: DisplayTimeZone | undefined;
    }
  | {
      readonly locale?: SupportedLocale | undefined;
      readonly config: CreateWaveConfig;
      readonly groupsCache?:
        | Readonly<Record<string, ApiGroupDetails>>
        | undefined;
    };

export const buildWaveRules = (input: BuildWaveRulesInput): WaveRules => {
  if ("wave" in input) {
    return getWaveRules({
      locale: input.locale,
      wave: input.wave,
      metadata: input.metadata,
      zone: input.zone,
    });
  }

  return getCreateRules({
    locale: input.locale,
    config: input.config,
    groupsCache: input.groupsCache,
  });
};
