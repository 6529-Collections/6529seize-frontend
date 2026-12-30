"use client";

import { useState, type ComponentProps } from "react";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import type { useWaveConfig } from "@/components/waves/create-wave/hooks/useWaveConfig";
import CreateWaveGroup from "@/components/waves/create-wave/groups/CreateWaveGroup";
import WaveAccessPreview from "@/components/waves/WaveAccessPreview";
import CreateWaveDisplaySettings from "@/components/waves/create-wave/overview/CreateWaveDisplaySettings";
import RankScheduleModeSelector from "@/components/waves/create-wave/overview/type/RankScheduleModeSelector";
import CreateWaveToggle from "@/components/waves/create-wave/utils/CreateWaveToggle";
import CreateWaveDropdown from "@/components/waves/create-wave/utils/CreateWaveDropdown";
import { CreateWaveGroupConfigType } from "@/types/waves.types";
import type { CREATE_WAVE_VALIDATION_ERROR } from "@/helpers/waves/create-wave.validation";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { formatList } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { chainLeftOut } from "./chainDecisionDraft";
import { DecisionNameField } from "./CompetitionDraftEditorLayout";

const EDITOR_INPUT =
  "tw-block tw-min-h-11 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2.5 tw-text-base tw-text-iron-50 hover:tw-border-iron-600 focus:tw-border-primary-400 focus:tw-outline focus:tw-outline-2 focus:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 sm:tw-text-sm";

type WaveConfigController = ReturnType<typeof useWaveConfig>;

/** The anonymous-entries switch; null where entries can't be anonymous. */
interface AnonymitySetting {
  readonly enabled: boolean;
  readonly locked: boolean;
  readonly onChange: (enabled: boolean) => void;
}

/** The decision editor's first step: name, type, description and display. */
export function DraftOverviewStep({
  locale,
  controller,
  errors,
  currentErrors,
  feedbackId,
  typeLocked,
  description,
  onDescriptionChange,
  anonymity,
  lockedRules,
  displaySettingsOpen,
  onDisplaySettingsOpenChange,
}: {
  readonly locale: SupportedLocale;
  readonly controller: WaveConfigController;
  readonly errors: readonly CREATE_WAVE_VALIDATION_ERROR[];
  readonly currentErrors: readonly CREATE_WAVE_VALIDATION_ERROR[];
  readonly feedbackId: string;
  readonly typeLocked: boolean;
  readonly description: string;
  readonly onDescriptionChange: (description: string) => void;
  readonly anonymity: AnonymitySetting | null;
  readonly lockedRules: boolean;
  readonly displaySettingsOpen: boolean;
  readonly onDisplaySettingsOpenChange: (open: boolean) => void;
}) {
  const { config } = controller;
  return (
    <div className="tw-flex tw-flex-col tw-gap-5">
      <DecisionNameField
        locale={locale}
        inputClassName={EDITOR_INPUT}
        errors={errors}
        currentErrors={currentErrors}
        feedbackId={feedbackId}
        value={config.overview.name}
        onChange={(event) =>
          controller.setOverview({
            ...config.overview,
            name: event.target.value,
          })
        }
      />
      <label className="tw-block tw-space-y-2 tw-text-sm tw-font-medium tw-text-iron-300">
        <span>{t(locale, "competitions.description")}</span>
        <textarea
          rows={3}
          className={`${EDITOR_INPUT} tw-resize-y`}
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
        />
      </label>
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-5 tw-text-sm tw-font-medium tw-text-iron-300">
        <span className="tw-min-w-0 tw-break-words">
          {t(locale, "competitions.type")}
        </span>
        <div className="tw-w-[148px] tw-shrink-0 max-[359px]:tw-w-[132px] md:tw-w-[190px]">
          <CreateWaveDropdown
            mobileSheet
            ariaLabel={t(locale, "competitions.type")}
            disabled={typeLocked}
            value={config.overview.type}
            options={[
              {
                value: ApiWaveType.Rank,
                label: t(locale, "competitions.rank"),
              },
              {
                value: ApiWaveType.Approve,
                label: t(locale, "competitions.approve"),
              },
            ]}
            onChange={(type) =>
              controller.setOverview({
                ...config.overview,
                type,
              })
            }
          />
        </div>
      </div>
      {!lockedRules && config.overview.type === ApiWaveType.Rank && (
        <RankScheduleModeSelector
          isCompetition
          ongoingRanking={config.dates.ongoingRanking ?? false}
          onChange={(ongoingRanking) =>
            controller.setDates({ ...config.dates, ongoingRanking })
          }
        />
      )}
      {anonymity && (
        <div className="tw-relative tw-flex tw-items-center tw-justify-between tw-gap-4 [&_label]:tw-static">
          <div>
            <span
              aria-hidden="true"
              className="tw-text-sm tw-font-medium tw-text-iron-200"
            >
              {t(locale, "competitions.anonymousSubmissions")}
            </span>
            <p
              id="competition-anonymity-description"
              className="tw-m-0 tw-mt-1 tw-text-meta tw-leading-5 tw-text-iron-400"
            >
              {t(locale, "competitions.anonymityDescription")}
            </p>
          </div>
          <CreateWaveToggle
            variant="decision"
            label={t(locale, "competitions.anonymousSubmissions")}
            enabled={anonymity.enabled}
            onChange={anonymity.onChange}
            disabled={anonymity.locked}
            describedBy="competition-anonymity-description"
          />
        </div>
      )}
      <div className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-2 [&>section:has(>button[aria-expanded=false])]:tw-border-0 [&>section:has(>button[aria-expanded=false])]:tw-bg-transparent [&>section>button[aria-expanded=false]>svg]:tw-text-iron-400 [&>section>button[aria-expanded=false]]:tw-px-0">
        <CreateWaveDisplaySettings
          isCompetition
          advancedOpen={displaySettingsOpen}
          onAdvancedOpenChange={onDisplaySettingsOpenChange}
          waveType={config.overview.type}
          display={config.display}
          errors={controller.errors}
          onChange={controller.setDisplay}
        />
      </div>
    </div>
  );
}

/**
 * The decision editor's groups step: who can enter and who can vote. On
 * the 6529 Network a new group can't be made here yet, so its create
 * button says so in the picker where it was pressed.
 */
export function DraftGroupsStep({
  locale,
  wave,
  controller,
  onChain,
  onInlineGroupCreate,
}: {
  readonly locale: SupportedLocale;
  readonly wave: ApiWave;
  readonly controller: WaveConfigController;
  readonly onChain: boolean;
  readonly onInlineGroupCreate: ComponentProps<
    typeof CreateWaveGroup
  >["onInlineGroupCreate"];
}) {
  const { config } = controller;
  const [createTried, setCreateTried] =
    useState<CreateWaveGroupConfigType | null>(null);
  return (
    <div className="tw-space-y-6">
      <p className="tw-text-sm tw-text-iron-400">
        {t(locale, "competitions.configHint")}
      </p>
      {onChain && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-400">
          {t(locale, "chainIdentity.waves.decision.groupCreateOff")}
        </p>
      )}
      {[
        CreateWaveGroupConfigType.CAN_DROP,
        CreateWaveGroupConfigType.CAN_VOTE,
      ].map((groupType) => (
        <CreateWaveGroup
          key={groupType}
          waveName={config.overview.name}
          waveType={config.overview.type}
          groupType={groupType}
          groups={config.groups}
          groupsCache={controller.groupsCache}
          chatEnabled={true}
          adminCanDeleteDrops={false}
          setChatEnabled={() => undefined}
          setDropsAdminCanDelete={() => undefined}
          onGroupSelect={(group) => {
            // A group picked: the answer to a create press there goes.
            setCreateTried((tried) => (tried === groupType ? null : tried));
            controller.onGroupSelect({ group, groupType });
          }}
          onCriteriaReplacementChange={() => undefined}
          onGroupResolutionChange={() => undefined}
          onInlineGroupCreate={
            onChain
              ? () => {
                  setCreateTried(groupType);
                  return Promise.resolve(null);
                }
              : onInlineGroupCreate
          }
          showMatchWaveAccess
          onMatchWaveAccess={() => controller.onGroupMatchView(groupType)}
          errorMessage={
            onChain && createTried === groupType
              ? t(locale, "chainIdentity.waves.decision.groupCreateOff")
              : null
          }
        />
      ))}
      <WaveAccessPreview
        waveType={config.overview.type}
        groups={{
          canChat: wave.chat.scope.group?.id ?? null,
          canDrop: config.groups.canDrop,
        }}
        chatEnabled={wave.chat.enabled}
        chatRestricted={wave.chat.scope.group !== null}
      />
    </div>
  );
}

/** A vote credit as the decision editor names it. */
const creditName = (credit: ApiWaveCreditType): string =>
  credit === ApiWaveCreditType.CardSetTdh
    ? "Memes TDH"
    : WAVE_VOTING_LABELS[credit];

/**
 * On the review step of a decision on the 6529 Network: which of `draft`'s
 * settings, saved before its wave moved, are left out because the network
 * doesn't take them yet. Nothing when none are. `credit` is the form's
 * credit now: the draft's own credit is named only while TDH stands in
 * for it.
 */
export function ChainLeftOutNote({
  locale,
  draft,
  credit,
}: {
  readonly locale: SupportedLocale;
  readonly draft: ApiCompetitionDraftInput | undefined;
  readonly credit: ApiWaveCreditType | null;
}) {
  const left = chainLeftOut(draft);
  const settings = [
    left.credit === null || credit !== ApiWaveCreditType.Tdh
      ? null
      : t(locale, "chainIdentity.waves.decision.leftOutCredit", {
          credit: creditName(left.credit),
        }),
    left.anonymous
      ? t(locale, "chainIdentity.waves.decision.leftOutAnonymous")
      : null,
    left.hold ? t(locale, "chainIdentity.waves.decision.leftOutHold") : null,
    left.timeWeighted
      ? t(locale, "chainIdentity.waves.decision.leftOutTimeWeighted")
      : null,
  ].filter((setting) => setting !== null);
  if (settings.length === 0) {
    return null;
  }
  return (
    <p className="tw-m-0 tw-text-sm tw-text-iron-300">
      {t(locale, "chainIdentity.waves.decision.leftOutNote", {
        settings: formatList(locale, settings),
      })}
    </p>
  );
}
