"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { publicEnv } from "@/config/env";
import { apiUrl } from "@/services/api/api-endpoints";
import { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiSeizeSettings } from "@/generated/models/ApiSeizeSettings";
import { normalizeOptionalWaveId } from "@/helpers/waves/wave.helpers";
import { fetchUrl } from "@/services/6529api";
import { SeizeSettingsMode } from "@/types/enums";
import type { ReactNode } from "react";

type SeizeSettingsState = Omit<ApiSeizeSettings, "consolidation"> & {
  consolidation: ApiSeizeSettings["consolidation"] | null;
  curation_wave_id: string | null;
};

type ApiSeizeSettingsResponse = Omit<
  ApiSeizeSettings,
  "auth" | "consolidation"
> & {
  auth?: ApiSeizeSettings["auth"] | undefined;
  consolidation?: ApiSeizeSettings["consolidation"] | undefined;
};

const DEFAULT_AUTH_SETTINGS: ApiSeizeSettings["auth"] = {
  structured_signatures_required: false,
  session_v2_migration_deadline: null,
};

const initialSettings = (): SeizeSettingsState => ({
  rememes_submission_tdh_threshold: 0,
  memes_wave_id: null,
  curation_wave_id: null,
  quorum_wave_id: null,
  announcements_wave_id: null,
  distribution_admin_wallets: [],
  claims_admin_wallets: [],
  auth: DEFAULT_AUTH_SETTINGS,
  consolidation: null,
});

// fetchUrl reports non-OK responses as "HTTP error! status: NNN".
// Restrict the manual action to temporary HTTP and fetch transport failures.
const isTransientSettingsFailure = (error: Error) =>
  /^HTTP error! status: (?:408|500|502|503|504)$/.test(error.message) ||
  (error instanceof TypeError &&
    !("status" in error) &&
    /^(?:Failed to fetch|Load failed|Network request failed|NetworkError when attempting to fetch resource\.)$/i.test(
      error.message
    ));

type SeizeSettingsContextType = {
  seizeSettings: SeizeSettingsState;
  isMemesWave: (waveId: string | undefined | null) => boolean;
  isCurationWave: (waveId: string | undefined | null) => boolean;
  isQuorumWave: (waveId: string | undefined | null) => boolean;
  isAnnouncementsWave: (waveId: string | undefined | null) => boolean;
  isMemesSubmission: (drop: ApiDrop | undefined | null) => boolean;
  // True once at least one fetch succeeds; stays true during background refreshes
  // unless callers opt into reset=true before reloading.
  isLoaded: boolean;
  loadError: Error | null;
  initialLoadRetry?: {
    readonly pending: boolean;
    readonly onRetry: () => void;
  } | null;
  loadSeizeSettings: (options?: {
    reset?: boolean | undefined;
  }) => Promise<void>;
};

const SeizeSettingsContext = createContext<
  SeizeSettingsContextType | undefined
>(undefined);

export const SeizeSettingsProvider = ({
  children,
  mode = SeizeSettingsMode.REMOTE,
}: {
  children: ReactNode;
  mode?: SeizeSettingsMode;
}) => {
  const [seizeSettings, setSeizeSettings] =
    useState<SeizeSettingsState>(initialSettings);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [retryRequest, setRetryRequest] = useState<number | "pending" | null>(
    null
  );
  // The last request owns the result. A superseded caller still gets its own
  // promise, and a retry button can only consume the failure that created it.
  const requestId = useRef(0);
  const isMountedRef = useRef(true);
  const [settingsMode, setSettingsMode] = useState(mode);
  if (settingsMode !== mode) {
    setSettingsMode(mode);
    setSeizeSettings(initialSettings());
    setIsLoaded(mode === SeizeSettingsMode.LOCAL);
    setLoadError(null);
    setRetryRequest(null);
  }

  const requestSettings = useCallback(
    async (source: "initial" | "retry" | "refresh", reset = false) => {
      const isCurrent = (id: number) =>
        isMountedRef.current && requestId.current === id;
      if (!isMountedRef.current) return;
      const id = ++requestId.current;
      setRetryRequest(source === "retry" ? "pending" : null);
      if (reset) {
        setIsLoaded(false);
        setLoadError(null);
      }

      try {
        const settings = await fetchUrl<ApiSeizeSettingsResponse>(
          apiUrl("/api/settings")
        );

        if (!isCurrent(id)) return;

        setRetryRequest(null);
        setSeizeSettings((previous) => ({
          ...previous,
          ...settings,
          distribution_admin_wallets: settings.distribution_admin_wallets ?? [],
          claims_admin_wallets: settings.claims_admin_wallets ?? [],
          auth: settings.auth ?? previous.auth,
          consolidation: settings.consolidation ?? null,
          memes_wave_id:
            publicEnv.DEV_MODE_MEMES_WAVE_ID ?? settings.memes_wave_id,
          curation_wave_id:
            publicEnv.DEV_MODE_CURATION_WAVE_ID ?? settings.curation_wave_id,
          quorum_wave_id:
            publicEnv.DEV_MODE_QUORUM_WAVE_ID ?? settings.quorum_wave_id,
        }));
        setLoadError(null);
        setIsLoaded(true);
      } catch (error) {
        const normalizedError =
          error instanceof Error ? error : new Error(String(error));
        if (isCurrent(id)) {
          console.error("Failed to fetch seize settings", error);
          setLoadError(normalizedError);
          setRetryRequest(
            source !== "refresh" && isTransientSettingsFailure(normalizedError)
              ? id
              : null
          );
        }
        // Even a superseded explicit refresh must reject for its caller.
        throw normalizedError;
      }
    },
    []
  );

  const loadSeizeSettings = useCallback<
    SeizeSettingsContextType["loadSeizeSettings"]
  >(
    ({ reset = false } = {}) => requestSettings("refresh", reset),
    [requestSettings]
  );

  const initialLoadRetry = useMemo(() => {
    if (mode === SeizeSettingsMode.LOCAL || retryRequest === null) return null;
    return {
      pending: retryRequest === "pending",
      onRetry: () => {
        if (!isMountedRef.current || requestId.current !== retryRequest) return;
        void requestSettings("retry").catch(() => undefined);
      },
    };
  }, [mode, requestSettings, retryRequest]);

  useEffect(() => {
    isMountedRef.current = true;

    if (mode === SeizeSettingsMode.LOCAL) {
      setIsLoaded(true);
    } else {
      // Failures remain available through loadError until a successful read.
      void requestSettings("initial").catch(() => undefined);
    }

    return () => {
      isMountedRef.current = false;
      requestId.current += 1;
    };
  }, [requestSettings, mode]);

  const {
    memes_wave_id,
    curation_wave_id,
    quorum_wave_id,
    announcements_wave_id,
  } = seizeSettings;
  const normalizedAnnouncementsWaveId = useMemo(
    () => normalizeOptionalWaveId(announcements_wave_id),
    [announcements_wave_id]
  );

  const isMemesWave = useCallback(
    (waveId: string | undefined | null): boolean => {
      if (!waveId) return false;
      return memes_wave_id === waveId;
    },
    [memes_wave_id]
  );

  const isCurationWave = useCallback(
    (waveId: string | undefined | null): boolean => {
      if (!waveId) return false;
      return curation_wave_id === waveId;
    },
    [curation_wave_id]
  );

  const isQuorumWave = useCallback(
    (waveId: string | undefined | null): boolean => {
      if (!waveId) return false;
      return quorum_wave_id === waveId;
    },
    [quorum_wave_id]
  );

  const isAnnouncementsWave = useCallback(
    (waveId: string | undefined | null): boolean => {
      const normalizedWaveId = normalizeOptionalWaveId(waveId);
      if (!normalizedWaveId || !normalizedAnnouncementsWaveId) {
        return false;
      }
      return normalizedAnnouncementsWaveId === normalizedWaveId;
    },
    [normalizedAnnouncementsWaveId]
  );

  const isMemesSubmission = useCallback(
    (drop: ApiDrop | undefined | null): boolean => {
      if (!drop) return false;
      return (
        isMemesWave(drop?.wave?.id) &&
        (drop.drop_type === ApiDropType.Participatory ||
          drop.drop_type === ApiDropType.Winner)
      );
    },
    [isMemesWave]
  );

  const value: SeizeSettingsContextType = useMemo(
    () => ({
      seizeSettings,
      isMemesWave,
      isCurationWave,
      isQuorumWave,
      isAnnouncementsWave,
      isMemesSubmission,
      isLoaded,
      loadError,
      initialLoadRetry,
      loadSeizeSettings,
    }),
    [
      seizeSettings,
      isMemesWave,
      isCurationWave,
      isQuorumWave,
      isAnnouncementsWave,
      isMemesSubmission,
      isLoaded,
      loadError,
      initialLoadRetry,
      loadSeizeSettings,
    ]
  );

  return (
    <SeizeSettingsContext.Provider value={value}>
      {children}
    </SeizeSettingsContext.Provider>
  );
};

export const useSeizeSettings = (): SeizeSettingsContextType => {
  const context = useContext(SeizeSettingsContext);
  if (context === undefined) {
    throw new Error(
      "useSeizeSettings must be used within a SeizeSettingsProvider"
    );
  }
  return context;
};

export const useSeizeSettingsOptional = (): SeizeSettingsContextType | null => {
  const context = useContext(SeizeSettingsContext);
  return context ?? null;
};
