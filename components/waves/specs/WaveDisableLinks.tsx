"use client";
import "@/i18n/namespaces/wave-link-previews";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/waves-right-panel";
import { t } from "@/i18n/messages";
import { WaveInformationPanelContext } from "@/components/brain/mobile/WaveInformationPanelContext";
import WaveSettingSwitch from "./WaveSettingSwitch";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useCallback, useContext, useState } from "react";
import WaveDisableLinksEditorForm from "./WaveDisableLinksEditorForm";
import WaveSettingRow from "./WaveSettingRow";
import { useWaveSettingUpdater } from "./useWaveSettingUpdater";

interface WaveDisableLinksProps {
  readonly wave: ApiWave;
  readonly display?: "configuration" | "settings" | undefined;
}

export default function WaveDisableLinks({
  wave,
  display = "settings",
}: WaveDisableLinksProps) {
  const locale = useBrowserLocale();

  const phoneDetails =
    useContext(WaveInformationPanelContext)?.isPhone === true;
  const { canEdit, mutating, saveChatUpdate } = useWaveSettingUpdater(wave);
  const linksDisabled = wave.chat.links_disabled === true;
  let valueLabel = linksDisabled ? "On" : "Off";
  if (display === "configuration") {
    valueLabel = t(
      locale,
      linksDisabled
        ? "waves.sidebar.rightPanel.configuration.chat.links.disabled"
        : "waves.sidebar.rightPanel.configuration.chat.links.allowed"
    );
  }
  const [draftLinksDisabled, setDraftLinksDisabled] = useState(linksDisabled);

  const resetEditor = useCallback(() => {
    setDraftLinksDisabled(linksDisabled);
  }, [linksDisabled]);

  const handleSave = (closeEditor: () => void) => {
    saveChatUpdate(closeEditor, (chat) => ({
      ...chat,
      links_disabled: draftLinksDisabled,
    }));
  };

  const renderEditor = ({
    closeEditor,
  }: {
    readonly closeEditor: () => void;
  }) => (
    <WaveDisableLinksEditorForm
      checked={draftLinksDisabled}
      disabled={mutating}
      onCancel={closeEditor}
      onCheckedChange={setDraftLinksDisabled}
      onSave={() => handleSave(closeEditor)}
    />
  );

  if (phoneDetails && display === "configuration")
    return (
      <WaveSettingSwitch
        label={t(
          locale,
          "waves.sidebar.rightPanel.configuration.chat.links.label"
        )}
        checked={!linksDisabled}
        disabled={mutating || !canEdit}
        onChange={(allowed) =>
          saveChatUpdate(
            () => {},
            (chat) => ({ ...chat, links_disabled: !allowed })
          )
        }
      />
    );

  return (
    <WaveSettingRow
      canEdit={canEdit}
      editIcon={display === "configuration" ? "gear" : "pencil"}
      editLabel={
        display === "configuration"
          ? t(locale, "waves.sidebar.rightPanel.configuration.chat.links.edit")
          : t(locale, "waveLinkPreviews.editDisableLinks")
      }
      label={
        display === "configuration"
          ? t(locale, "waves.sidebar.rightPanel.configuration.chat.links.label")
          : t(locale, "waveLinkPreviews.actionDisableLinks")
      }
      onOpen={resetEditor}
      renderEditor={renderEditor}
      valueLabel={valueLabel}
    />
  );
}
