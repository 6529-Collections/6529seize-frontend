import {
  objectMessages,
  PLEASE_TRY_AGAIN,
} from "@/i18n/messages/message-groups";

const CREATE_WAVE_DRAFTS_MESSAGES = objectMessages("wave.create.drafts", {
  heading: "Saved Drafts",
  description:
    "Saved on this device as you work. Tap one to pick up where you left off — the wave picture and description aren't kept, everything else is.",
  savedAt: "Saved {timeAgo}",
  untitled: "Untitled wave",
  deleteLabel: 'Delete draft "{name}"',
  newWave: "Create a Wave",
  count: "{count} saved drafts",
} as const);

const WAVE_CREATE_GROUPS_MESSAGES = objectMessages("waves.create.groups", {
  holderNotice:
    "NFT holder access isn’t available for new Network waves yet. A member preview won’t track transfers. Keep your draft if the wave must stay holder-only.",
  searchFailed:
    "Couldn’t load Network groups. Your selection hasn’t changed. Close the search and try again.",
  holderUnavailable:
    "This group requires NFT ownership. The Network can’t verify current holders yet. A saved list or an included identity can’t replace this rule. Keep your access restriction in place.",
  holderUnsupported:
    "This collection can’t be used for Wave access. Only The Memes, Gradients, Meme Lab and NextGen are in scope. Live holder checks aren’t available yet.",
  networkUnavailable:
    "One of these groups isn’t available on the 6529 Network. Choose an existing Network group for each restricted permission.",
  networkPicker:
    "Choose an existing public Network group to limit who can open this wave on 6529.io. You can limit chat separately.",
  networkRead:
    "Only members of the access group can open this wave on 6529.io. Joining the wave doesn’t grant access.",
  networkPost:
    "Anyone can read this wave. Only members of the chat group can start a post.",
  networkParent:
    "Readers also need access to the parent wave. If the parent is restricted, choose an access group for this subwave. Its own group controls access if the site cannot attach it to the parent.",
  networkPublic:
    "The Network publishes the wave name, description, attachments and group rules. Keep confidential information out of this wave.",
  title: "Access",
  description: "Choose who can access, participate in, and manage this wave.",
  viewGroupName: "Who can access this wave",
  adminGroupName: "Admins",
  accessHelper:
    "By default, everyone with access can participate. Only you can administer the wave.",
  customizePermissions: "Customize other permissions",
  selectedGroup: "Selected group",
  currentGroup: "Before editing",
  currentGroupWithName: "Current group: {name}",
  unsavedGroup: "Unsaved group",
  groupSource: "Group source",
  existingGroup: "Existing group",
  newGroup: "New group",
  "dialog.addTitle": "Add group",
  "dialog.changeTitle": "Change group",
  "dialog.addDescription": "Create a new group or choose an existing group.",
  "dialog.changeDescription":
    "Create a new group or choose a different existing group.",
  identities: "Identities",
  addRule: "Add rule",
  "xtdhGrant.change": "Change grant",
  "xtdhGrant.cancelChange": "Cancel change",
  "xtdhGrant.remove": "Remove grant",
  "xtdhGrant.clearFilters": "Clear filters",
  done: "Done",
  enableChat: "Enable chat",
  allowAdminsToDeletePosts: "Allow admins to delete posts",
  defaultGroupName: "Wave Group",
  replaceFailedTitle: "Couldn't change this group.",
  replaceFailedDescription:
    "Nothing changed. Check the group setup and try again.",
  notAppliedYet: "Not applied yet.",
  hideCriteriaAndMembers: "Hide criteria and members",
  hideCriteriaAndMembersTooltip:
    "The criteria and member list are visible to members of this group, but hidden from everyone else.",
  hideCriteriaAndMembersInfoLabel: "About criteria and member visibility",
  "editAccess.title": "Edit {groupLabel} access",
  "editAccess.triggerLabel": "Edit {groupLabel} access",
  "editAccess.chatLabel": "Chat",
  "editAccess.description":
    "The current criteria are prefilled. Saving creates a new group and changes only {groupLabel} access.",
  "editAccess.validationDescription":
    "Everyone with chat or admin access must also be able to view the wave.",
  "editAccess.loading": "Loading current criteria…",
  "editAccess.loadErrorTitle": "Couldn't load the current criteria.",
  "editAccess.loadErrorDescription":
    "Nothing has been changed. Try loading the group again.",
  "editAccess.retry": "Try again",
  "editAccess.makePublic": "Make wave public",
  "editAccess.makePublicDescription":
    "Remove the Visibility restriction so everyone can access this wave.",
  "editAccess.useVisibility": "Use visibility criteria",
  "editAccess.useVisibilityDescription":
    "Set {groupLabel} access to the same criteria as Visibility.",
  "editAccess.useVisibilityPublicDescription":
    "Visibility is public. Set {groupLabel} access to public too.",
  "editAccess.makePublicConfirmTitle": "Make wave public?",
  "editAccess.makePublicConfirmMessage":
    "Everyone will be able to find and view this wave. Only Visibility access will change.",
  "editAccess.useVisibilityConfirmTitle": "Use visibility criteria?",
  "editAccess.useVisibilityConfirmMessage":
    "{groupLabel} access will use the same group as Visibility. Only this access setting will change.",
  "editAccess.useVisibilityPublicConfirmMessage":
    "Visibility is public, so {groupLabel} access will become public too. Only this access setting will change.",
  "editAccess.useAdmins": "Use admin group",
  "editAccess.useAdminsDescription":
    "Limit new chat posts to members of {name}. Use a browser wallet on 6529.io to sign this change.",
  "editAccess.useAdminsChanged":
    "The wave’s groups or reply settings changed. Close this review and check Chat access again.",
  "editAccess.useAdminsConfirmTitle": "Use the admin group for chat?",
  "editAccess.useAdminsConfirm":
    "Only members of {name} who can see this wave can start chat posts. You need membership too. Visibility, replies and admin rights stay the same. Review the Network fee before signing.",
  "editAccess.useAdminsOpenConfirm":
    "Only members of {name} who can see this wave can start chat posts. You need membership too. Everyone who can view it can still reply. Visibility and admin rights stay the same. Review the Network fee before signing.",
  "editAccess.confirmMakePublic": "Make public",
  "editAccess.confirmUseVisibility": "Use visibility criteria",
  "actions.editCriteria": "Edit criteria",
  "actions.edit": "Edit",
  "actions.matchWaveAccess": "Match wave access",
  "actions.chooseGroup": "Choose group",
  "draft.notReadyTitle": "Not ready yet.",
  "draft.notReadyDescription":
    "Finish the missing group rules before you create this group.",
  "draft.createTitle": "Create this new group",
  "draft.discard": "Discard draft",
  "draft.creating": "Creating group...",
  "draft.saving": "Saving...",
  "draft.createAndUse": "Create and use new group",
  "draft.saveChanges": "Save changes",
  "draft.saveModeLabel": "How to save",
  "draft.saveAsNew": "Save as a new group",
  "draft.saveAsNewDescription":
    "This wave uses the new group. Other waves that use this group keep it as it is.",
  "draft.replaceEverywhere": "Change this group everywhere it's used",
  "draft.replaceEverywhereDescription":
    "Every wave that uses this group follows the change, including waves other people run.",
  "draft.replaceUnchanged":
    "Change the criteria or members to save the group here.",
  "draft.networkHidden":
    "A group on the 6529 Network shows its criteria and members. Turn off hiding to save the group.",
  "draft.afterEditing": "After editing",
  "rules.configured": "Configured",
  "rules.networkCantHold":
    "A group on the 6529 Network can't hold this yet. Remove it to save the group.",
  "validation.checking": "Checking group access…",
  "validation.unavailableTitle": "Couldn't verify group access.",
  "validation.unavailable":
    "Group access could not be verified. Try again before continuing.",
  "validation.outsideView":
    'The "{groupName}" group includes people who are not in "{viewGroupName}".',
  "validation.invalidTitle": "Some access groups need attention.",
  "validation.invalidDescription":
    "Every Drop, Vote, Chat, and Admins group member must also belong to the Visibility group.",
  criteriaLabel: "Group criteria",
  "inlineIdentities.loadingProfiles": "Loading profiles…",
  "inlineIdentities.profileError":
    "Some profiles could not be loaded. You can still edit their wallets.",
  "inlineIdentities.retryProfiles": "Retry profile lookup",
  "inlineIdentities.walletLabel": "Wallet {wallet}",
  "inlineIdentities.removeWallet": "Remove {name}, wallet {wallet}",
  "inlineIdentities.page": "Wallets {start}–{end} of {total}",
  "inlineIdentities.previous": "Previous wallets",
  "inlineIdentities.next": "Next wallets",
  "inlineIdentities.modeLabel": "Identity treatment",
  "inlineIdentities.included.label": "Included",
  "inlineIdentities.included.searchLabel": "Find an identity to include",
  "inlineIdentities.included.searchPlaceholder":
    "Search identities to include...",
  "inlineIdentities.included.emptyHelper":
    "No identities are explicitly included.",
  "inlineIdentities.excluded.label": "Excluded",
  "inlineIdentities.excluded.searchLabel": "Find an identity to exclude",
  "inlineIdentities.excluded.searchPlaceholder":
    "Search identities to exclude...",
  "inlineIdentities.excluded.emptyHelper":
    "No identities are explicitly excluded.",
  "inlineIdentities.includeMe": "Include me",
  "inlineIdentities.sources.emma.title": "EMMA",
  "inlineIdentities.sources.emma.description":
    "Add every wallet from one of your EMMA allowlists.",
  "inlineIdentities.sources.emma.searchLabel": "Search allowlists",
  "inlineIdentities.sources.emma.searchLoading": "Loading allowlists...",
  "inlineIdentities.sources.emma.searchEmpty": "No allowlists found",
  "inlineIdentities.sources.emma.empty": "No allowlist added.",
  "inlineIdentities.sources.emma.loading": "Adding allowlist identities...",
  "inlineIdentities.sources.emma.load": "Load allowlist",
  "inlineIdentities.sources.emma.error":
    "Couldn't load this allowlist. Try again.",
  "inlineIdentities.sources.emma.authenticationRequired":
    "Connect your wallet to load this allowlist.",
  "inlineIdentities.sources.emma.remove": "Remove EMMA allowlist",
  "inlineIdentities.sources.csv.title": "CSV file",
  "inlineIdentities.sources.csv.description":
    "Import Ethereum wallets from a CSV file.",
  "inlineIdentities.sources.csv.dropLabel":
    "Drop a CSV file here, or choose a file",
  "inlineIdentities.sources.csv.includeInputLabel":
    "Choose a CSV file of identities to include",
  "inlineIdentities.sources.csv.excludeInputLabel":
    "Choose a CSV file of identities to exclude",
  "inlineIdentities.sources.csv.invalidFile": "Choose a CSV file.",
  "inlineIdentities.sources.csv.readError":
    "Couldn't read this file. Try another CSV file.",
  "inlineIdentities.sources.csv.noWallets":
    "No valid Ethereum wallet addresses were found.",
  "inlineIdentities.sources.csv.empty": "No CSV file added.",
  "inlineIdentities.sources.csv.remove": "Remove CSV file",
  "inlineIdentities.sources.count.one": "{count} identity added",
  "inlineIdentities.sources.count.other": "{count} identities added",
  "inlineIdentities.sources.total.included.one":
    "{count} unique identity included",
  "inlineIdentities.sources.total.included.other":
    "{count} unique identities included",
  "inlineIdentities.sources.total.excluded.one":
    "{count} unique identity excluded",
  "inlineIdentities.sources.total.excluded.other":
    "{count} unique identities excluded",
  "inlineIdentities.sources.includeLimit":
    "A group can include at most {limit} identities.",
  "inlineIdentities.sources.excludeLimit":
    "A group can exclude at most {limit} identities.",
  "inlineIdentities.sources.retry": "Try again",
  "inlineIdentities.creatorExcludedWarning":
    "Warning: You are not included in this group. If it controls who can view the wave, you may not be able to access the wave after creating it.",
  "members.currentCount.one": "{count} user",
  "members.currentCount.few": "{count} users",
  "members.currentCount.other": "{count} users",
  "members.countLoading": "Checking current audience…",
  "members.countUnavailable": "Current audience unavailable",
  "members.view": "View members",
  "members.previewDraft": "Preview matches",
  "members.dynamicDescription":
    "This is a live preview based on current profile, reputation, and ownership data. Membership can change over time.",
  "members.criteriaSummary": "Why these identities qualify",
  "members.criteriaUnavailable":
    "Group criteria aren't available, but you can still inspect the current members below.",
  "members.searchLabel": "Find an identity",
  "members.searchPlaceholder": "Search by handle or wallet",
  "members.clearSearch": "Clear identity search",
  "members.loadingStatus": "Loading current members",
  "members.empty": "No identities currently match this group.",
  "members.searchEmpty": "No matching identities found.",
  "members.errorTitle": "Couldn't load current members.",
  "members.errorDescription": "Check your connection and try again.",
  "members.retry": "Try again",
  "members.listLabel": "Current group members",
  "members.openProfile": "Open {identity}'s profile in a new tab",
  "members.noCriteria": "No criteria selected",
  "members.criteria.loading": "Loading group criteria…",
  "members.criteria.unavailable": "Group criteria unavailable",
  "members.criteria.metric.tdh": "TDH",
  "members.criteria.metric.xtdh": "xTDH",
  "members.criteria.metric.tdhAndXtdh": "TDH + xTDH",
  "members.criteria.metric.rep": "REP",
  "members.criteria.metric.nic": "NIC",
  "members.criteria.metric.level": "Level",
  "members.criteria.range.atMost": "{metric} at most {max}",
  "members.criteria.range.atLeast": "{metric} at least {min}",
  "members.criteria.range.between": "{metric} between {min} and {max}",
  "members.criteria.identityRange.atMost":
    "{metric} {direction} {identity} at most {max}",
  "members.criteria.identityRange.atLeast":
    "{metric} {direction} {identity} at least {min}",
  "members.criteria.identityRange.between":
    "{metric} {direction} {identity} between {min} and {max}",
  "members.criteria.identity": "{metric} {direction} {identity}",
  "members.criteria.categoryRange.atMost":
    "{metric} in {category} at most {max}",
  "members.criteria.categoryRange.atLeast":
    "{metric} in {category} at least {min}",
  "members.criteria.categoryRange.between":
    "{metric} in {category} between {min} and {max}",
  "members.criteria.category": "{metric} in {category}",
  "members.criteria.categoryIdentityRange.atMost":
    "{metric} in {category} {direction} {identity} at most {max}",
  "members.criteria.categoryIdentityRange.atLeast":
    "{metric} in {category} {direction} {identity} at least {min}",
  "members.criteria.categoryIdentityRange.between":
    "{metric} in {category} {direction} {identity} between {min} and {max}",
  "members.criteria.categoryIdentity":
    "{metric} in {category} {direction} {identity}",
  "members.criteria.from": "from",
  "members.criteria.to": "to",
  "members.criteria.included.one": "{count} explicitly included user",
  "members.criteria.included.other": "{count} explicitly included users",
  "members.criteria.excluded.one": "{count} explicitly excluded user",
  "members.criteria.excluded.other": "{count} explicitly excluded users",
  "members.criteria.grant": "xTDH grant {grantId}",
  "members.criteria.grant.collection": "xTDH grant for {collectionName}",
  "members.criteria.grant.selected": "Selected xTDH grant",
  "restore.loading": "Restoring the selected group…",
  "restore.error":
    "This selected group could not be loaded. Retry, replace its criteria, or choose another group before continuing.",
  "restore.retry": "Retry group",
  "error.missingWallet.title": "Add a primary wallet first.",
  "error.missingWallet.description":
    "A primary wallet is required to create this wave's admin group.",
  "error.createAdmin.title": "Couldn't create the admin group.",
  "error.createAdmin.description":
    "Choose an existing admin group, or try again.",
  "error.publishAdmin.title": "Couldn't make the admin group visible.",
  "error.publishAdmin.description":
    "Choose an existing admin group, or try again later.",
  "error.fallbackDetails": "The group service did not complete the request.",
} as const);

const WAVE_CREATE_DATES_MESSAGES = objectMessages("waves.create.dates", {
  title: "Schedule",
  description:
    "Review when this wave opens, voting begins, and winners are announced.",
  "approve.noEndSummary": "Starts {start}. No end date.",
  "approve.endSummary": "Starts {start}. Ends {end}.",
  "approve.advancedSummary": "Wave end",
  "approve.endInfoLabel": "About wave end",
  "approve.start.title": "Wave Start",
  "approve.start.tooltip":
    "Choose when the approve wave opens. Approvals and submissions start at the same moment.",
  "approve.start.infoLabel": "About wave start",
  "approve.start.description":
    "This is when the approve wave opens for submissions and approvals.",
  "approve.start.summaryLabel": "Wave Starts",
  "approve.end.title": "Wave End",
  "approve.end.tooltip":
    "Choose when the approve wave closes. Leave it blank to keep the wave open until max winners is reached, or indefinitely if max winners is blank.",
  "approve.end.description": "Optional. Leave blank for no end date.",
  "approve.end.summaryLabel": "Wave Ends",
  "approve.end.noEndDate": "No end date",
  "approve.end.clearAriaLabel": "Clear end date",
  "approve.end.error": "Wave end must be after wave start.",
  "approve.end.dateLabel": "Select End Date:",
  "approve.end.timeLabel": "Select End Time:",
  "approve.end.disabledTimeGuidance":
    "Pick an end date first. The earliest allowed end time is {earliest}.",
  "rank.ongoingSummary":
    "Submissions start {submission}. Voting starts {voting}. Ranking stays open.",
  "rank.scheduledSummary":
    "Submissions start {submission}. Voting starts {voting}. First winners: {announcement}.",
  "rank.advancedSummary": "Winner schedule",
  "rank.timeline.title": "Opening dates",
  "rank.timeline.submissionLabel": "Submissions Open",
  "rank.timeline.votingLabel": "Voting Opens",
  "rank.timeline.submissionDescription":
    "Creators begin submitting work to your wave",
  "rank.timeline.votingDescription":
    "Community voting on wave submissions begins",
  "rank.announcements.title": "Winners Announcements",
  "rank.announcements.summaryLabel": "Winners",
  "rank.announcements.summarySingular": "{count} announcement",
  "rank.announcements.summaryPlural": "{count} announcements",
  "rank.announcements.recurringBadge": "Recurring",
  "rank.announcements.futureError":
    "First winners announcement and wave end must be in the future.",
  "rank.announcements.endBeforeVotingError":
    "Last winners announcement cannot be before voting begins. Move voting start earlier or move winner announcements later.",
  "rank.announcements.firstBeforeVotingError":
    "First winners announcement cannot be before voting begins. Move voting start earlier or move first winners announcement later.",
  "rank.announcements.description":
    "{emphasis} for showcasing selected creators. Set your first date, then add more if needed.",
  "rank.announcements.descriptionEmphasis": "Winner announcements",
  "rank.announcements.fixedEndNote":
    "With a fixed schedule, the last announcement marks your wave's end date.",
  "rank.announcements.examples":
    "Examples: Weekly, monthly, or quarterly announcements.",
  "rank.recurring.title": "Repeating Announcement Cycles",
  "rank.recurring.description":
    "Repeat this pattern until an optional end date",
  "rank.recurring.switchLabel": "Enable recurring cycles",
  "rank.recurring.enabledTitle": "Recurring cycles enabled.",
  "rank.recurring.enabledDescription":
    "Announcements will repeat until an optional end date, or keep going with no end date.",
  "rank.additional.title": "Additional Announcements",
  "rank.additional.timelineLabel": "Timeline:",
  "rank.additional.timelineDescription":
    "Define when winners will be selected throughout your wave.",
  "rank.additional.firstTitle": "First Winners Announcement",
  "rank.additional.announcementTitle": "Winners Announcement #{number}",
  "rank.additional.removeAriaLabel": "Remove announcement #{number}",
  "rank.additional.scheduleTitle": "Schedule Next Winners Announcement",
  "rank.additional.scheduleDescription": "Set time between announcements",
  "rank.additional.timeValueAriaLabel": "Time value",
  "rank.additional.addButton": "Add to Timeline",
  "rank.additional.previewLabel": "Preview:",
  "rank.additional.previewNext": "Next announcement #{number} on {date}",
  "rank.additional.previewFirst": "First additional announcement on {date}",
  "rank.additional.intervalWeeks": "{count}w",
  "rank.additional.intervalDays": "{count}d",
  "rank.additional.intervalHours": "{count}h",
  "rank.additional.intervalMinutes": "{count}m",
  "rank.end.collapsedLabel": "Wave End Date",
  "rank.end.noEndDate": "No end date",
  "rank.end.optionalTitle": "Optional Wave End Date",
  "rank.end.setTitle": "Set Optional End Date",
  "rank.end.description": "Leave blank for no end date.",
  "rank.end.summaryLabel": "Wave Ends",
  "rank.end.clearAriaLabel": "Clear end date",
  "rank.end.futureError": "Wave end date must be in the future.",
  "rank.end.beforeVotingError": "Wave end date cannot be before voting begins.",
  "rank.end.dateLabel": "Select Official End Date:",
  "rank.end.timeLabel": "Select Time:",
  "rank.end.disabledTimeGuidance":
    "Pick an end date first. Recurring announcements currently have no end date.",
  "rank.end.lastAnnouncementLabel": "Last winner announcement will be at:",
  "rank.end.aboutRecurringTitle": "About Recurring Winners",
  "rank.end.aboutFixedTitle": "About Wave End Date",
  "rank.end.recurringDescription":
    "In recurring mode, your wave continues announcing winners in regular intervals until an optional end date.",
  "rank.end.recurringOpenEndedDescription":
    "Leave the end date blank to keep recurring announcements open-ended.",
  "rank.end.fixedDescription":
    "Your wave will end immediately after the final winner announcement.",
  "rank.end.totalAnnouncementsLabel": "Total winner announcements:",
} as const);

const WAVE_CREATE_ACTIONS_MESSAGES = objectMessages("waves.create.actions", {
  backToCriteria: "Back to criteria",
  cancel: "Cancel",
  complete: "Complete",
  create: "Create",
  createMenuHeader: "Create",
  curation: "Curation",
  curationDescription: "Collect drops in a custom view",
  subwaveDescription: "Start a separate space within this wave",
  next: "Next",
  newCuration: "New curation",
  newSubwave: "New subwave",
  openCreateMenu: "Open create menu",
  previous: "Previous",
  save: "Save",
} as const);

const WAVE_CREATE_DIALOG_MESSAGES = objectMessages("waves.create.dialog", {
  discardTitle: "Discard your changes?",
  discardMessage:
    "Unsaved changes will be lost. Existing saved drafts will remain.",
  discardConfirm: "Discard changes",
  keepEditing: "Keep editing",
  subwaveOfTitle: 'Create subwave of "{parentWaveName}"',
  profileRequiredConfirm: "Go to Identity",
  profileRequiredDescription: "Set up your profile before creating a Wave.",
  profileRequiredTitle: "Create your profile first",
  subwaveTitle: "Create subwave",
  waveTitle: "Create Wave",
} as const);

const WAVE_CREATE_ADVANCED_MESSAGES = objectMessages("waves.create.advanced", {
  title: "Advanced settings",
  customized: "Customized",
  needsAttention: "Needs attention",
  errorSummary: "Review the highlighted settings before continuing.",
} as const);

const WAVE_CREATE_OVERVIEW_MESSAGES = objectMessages("waves.create.overview", {
  typeRequired: "Please choose a wave type to continue.",
  subwaveTypeRequired: "Please choose a subwave type to continue.",
  type: "Wave Type",
  subwaveType: "Subwave Type",
  subwavePicture: "Subwave Profile Picture",
  subwaveName: "Subwave Name",
  title: "Create Wave",
  name: "Wave Name",
  picture: "Wave Profile Picture",
  advancedTitle: "Appearance and labels",
  displaySettings: "Display settings",
} as const);

const WAVE_CREATE_RANK_MODE_MESSAGES = objectMessages(
  "waves.create.rank.mode",
  {
    legend: "Ranking mode",
    "announceWinners.title": "Announce Winners",
    "announceWinners.description":
      "Winners are announced on a schedule you'll set on the Schedule step — a fixed timeline that ends the wave, or repeating cycles.",
    "perpetualRanking.title": "Perpetual Ranking",
    "perpetualRanking.description":
      "Rankings update continuously with no winners and no end date — a live, always-on leaderboard.",
  } as const
);

const WAVE_CREATE_DROPS_MESSAGES = objectMessages("waves.create.drops", {
  title: "Drops",
  description: "Choose what participants can submit to this wave.",
  requirementsTitle: "Submission requirements",
  requiredTypesLegend: "Required Types",
  "requiredType.none": "None",
  "requiredType.image": "Image",
  "requiredType.audio": "Audio",
  "requiredType.video": "Video",
  "advanced.defaultSummary": "No additional submission requirements.",
  "advanced.customSummary": "Submission requirements customized.",
  "maxSimultaneousSubmissions.label": "Max simultaneous submissions",
  "maxSimultaneousSubmissions.description":
    "Maximum number of simultaneous submissions per participant. Optional. Unlimited if left blank.",
  identityDuplicatesRequireWinners:
    "Perpetual ranking waves never announce winners, so identities can't be resubmitted “after a win”. Choose a different re-submission rule.",
} as const);

const WAVE_CREATE_OUTCOMES_MESSAGES = objectMessages("waves.create.outcomes", {
  title: "Outcomes",
  rankAdvancedSummary: "Outcome visibility",
  approveAdvancedSummary: "Winner limits",
  chooseType: "Choose outcome type",
  addOutcome: "Add outcome",
  optionalDescription:
    "Optionally describe what winners receive or what happens after approval. The organizer fulfills these outcomes manually. A scheduled Rank decision without outcomes selects one winner.",
  showOutcomes: "Show outcomes menu section",
  showOutcomesDescription:
    "Shows the Outcomes tab and reward details on leaderboard and winner cards. Rewards still apply when hidden.",
  nicPositiveError: "NIC must be a positive number",
  repPositiveError: "Rep must be a positive number",
  "perpetual.title": "Outcome is leaderboard position",
  "perpetual.description":
    "This wave ranks continuously — no winners are announced and the wave never ends, so there are no outcome awards to configure or show. The live leaderboard is the outcome.",
  "empty.title": "No outcomes added",
  "empty.description":
    "Continue without an outcome, or add a reward or action that the organizer will fulfill.",
  "warning.unlimited.title": "Warning: Unlimited Awards",
  "warning.unlimited.description":
    "You have not set a maximum number of winners for this challenge. Everyone who meets the threshold will be awarded.",
  "warning.indefinite.title": "Warning: Challenge Will Run Indefinitely",
  "warning.indefinite.description":
    "You have not set an end date or a maximum number of winners for this challenge. It will run indefinitely, and everyone who meets the threshold will be awarded.",
} as const);

const WAVE_CREATE_RULES_MESSAGES = objectMessages("waves.create.rules", {
  title: "Guidelines",
  advancedSummary: "Wave guidelines and acceptance",
  chatAdvancedSummary: "Wave guidelines",
  guidelinesFieldLabel: "Chat guidelines",
  guidelinesDescription:
    "These guidelines will be shown to user when they send their first chat message",
  guidelinesPlaceholder: "Add chat guidelines...",
  guidelinesSettingsLabel: "Guidelines",
  guidelinesSettingsEditLabel: "Edit guidelines",
  guidelinesSettingsAdded: "Added",
  guidelinesSettingsNone: "None",
  guidelinesAuthError:
    "Couldn't authenticate. Reconnect your wallet and try again.",
  guidelinesSaveError: "Couldn't save these guidelines. Please try again.",
  guidelinesSaveErrorTitle: "Couldn't save these guidelines.",
  guidelinesSaveErrorDescription: PLEASE_TRY_AGAIN,
  acceptanceTitle: "Rules that require acceptance",
  acceptanceDescription:
    "Participants must accept these rules and sign with their wallet before submitting.",
  acceptancePlaceholder:
    "Enter rules participants must accept before submitting...",
  acceptanceHelper: "Leave empty if no rules require signing.",
  acceptanceCharacterCount: "Characters: {count}",
} as const);

const WAVE_CREATE_VOTING_MESSAGES = objectMessages("waves.create.voting", {
  title: "How Drops are Voted",
  ratingTitle: "How Drops are Rated",
  creditsLocked:
    "This decision already has votes, so its voting credit, scope and negative-vote settings can no longer change.",
  rankAdvancedSummary: "Vote limits and behavior",
  approveAdvancedSummary: "Vote limits, behavior, and timing",
  "timeUnit.minutes": "Minutes",
  "timeUnit.hours": "Hours",
  "averaging.label": "Averaging Interval",
  "averaging.description":
    "The time period over which votes are averaged. Must be between {minMinutes} minutes and {maxHours} hours. Longer intervals are more resistant to manipulation.",
  "averaging.unitAriaLabel": "Averaging interval time unit",
  "scope.legend": "Voting power scope",
  "scope.wave.label": "Whole wave",
  "scope.wave.description":
    "Each identity has one voting budget across the wave.",
  "scope.drop.label": "Each drop",
  "scope.drop.description": "Voting power applies separately to every drop.",
  "negative.title": "Allow Negative Votes",
  "negative.enabledDescription":
    "Users can submit negative votes for drops. This allows for more nuanced voting but may lead to more contentious results.",
  "negative.disabledDescription":
    "Only positive votes are allowed. This encourages constructive voting and simplifies the voting dynamics.",
  "negative.enabledLockedDescription":
    "Users can submit negative votes for drops. This allows for more nuanced voting but may lead to more contentious results. This setting cannot be changed.",
  "negative.disabledLockedDescription":
    "Only positive votes are allowed. This encourages constructive voting and simplifies the voting dynamics. This setting cannot be changed.",
  "timeWeighted.title": "Time-Weighted Voting",
  "timeWeighted.description":
    "Protects against last-minute vote manipulation by using a time-averaged vote count instead of the final tally. When enabled, votes are weighted based on when they were cast, making it harder to manipulate results at the end of voting.",
  "approvalHold.legend": "Approval hold",
  "approvalHold.none.label": "No hold",
  "approvalHold.none.description":
    "Approve as soon as the score reaches the threshold.",
  "approvalHold.required.label": "Require hold time",
  "approvalHold.required.description":
    "Require the score to stay at or above the threshold.",
} as const);

const WAVE_CREATE_DROPDOWN_MESSAGES = objectMessages("waves.create.dropdown", {
  currentValue: "Current value: {value}",
} as const);

const WAVE_CREATE_REVIEW_MESSAGES = objectMessages("waves.create.review", {
  title: "Overview",
  description:
    "Review your wave before creating it. Use Previous or the completed steps to make changes.",
  submit: "Confirm and create",
  uploadsPending: "Wait for image uploads to finish.",
  setup: "Setup",
  name: "Name",
  parent: "Parent wave",
  picture: "Wave profile picture",
  manual: "Manual",
  outcomeType: "Outcome type",
  reward: "Reward",
  category: "Category",
  total: "Total",
  winner: "Winner {position}",
  perApprovedDrop: "Per approved drop",
  outcome: "Outcome {number}",
} as const);

const WAVE_CREATE_PROGRESS_MESSAGES = objectMessages("waves.create.progress", {
  step: "Step {current} of {total}",
  label: "Wave setup progress",
} as const);

const WAVE_CREATE_DESCRIPTION_MESSAGES = objectMessages(
  "waves.create.description",
  {
    title: "Description",
    description:
      "Give a good description of your wave so participants know what you expect in this wave. More information, including any content moderation parameters, is better than less.",
    missingProfile:
      "A profile handle is required to create a wave. Set up your profile, then come back to finish this step.",
    placeholder: "Describe your wave",
  } as const
);

/** Creating a wave. */
export const WAVE_CREATE_MESSAGES = {
  ...CREATE_WAVE_DRAFTS_MESSAGES,
  ...WAVE_CREATE_GROUPS_MESSAGES,
  ...WAVE_CREATE_DATES_MESSAGES,
  ...WAVE_CREATE_ACTIONS_MESSAGES,
  ...WAVE_CREATE_DIALOG_MESSAGES,
  ...WAVE_CREATE_ADVANCED_MESSAGES,
  ...WAVE_CREATE_OVERVIEW_MESSAGES,
  ...WAVE_CREATE_RANK_MODE_MESSAGES,
  ...WAVE_CREATE_DROPS_MESSAGES,
  ...WAVE_CREATE_OUTCOMES_MESSAGES,
  ...WAVE_CREATE_RULES_MESSAGES,
  ...WAVE_CREATE_VOTING_MESSAGES,
  ...WAVE_CREATE_DROPDOWN_MESSAGES,
  ...WAVE_CREATE_REVIEW_MESSAGES,
  ...WAVE_CREATE_PROGRESS_MESSAGES,
  ...WAVE_CREATE_DESCRIPTION_MESSAGES,
} as const;
