import React from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { BrainView } from "../mobile/brainMobileViews";
import { useWaveNavigationPhases } from "@/hooks/useWaveTimers";
import { useApproveWaveCustomTabLabels } from "@/hooks/waves/useWaveMetadata";
import { useCompetitionNavigation } from "@/contexts/CompetitionNavigationContext";
import { useContentTab } from "../ContentTabContext";
import TabButton from "@/components/common/TabButton";
import type { UnderlineTabInactiveTone } from "@/components/common/underlineTabStyles";
import {
  getTabButtonClassName,
  getTabTextClassName,
} from "../mobile/brainMobileTabStyles";

type RegisterTabRef = (view: BrainView, el: HTMLButtonElement | null) => void;

interface MyStreamWaveTabsLeaderboardProps {
  readonly wave: ApiWave;
  readonly activeView: BrainView;
  readonly pendingKey?: string | undefined;
  readonly inactiveTone?: UnderlineTabInactiveTone | undefined;
  readonly onViewChange: (view: BrainView) => void;
  readonly registerTabRef?: RegisterTabRef | undefined;
  readonly renderAfterLeaderboard?: React.ReactNode;
}

interface LeaderboardTabOption {
  readonly view: BrainView;
  readonly label: string;
  readonly active: boolean;
}

export function WaveLeaderboardTabOptions({
  wave,
  activeView,
  children,
}: {
  readonly wave: ApiWave;
  readonly activeView: BrainView;
  readonly children: (tabs: readonly LeaderboardTabOption[]) => React.ReactNode;
}) {
  const locale = useBrowserLocale();
  const { flat, nativeCompetition } = useCompetitionNavigation();
  const {
    voting: { isCompleted: timerCompleted },
    decisions: { firstDecisionDone },
  } = useWaveNavigationPhases(wave);
  const { openMainStageWaveId } = useContentTab();
  // Match the shared tab row when a rolling decision precedes voting close.
  const isCompleted =
    timerCompleted &&
    !(
      openMainStageWaveId &&
      openMainStageWaveId === wave.id &&
      wave.wave.type === ApiWaveType.Rank
    );
  const isApproveWave = wave.wave.type === ApiWaveType.Approve;
  const approveLabels = useApproveWaveCustomTabLabels(wave);
  const primaryView =
    isCompleted && !isApproveWave
      ? BrainView.SUBMISSIONS
      : BrainView.LEADERBOARD;
  const isPrimaryActive =
    activeView === primaryView ||
    (flat && !nativeCompetition && activeView === BrainView.LEADERBOARD);
  let primaryLabel: string;
  if (isApproveWave) {
    primaryLabel = approveLabels.approvals;
  } else if (isCompleted) {
    primaryLabel = t(locale, "competitions.submissions");
  } else {
    primaryLabel = t(locale, "competitions.leaderboard");
  }
  const showWinnersTab = isApproveWave || firstDecisionDone;
  const winnersLabel = isApproveWave
    ? approveLabels.approved
    : t(locale, "competitions.decisions");

  return children([
    { view: primaryView, label: primaryLabel, active: isPrimaryActive },
    ...(showWinnersTab
      ? [
          {
            view: BrainView.WINNERS,
            label: winnersLabel,
            active: activeView === BrainView.WINNERS,
          },
        ]
      : []),
  ]);
}

function MyStreamWaveTabsLeaderboard({
  wave,
  activeView,
  pendingKey,
  inactiveTone = "emphasized",
  onViewChange,
  registerTabRef,
  renderAfterLeaderboard,
}: MyStreamWaveTabsLeaderboardProps) {
  return (
    <WaveLeaderboardTabOptions wave={wave} activeView={activeView}>
      {(tabs) =>
        tabs.map(({ view, label, active }, index) => (
          <React.Fragment key={view}>
            <TabButton
              type="button"
              ref={(el) => {
                registerTabRef?.(view, el);
              }}
              onClick={() => onViewChange(view)}
              aria-current={active ? "true" : undefined}
              aria-busy={pendingKey === view || undefined}
              className={getTabButtonClassName(active, inactiveTone)}
            >
              <span className={getTabTextClassName({ isActive: active })}>
                {label}
              </span>
            </TabButton>
            {index === 0 && renderAfterLeaderboard}
          </React.Fragment>
        ))
      }
    </WaveLeaderboardTabOptions>
  );
}

export default MyStreamWaveTabsLeaderboard;
