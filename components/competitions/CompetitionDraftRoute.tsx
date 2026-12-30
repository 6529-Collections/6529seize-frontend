"use client";
import { useRouter } from "next/navigation";
import { useCompetitionHub } from "@/hooks/competitions/useCompetitionQueries";
import { useWaveData } from "@/hooks/useWaveData";
import {
  getCompetitionsRoute,
  isCompetitionAccessError,
} from "@/helpers/competition.helpers";
import { CompetitionState } from "./CompetitionState";
import CompetitionDraftEditor from "./CompetitionDraftEditor";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";

export default function CompetitionDraftRoute({
  waveId,
}: {
  readonly waveId: string;
}) {
  const router = useRouter();
  const locale = useBrowserLocale();
  const hub = useCompetitionHub(waveId);
  // New decisions move to the 6529 Network and open there at the
  // switch-on. The wave above already shows the notice, so while they're
  // closed the page says only that this is paused.
  const wavesWritesPaused = useWavesWritesPaused("decisions");
  const wave = useWaveData({
    waveId,
    onWaveNotFound: () => undefined,
  });
  const close = () => {
    const state = globalThis.history.state as {
      decisionListWaveId?: string;
    } | null;
    if (state?.decisionListWaveId === waveId) router.back();
    else router.replace(getCompetitionsRoute(waveId));
  };
  const denied = [hub.error, wave.error].some(isCompetitionAccessError);
  // The wave and list show their loading states. Mount the dialog once.
  if ((!hub.data || !wave.data) && !hub.isError && !wave.isError && !denied)
    return null;
  let notice = <CompetitionState error />;
  if (hub.data && wave.data && !denied) {
    if (wavesWritesPaused) {
      notice = (
        <p role="status" className="tw-m-0 tw-p-4 tw-text-sm tw-text-iron-300">
          {t(locale, "wavesMove.paused")}
        </p>
      );
    } else if (hub.data.permissions.create_competition) {
      return <CompetitionDraftEditor wave={wave.data} onClose={close} />;
    }
  }
  return (
    <MobileWrapperDialog
      isOpen
      tabletModal
      title={t(locale, "competitions.new")}
      onClose={close}
    >
      {notice}
    </MobileWrapperDialog>
  );
}
