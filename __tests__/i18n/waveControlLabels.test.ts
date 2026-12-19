import { MESSAGE_LOCALES } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";

const labelPairs = [
  ["common.save", "waves.streamControls.rep.saveAccessibleLabel"],
  ["common.save", "waves.streamControls.rep.savingAccessibleLabel"],
  ["common.copy", "waves.discoveryScore.results.copyMarkdownAccessibleLabel"],
  [
    "waves.discoveryScore.results.screenshotButton",
    "waves.discoveryScore.results.downloadScreenshotAccessibleLabel",
  ],
  [
    "waves.composition.curatedSubmission.submitToCuration",
    "waves.composition.curatedSubmission.submittingToCuration",
  ],
  [
    "waves.linkPreview.artBlocks.openOnArtBlocks",
    "waves.linkPreview.artBlocks.openTokenLabel",
  ],
  [
    "waves.linkPreview.artBlocks.viewLive",
    "waves.linkPreview.artBlocks.viewLiveRenderLabel",
  ],
  [
    "waves.linkPreview.tiktok.openOnTikTok",
    "waves.linkPreview.tiktok.openOnTikTokLabel",
  ],
  [
    "waves.resultsPanel.leaderboard.filters",
    "waves.resultsPanel.leaderboard.toggleFilters",
  ],
  [
    "waves.resultsPanel.leaderboard.minPlaceholder",
    "waves.resultsPanel.leaderboard.minimumEthLabel",
  ],
  [
    "waves.resultsPanel.leaderboard.maxPlaceholder",
    "waves.resultsPanel.leaderboard.maximumEthLabel",
  ],
  [
    "waves.artSubmission.upload.change",
    "waves.artSubmission.upload.changeFileLabel",
  ],
  [
    "waves.dropControls.dropActions.boost",
    "waves.dropControls.dropActions.boostLabel",
  ],
  [
    "waves.dropControls.dropActions.removeBoost",
    "waves.dropControls.dropActions.removeBoostLabel",
  ],
] as const satisfies readonly (readonly [MessageKey, MessageKey])[];

it.each(MESSAGE_LOCALES)(
  "includes visible Wave captions in accessible names in %s",
  (locale) => {
    for (const [captionKey, nameKey] of labelPairs) {
      const caption = t(locale, captionKey)
        .normalize("NFC")
        .toLocaleLowerCase(locale);
      const name = t(locale, nameKey)
        .normalize("NFC")
        .toLocaleLowerCase(locale);
      expect(caption.trim()).not.toBe("");
      expect(name).toContain(caption);
    }
  }
);
