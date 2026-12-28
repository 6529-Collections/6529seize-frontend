import {
  namespaceMessages,
  objectMessages,
  PLEASE_TRY_AGAIN,
} from "@/i18n/messages/message-groups";

const WAVE_NAVIGATION_MESSAGES = objectMessages("wave.navigation", {
  chat: "Chat",
  "unreadMessages.one": "{count} unread message",
  "unreadMessages.few": "{count} unread messages",
  "unreadMessages.other": "{count} unread messages",
  sales: "Sales",
  myStream: "My Stream",
  polls: "Polls",
  loadingSection: "Loading section…",
  about: "About",
  waveSections: "Wave sections",
  more: "More",
  appSections: "App sections",
  loadingSections: "Loading wave sections",
  fallbackCuration: "Curation",
  myVotes: "My Votes",
  outcome: "Outcome",
  faq: "FAQ",
} as const);

const WAVE_SCORE_NAVIGATION_MESSAGES = objectMessages("waveScore.navigation", {
  "back.wave": "Back to wave",
  "back.previous": "Back to previous page",
  "back.about": "Back to About",
  breadcrumb: "About / Network & Reputation / Wave Score",
  description:
    "This Network page explains the score shown on waves across discovery, the sidebar, home, and wave pages. Find it in About under Network & Reputation whenever you want the formula or a live wave calculation.",
} as const);

const WAVE_LEADERBOARD_MESSAGES = objectMessages("waves.leaderboard", {
  "voteSummary.total": "{creditType} total",
  "voteSummary.yourVote": "Your vote: {vote}",
  listLabel: "Leaderboard drops",
  loadingEarlier: "Loading earlier drops",
  previousLoadError:
    "Earlier drops could not be loaded. Use the retry button to try again.",
  retryEarlier: "Retry loading earlier drops",
  loadingMore: "Loading more drops",
  nextLoadError:
    "More drops could not be loaded. Use the retry button to try again.",
  retryMore: "Retry loading more drops",
  loadMore: "Load more drops",
  loadingMoreButton: "Loading more…",
  "grid.untitled": "Untitled drop",
  "grid.readFull": "Read full",
  "grid.open": "Open",
  "grid.openNamed": "Open {title}",
  "grid.authorProfile": "View {author}'s profile",
  "grid.voters.one": "{count} voter",
  "grid.voters.other": "{count} voters",
  "podium.place.first": "1st",
  "podium.place.second": "2nd",
  "podium.place.third": "3rd",
  "podium.open.first": "Open 1st {name}",
  "podium.open.second": "Open 2nd {name}",
  "podium.open.third": "Open 3rd {name}",
  "podium.avatar": "{name} avatar",
  "podium.selfNominated": "self-nominated",
  "podium.nominatedBy": "nominated by {nominator}",
  "podium.outcome": "Outcome",
  "podium.empty.title": "No Winners to Display",
  "podium.empty.description": "This wave ended without any submissions",
  "grid.you": "You",
  "grid.votesNow": "Votes now",
  "grid.status.approved": "Approved",
  "grid.status.approvingIn": "Approving in {time}",
  "grid.status.reachedThreshold": "Reached threshold",
  "grid.status.closed": "Closed",
  "grid.status.needs": "Needs {amount}",
  "grid.voteSummary.approval":
    "Reached {reached} of {required} {unit}. Status: {status}.",
  "grid.voteSummary.approvalWithRealtime":
    "Reached {reached} of {required} {unit}. Votes now: {votesNow} {unit}. Status: {status}.",
  "grid.voteSummary.standard":
    "Current vote: {current} {unit}. Projected: {projected} {unit}.",
  "timeline.toggle": "Toggle results timeline",
  "timeline.decisionTimeline": "Results timeline",
  "timeline.announcementHistory": "Announcement history",
  "timeline.paused": "Paused",
  "timeline.nextDecisionAfter": "Next result after {date}",
  "timeline.noDecisionScheduled": "No result scheduled",
  "timeline.noUpcomingEvents": "No upcoming events",
  "timeline.nextWinner": "Next winner",
  "timeline.nextWinnerIn": "Next winner in {countdown}",
  "timeline.unit.day.one": "{count} day",
  "timeline.unit.day.other": "{count} days",
  "timeline.unit.hour.one": "{count} hour",
  "timeline.unit.hour.other": "{count} hours",
  "timeline.unit.minute.one": "{count} minute",
  "timeline.unit.minute.other": "{count} minutes",
  "timeline.unit.second.one": "{count} second",
  "timeline.unit.second.other": "{count} seconds",
  "timeline.status.next": "Next",
  "timeline.status.done": "Done",
  "timeline.status.completed": "Completed",
} as const);

const WAVE_VOTE_DETAILS_MESSAGES = objectMessages("waves.voteDetails", {
  title: "Votes",
  "trigger.one": "View voters and vote log for {count} voter",
  "trigger.few": "View voters and vote log for {count} voters",
  "trigger.other": "View voters and vote log for {count} voters",
  "trigger.unavailable":
    "View vote history; historical voter count unavailable",
  "voters.unavailable": "Voters unavailable",
  "voters.unavailableExplanation":
    "The voter list at the time this winner was decided was not saved. The final score is available. Open {voteLogTab} to view any recorded changes.",
  "voters.one": "{count} voter",
  "voters.other": "{count} voters",
  "voters.tab": "Voters",
  "logs.tab": "Vote log",
  "voters.empty": "No voters yet.",
  "voters.loading": "Loading voters...",
  "voters.error": "Could not load voters.",
  "logs.empty": "No vote changes yet.",
  "logs.loading": "Loading vote log...",
  "logs.error": "Could not load vote log.",
  retry: "Try again",
  close: "Close votes",
  tabsLabel: "Vote details",
  total: "{value} {unit} total",
} as const);

const WAVE_DROP_ACTIONS_MESSAGES = objectMessages("waves.drop.actions", {
  menuLabel: "Drop actions",
  scrollForMore: "More actions, scroll down",
  scrollUp: "Scroll up",
  reply: "Reply",
  replyToDrop: "Reply to drop",
  replyUnavailable: "You are not eligible to chat in this wave",
  reactionPickerLabel: "Add reaction to drop",
  copyText: "Copy text",
  copyLink: "Copy link",
  copied: "Copied!",
  copyFailed: "Copy failed",
  showMore: "Show more",
  showLess: "Show less",
  deleteDrop: "Delete Drop",
  deletePost: "Delete Post",
  withdrawEntry: "Withdraw Entry",
  "delete.dropConfirm": "Are you sure you want to delete this drop?",
  "delete.postConfirm": "Are you sure you want to delete this post?",
  "delete.withdrawConfirm":
    "Withdraw this entry from the decision? You can't undo this.",
  "delete.delete": "Delete",
  "delete.withdraw": "Withdraw",
  "delete.areYouSure": "Are you sure?",
  "delete.deleting": "Deleting...",
  "delete.withdrawing": "Withdrawing...",
  "delete.dropDeleted": "Drop deleted.",
  "delete.postDeleted": "Post deleted.",
  "delete.entryWithdrawn": "Entry withdrawn.",
  "delete.dropFailed": "Couldn't delete this drop.",
  "delete.postFailed": "Couldn't delete this post.",
  "delete.withdrawFailed": "Couldn't withdraw this entry.",
} as const);

const WAVE_PROPOSAL_CARD_MESSAGES = objectMessages("waves.proposalCard", {
  contextLabel: "Proposal",
  summaryLabel: "Summary",
  showDetails: "Show details ({count})",
  hideDetails: "Hide details",
  readFull: "Read full",
  readFullNamed: "Read full: {title}",
  untitledProposal: "Untitled proposal",
  previewAlt: "Media preview for {title}",
  "part.one": "{count} part",
  "part.other": "{count} parts",
  "media.one": "{count} media item",
  "media.other": "{count} media items",
  "attachment.one": "{count} attachment",
  "attachment.other": "{count} attachments",
  appearanceLabel: "Proposal card appearance",
  "mode.standard.label": "Full proposal",
  "mode.standard.description": "Show original content directly in the feed.",
  "mode.custom.label": "Summary card",
  "mode.custom.description":
    "Show a title, shortened text, and an optional image.",
  excerptLabel: "Text preview limit",
  excerptInputAriaLabel: "Maximum proposal preview characters",
  characters: "characters",
  excerptRangeError: "Enter a whole number from {min} to {max}.",
  mediaLabel: "Image on summary card",
  "settings.editLabel": "Edit proposal card settings",
  "settings.layoutLabel": "Proposal layout",
  "settings.rowLabel": "Proposal cards",
  "settings.toastAuthFailed":
    "Couldn't authenticate. Reconnect your wallet and try again.",
  "settings.toastSaveFailedTitle":
    "Couldn't save these proposal card settings.",
  "settings.toastRetry": PLEASE_TRY_AGAIN,
  tabLabelsLabel: "Tab labels",
  tabLabelsDescription: "Names shown on this wave's tabs.",
  approvalsTabLabel: "Approvals tab label",
  approvedTabLabel: "Approved tab label",
  "tabLabels.errorTooLong": "Labels must be {max} characters or fewer.",
  "tabLabels.errorDuplicate": "Use two different tab labels.",
  "tabLabels.errorReserved": "Labels cannot match existing tabs.",
} as const);

const WAVE_COMPETITION_BADGE_MESSAGES = objectMessages(
  "waves.competitionBadges",
  {
    participantTooltip: "View this participant’s decision entries in {wave}",
    winnerTooltip: "View this winner’s decision entries in {wave}",
    title: "{profile}'s decision entries",
    profileFallback: "This member",
    "tabs.active": "Active entries",
    "tabs.winners": "Winning entries",
    loading: "Loading decision entries…",
    error: "Couldn’t load decision entries.",
    emptyActive: "No active entries are available.",
    emptyWinners: "No winning entries are available.",
    retry: "Retry",
    loadMore: "Load more entries",
    loadingMore: "Loading more entries…",
    close: "Close decision entries",
    openEntry: "Open decision entry {title}",
    untitled: "Untitled entry",
    winner: "Winner",
    rating: "{rating} total",
  } as const
);

const WAVE_VOTE_RATIONALE_MESSAGES = objectMessages("waves.voteRationale", {
  explain: "Explain vote",
  explainAriaLabel: "Explain vote",
  savedDescription: "Post a public reply in the wave about your saved vote.",
  publicReplyDescription:
    "Posts a public reply in the wave after your vote is saved.",
  fieldLabel: "Optional rationale reply",
  fieldPlaceholder: "Why this vote? (optional)",
  fieldDescription:
    "Posts a public reply in the wave after your vote is saved. Editing this text turns on Explain vote until you choose the switch setting yourself.",
  switchLabel: "Explain vote",
  stateOn: "On",
  stateOff: "Off",
  emptyBlockReason: "Add rationale text or turn Explain vote off.",
  submitLabel: "Vote + reply",
  postErrorTitle: "Vote saved, but couldn't post your rationale reply.",
  postErrorRetry: "Please try posting the reply again.",
  postErrorEmpty: "Add rationale text and try posting the reply again.",
  postErrorNoTarget: "The voted drop has no reply target.",
  prefixTotal: "Vote rationale ({voteTotal} at time of posting):\n\n",
  prefixTotalAndChange:
    "Vote rationale ({voteTotal} total, {voteChange} change at time of posting):\n\n",
} as const);

const WAVE_VOTE_MODE_MESSAGES = objectMessages("waves.voteMode", {
  groupLabel: "Vote input mode",
  slider: "Slider",
  numeric: "Numeric",
  switchTitle: "Switch mode",
  switchToNumeric: "Switch to numeric",
  switchToSlider: "Switch to slider",
  switchToNumericAriaLabel: "Switch to numeric input",
  switchToSliderAriaLabel: "Switch to slider input",
} as const);

const WAVE_VOTE_MESSAGES = objectMessages("waves.vote", {
  controlsLegend: "Vote controls",
  modalTitle: "Vote for this artwork",
  decreaseLabel: "Decrease vote",
  increaseLabel: "Increase vote",
} as const);

const WAVE_VOTE_INSIGHTS_MESSAGES = objectMessages("waves.voteInsights", {
  topVoters: "Top voters",
  activityLog: "Activity log",
  votePlaced: "voted",
  voteChanged: "changed from",
  viewVoters: "View voters",
  hideVoters: "Hide voters",
  emptyVotersTitle: "Be the First to Make a Vote",
  emptyVotersDescription:
    "Vote on this drop to see voter rankings appear here.",
  emptyActivityTitle: "Be the First to Make a Vote",
  emptyActivityDescription:
    "Vote on this drop to see activity updates appear here in real-time.",
  downloadAll: "Download All",
  downloading: "Downloading",
  downloadAllVoters: "Download all voters as CSV",
  saveOrShareAllVoters: "Save or share all voters as CSV",
  downloadError: "Couldn't download voters.",
  downloadErrorDescription: "Please try again.",
  largestVote: "Largest vote",
  largestVotes: "Largest votes",
  currentVotes: "Current votes",
  loadingCurrentVotes: "Loading current votes…",
  loadError: "Current votes couldn’t be loaded.",
  retry: "Retry",
  viewBreakdown: "View vote breakdown",
  largestPositive: "Largest supporting vote",
  largestNegative: "Largest opposing vote",
  others: "Others",
  otherPositiveVotes: "Other positive voters combined: {vote} {unit}",
  otherNegativeVotes: "Other negative voters combined: {vote} {unit}",
  positiveTotal: "Positive total",
  negativeTotal: "Negative total",
  allocationExplanation:
    "Current individual vote allocations, not vote changes or the time-weighted score.",
  voteByName: "{name}: {vote} {unit}",
  largestVoteByName: "Largest vote by {name}: {vote} {unit}",
} as const);

const WAVE_MY_VOTES_MESSAGES = objectMessages("waves.myVotes", {
  sort: "Sort by",
  "sort.voteAmount": "Your vote amount",
  "sort.leaderboard": "Leaderboard position",
  "sort.lastVoted": "Last voted",
  total: "Total",
  votesGivenNow: "Votes given now",
  projectedAtDecision: "Projected vote count at result time",
  yourVotes: "Your votes",
  yourVotesInCredit: "Your votes in {credit}",
  maxRating: "{label} {value}",
  inCredit: "in {credit}",
  vote: "Vote",
  submitVote: "Submit vote",
  voteUpdated: "Vote updated.",
  voteUpdateError: "Couldn't update your vote.",
  authError: "Couldn't authenticate. Reconnect your wallet and try again.",
  tryAgain: "Please try again.",
  "limit.maximum": "{label} is {value} {credit}.",
  "limit.minimum": "Minimum is {value} {credit}.",
  selectAll: "Select all",
  select: "Select",
  doneSelecting: "Done",
  deselectAll: "Deselect all",
  resetVotes: "Reset votes",
  resetting: "Resetting…",
  resetError: "Couldn't reset this vote.",
  availableInWave: "Available in wave",
  "selected.one": "{count} selected",
  "selected.other": "{count} selected",
  "resetSelected.one": "Reset {count} vote",
  "resetSelected.few": "Reset {count} votes",
  "resetSelected.other": "Reset {count} votes",
  "resetTitle.one": "Reset {count} vote?",
  "resetTitle.few": "Reset {count} votes?",
  "resetTitle.other": "Reset {count} votes?",
  "resetMessage.one":
    "This will set your vote to 0 on the selected submission.",
  "resetMessage.other":
    "This will set your votes to 0 on the {count} selected submissions.",
  "confirmReset.one": "Reset vote",
  "confirmReset.other": "Reset {count} votes",
  cancelReset: "Cancel",
  selectForReset: "Select {title} for vote reset",
  deselectForReset: "Deselect {title} from vote reset",
  voterAvatar: "Voter {profile}",
  "voter.one": "voter",
  "voter.other": "voters",
  empty: "You haven't voted on any submissions in this wave yet.",
} as const);

const WAVE_POLL_MESSAGES = objectMessages("waves.poll", {
  "actions.viewResults": "View results",
  "actions.vote": "Vote",
  "actions.changeVote": "Change vote",
  "status.voted": "Voted",
  "status.updated": "Updated",
  "composer.title": "Create poll",
  "composer.questionPlaceholder": "Ask a poll question",
  "composer.questionRequired": "Add a poll question.",
  "composer.mode.groupLabel": "Poll response type",
  "composer.mode.single": "Single",
  "composer.mode.multiple": "Multiple",
  "composer.mode.singleDescription": "Voters can select one option.",
  "composer.mode.multipleDescription":
    "Voters can select more than one option.",
  "composer.optionLabel": "Poll option {number}",
  "composer.optionPlaceholder": "Option {number}",
  "composer.removeOption": "Remove option {number}",
  "composer.add": "Add poll",
  "composer.addOption": "Add option",
  "composer.remove": "Remove poll",
  "composer.closingTime": "Closing time",
  "composer.onlyDroppersCanRespond": "Only people who can chat can respond",
  "composer.anonymous": "Anonymous poll",
  "composer.validation.minimumOptions": "Enter at least {count} options.",
  "composer.validation.optionLength": "Options can be up to {max} characters.",
  "composer.validation.uniqueOptions": "Poll options must be unique.",
  "composer.validation.futureClosingTime": "Choose a future closing time.",
} as const);

const WAVE_SUBMISSION_BUTTON_LABEL_MESSAGES = objectMessages(
  "waves.submissionButtonLabel",
  {
    counter: "{count}/{max}",
    defaultCreateProposal: "Create Proposal",
    defaultDrop: "Drop",
    defaultDropArt: "Drop Art",
    defaultSubmitDrop: "Submit drop",
    editLabel: "Edit submission button label",
    errorTooLong: "Label must be {max} characters or fewer.",
    label: "Submission button label",
    rowLabel: "Submission button",
    toastAuthFailed:
      "Couldn't authenticate. Reconnect your wallet and try again.",
    toastRetry: PLEASE_TRY_AGAIN,
    toastSaveFailedTitle: "Couldn't save this submission button label.",
    useDefault: "Use default",
  } as const
);

const WAVE_HEADER_MESSAGES = objectMessages("waves.header", {
  createdLabel: "Created {relativeTime} · {date}",
  deleteCancel: "Cancel",
  deleteDescription: "Are you sure you want to delete this wave?",
  deleteErrorDescription: PLEASE_TRY_AGAIN,
  deleteErrorTitle: "Couldn't delete this wave.",
  deleteSuccess: "Wave deleted.",
  deleteTitle: "Delete wave",
  nameEditLabel: "Edit wave name",
  nameEditSave: "Save",
  nameEditTitle: "Rename wave",
  ownerOptionsDelete: "Delete",
  ownerOptionsOpenLabel: "Open options",
  ownerOptionsTitle: "Wave options",
  "parentNavigation.linkAriaLabel": "Subwave of {parentWaveName}",
  "parentNavigation.linkTitle": "Open parent wave: {parentWaveName}",
  "parentNavigation.regionLabel": "Wave hierarchy",
  "parentNavigation.relationshipLabel": "Subwave of",
  pictureEditCancel: "Cancel",
  pictureEditDescription: "Choose a new image up to 10 MB.",
  pictureEditLabel: "Edit wave picture",
  pictureEditSave: "Save",
  pictureEditTitle: "Update wave picture",
  "postLabel.few": "Posts",
  "postLabel.inProgress": "Posting",
  "postLabel.one": "Post",
  "postLabel.other": "Posts",
} as const);

const WAVE_JOIN_MESSAGES = objectMessages("waves.join", {
  action: "Join",
  actionAriaLabel: "Join {waveName}",
  actionTooltip: "Add this wave to your Joined list",
  restrictedTooltip:
    "Add this wave to your Joined list. Joining doesn’t change who can read or post.",
  joined: "Joined",
  joinedAnnouncement: "You joined {waveName}.",
  listFollow: "Follow",
  listFollowing: "Following",
  signInTooltip: "Connect a wallet to join this wave",
  joinErrorTitle: "Couldn't join this wave.",
  leaveErrorTitle: "Couldn't leave this wave.",
  allMessagesErrorTitle:
    "Joined, but notifications for every message couldn't be turned on.",
  allMessagesErrorDescription:
    "Turn them on from the bell menu in the wave's About panel.",
  errorDescription: PLEASE_TRY_AGAIN,
} as const);

const WAVE_DROP_ELIGIBILITY_MESSAGES = objectMessages("waves.dropEligibility", {
  howToSubmit: "How to Submit",
  closed: "Submissions Closed",
  openSoon: "Submissions Open Soon",
  limitReached: "Submission Limit Reached",
  unavailable: "Submission Unavailable",
  closedAt: "Submissions closed on {date}",
  closedReason: "Submissions are closed",
  opensAt: "Submissions open on {date}",
  opensSoonReason: "Submissions will open soon",
  resubmitAtLimit:
    "You have reached the submission limit. Resubmit needs a free slot because it keeps your original entry.",
  limitOneReason:
    "You have already submitted the maximum allowed (1 submission)",
  limitManyReason:
    "You have already submitted the maximum allowed ({count} submissions)",
  unavailableReason: "You cannot submit at this time",
  submitMeme: "Submit Meme",
  submitMemeClosingSoon: "Submit Meme (Closes Soon!)",
  submitWorkToMemes: "Submit Work to The Memes",
  submitWork: "Submit Work",
  approvalLocked: "Approval controls are locked",
  loginRequired: "Please log in to make submissions",
  ended: "Submission period has ended",
} as const);

const WAVE_NOTIFICATION_SETTINGS_MESSAGES = namespaceMessages(
  "waves.notificationSettings",
  [
    ["trigger.tooltip", "Notification settings"],
    ["trigger.ariaLabel", "Open notification settings"],
    ["levels.ariaLabel", "Notification level"],
    ["broadcastMentions.label", "Mentions and @all"],
    ["mentionsOnly.label", "Mentions only"],
    ["mentionsOnly.ariaLabel", "Mentions only"],
    ["broadcastMentions.ariaLabel", "Mentions and @all"],
    ["allMessages.label", "All messages"],
    ["allMessages.ariaLabel", "All messages"],
    ["mute.label", "Mute"],
    ["mute.activeLabel", "Muted"],
    ["mute.unmuteLabel", "Unmute"],
    ["mute.ariaLabel", "Mute wave"],
    ["mute.unmuteAriaLabel", "Unmute wave"],
    ["mute.error.muteTitle", "Couldn't mute this wave."],
    ["mute.error.unmuteTitle", "Couldn't unmute this wave."],
    ["mute.error.description", PLEASE_TRY_AGAIN],
    ["mute.error.fallbackMute", "Unable to mute wave"],
    ["mute.error.fallbackUnmute", "Unable to unmute wave"],
    ["preferences.error.updateTitle", "Couldn't update notification settings."],
    ["preferences.error.description", PLEASE_TRY_AGAIN],
    [
      "preferences.error.enableBroadcastMentions",
      "Unable to enable broadcast mention notifications",
    ],
    [
      "preferences.error.disableBroadcastMentions",
      "Unable to disable broadcast mention notifications",
    ],
    [
      "preferences.error.enableAllMessages",
      "Unable to enable all-message notifications",
    ],
    [
      "preferences.error.disableAllMessages",
      "Unable to disable all-message notifications",
    ],
    ["retry.label", "Retry"],
    ["retry.ariaLabel", "Retry notification settings"],
  ] as const
);

const WAVE_ACCESS_MESSAGES = objectMessages("waves.access", {
  loading: "Loading submission access…",
  unavailable: "Submission access details are unavailable.",
  submissionScope: "Submission group",
  publicGroup: "Public",
  closedOn: "Closed {date}",
  otherRules: "Other submission rules still apply.",
  independent: "Chat access is separate from submission access.",
  signature: "Submissions require a wallet signature.",
  viewRules: "View submission rules",
  "preview.chatPublic": "People with wave access can chat.",
  "preview.chatGroup": "Chat is limited to its selected group.",
  "preview.chatDisabledSubmitPublic":
    "Chat is disabled. Submission group access is public. Voting access is separate.",
  "preview.chatDisabledSubmitGroup":
    "Chat is disabled. Only the submission group can submit. Voting access is separate.",
  "preview.bothPublic":
    "People with wave access can chat and submit. Voting access is separate.",
  "preview.chatPublicSubmitGroup":
    "People with wave access can chat, but only the submission group can submit. Voting access is separate.",
  "preview.chatGroupSubmitPublic":
    "Chat is limited to its selected group. Submission group access is public. Voting access is separate.",
  "preview.chatGroupSubmitGroup":
    "Chat is limited to its selected group. Only the submission group can submit. Voting access is separate.",
  "preview.sameGroup":
    "Chat and submissions use the same selected group. Voting access is separate.",
  "preview.differentGroups":
    "Chat and submissions use different access groups. Permission for one does not grant the other. Voting access is separate.",
} as const);

const WAVE_LEADERBOARD_PHASE_MESSAGES = objectMessages(
  "waves.leaderboard.phase",
  {
    votingOngoing: "Voting open",
    droppingOngoing: "Submissions open",
    submissionsClosed: "Submissions closed",
    submissionsOpenIn: "Submissions open in",
    submissionsCloseIn: "Submissions close in",
    votingClosed: "Voting closed",
    votingOpensIn: "Voting opens in",
    votingClosesIn: "Voting closes in",
    noEndDate: "No end date",
    nextWinnersIn: "Next winners announced in",
    countdown: "{hours}h {minutes}m",
    countdownWithDays: "{days}d {hours}h {minutes}m",
  } as const
);

const WAVE_RULES_SCHEDULE_MESSAGES = objectMessages("waves.rules.schedule", {
  perpetualRankType: "Rank — Perpetual Ranking",
  outcomesNotAvailable: "Not available (perpetual wave)",
  "winnerAnnouncements.label": "Winner announcements",
  "winnerAnnouncements.none": "None (ongoing ranking, no end date)",
} as const);

const WAVE_CHAT_MESSAGES = objectMessages("waves.chat", {
  fileUploadAreaAriaLabel: "Wave chat file upload area",
  "allMention.title": "Notify people with @all?",
  "allMention.description":
    "The @all tag will notify {count} people. Do you want to send this message?",
  "allMention.descriptionOne":
    "The @all tag will notify {count} person. Do you want to send this message?",
  "allMention.snapshot":
    "This count reflects current notification settings and wave access. It may change before the message is sent.",
  "allMention.loading": "Counting people who will be notified…",
  "allMention.error":
    "Couldn't count the people who will be notified. Try again before sending.",
  "allMention.cancel": "Keep editing",
  "allMention.confirm": "Send with @all",
  "allMention.retry": "Try again",
  "guidelinesDialog.title": "Wave guidelines",
  "guidelinesDialog.description":
    "Review this wave's guidelines before sending your first message.",
  "guidelinesDialog.guidelinesLabel": "Guidelines",
  "guidelinesDialog.actionHint":
    "Agree sends your message. Decline keeps it as a draft.",
  "guidelinesDialog.agree": "Agree",
  "guidelinesDialog.decline": "Decline",
  "guidelinesDialog.loadErrorTitle": "Couldn't load the wave guidelines.",
  "guidelinesDialog.loadErrorDescription":
    "Please try again before sending your message.",
  "replyTargetDeletedToast.title": "Reply removed.",
  "replyTargetDeletedToast.description":
    "The message you were replying to was deleted. Your draft is still here.",
  "replyTargetUnavailableToast.title": "Reply not sent.",
  "replyTargetUnavailableToast.descriptionRestored":
    "The message you replied to is no longer available. Your draft was restored.",
  "replyTargetUnavailableToast.descriptionKept":
    "The message you replied to is no longer available. Your current draft was kept.",
  "replyTargetUnavailableToast.detailsRestored":
    "You can send it as a new message instead.",
  "replyTargetUnavailableToast.detailsKept":
    "Your current draft was not changed.",
  "replyTargetUnavailableToast.actionReviewDraft": "Review draft",
  "savedDropToast.title": "Your drop was posted.",
  "savedDropToast.description":
    "It will appear in a moment. If it doesn't, refresh the page.",
  repliesOnlyPlaceholder:
    "Only chat members can start new drops here. You can reply to any drop.",
  proxySessionPlaceholder:
    "You're signed in as a proxy for another profile, so you can't post here. To post as yourself, switch back to your own profile, or sign out and connect again.",
  "restriction.slowMode":
    "Slow mode is active. Please wait before posting again",
  "restriction.noChatPermission":
    "You don't have permission to chat in this wave",
  "restriction.chatDisabled": "Chat is currently disabled for this wave",
  "restriction.noSubmitPermission":
    "You don't have permission to submit in this wave",
  "restriction.submissionsNotStarted": "Submissions haven't started yet",
  "restriction.submissionsEnded": "Submission period has ended",
  "restriction.maxDropsReached":
    "You have reached the maximum number of drops allowed",
  "restriction.cannotParticipate":
    "You cannot participate in this wave at the moment",
  "restriction.unavailable": "Action not available",
  "profileSetup.link": "Create a profile",
  "profileSetup.chat": "{link} to participate in chat",
  "profileSetup.submission": "{link} to submit in this wave",
  "profileSetup.wave": "{link} to participate in this wave",
  "replyThread.showOne": "Show 1 reply",
  "replyThread.showMany": "Show {count} replies",
  "replyThread.hide": "Hide replies",
  "replyThread.collapse": "Collapse replies",
  "replyThread.inline": "Show replies inline",
  "replyThread.placementError":
    "Couldn't change where replies appear. Try again.",
  "replyThread.regionLabel": "Replies to this drop",
  "replyThread.loading": "Loading replies…",
  "replyThread.loadEarlier": "Show earlier replies",
  "replyThread.loadNewer": "Show newer replies",
  "replyThread.empty": "No replies to show.",
  "replyThread.error": "Couldn't load replies.",
  "replyThread.retry": "Retry",
} as const);

const WAVE_COMPOSER_ACTION_MESSAGES = objectMessages("waves.composer.actions", {
  show: "Show composer actions",
  hide: "Hide composer actions",
  label: "Composer actions",
  metadata: "Metadata",
  upload: "Upload",
  gif: "GIF",
  poll: "Poll",
  closePoll: "Close poll",
  storm: "Storm",
} as const);

const WAVE_COMPOSER_PLACEHOLDER_MESSAGES = objectMessages(
  "waves.composer.placeholder",
  {
    createDrop: "Create a drop",
    writeChatMessage: "Write a message",
    dropReply: "Drop a reply",
    postReply: "Post a reply",
    quoteDrop: "Quote a drop",
    postQuote: "Post a quote",
  } as const
);

const WAVE_DROP_EDITOR_MESSAGES = objectMessages("waves.dropEditor", {
  label: "Edit message",
  placeholder: "Edit message...",
} as const);

const WAVE_STORM_COMPOSER_MESSAGES = objectMessages("waves.stormComposer", {
  draftTitle: "Storm draft",
  emptyDraft: "Your storm parts will appear here.",
  closeDraft: "Close",
  privateDraftHint: "Only you can see this until you post it.",
  partsCountOne: "{count} part",
  partsCountFew: "{count} parts",
  partsCountOther: "{count} parts",
  discard: "Discard",
  discardConfirmation: "Discard every saved part and the part you are writing?",
  keepDraft: "Keep draft",
  discardDraft: "Discard draft",
  part: "Part {number}",
  mediaOnlyPart: "Media-only part",
  edit: "Edit",
  editPart: "Edit part {number}",
  finishCurrentPartBeforeEditing:
    "Add or clear the current part before editing another part",
  editing: "Editing",
  movePartEarlier: "Move part {number} earlier",
  movePartLater: "Move part {number} later",
  moveEarlier: "Move earlier",
  moveLater: "Move later",
  remove: "Remove",
  removePart: "Remove part {number}",
  nextPart: "Next: Part {number}",
  editingPart: "Editing Part {number}",
  cancelEdit: "Cancel edit",
  writePart: "Write part {number}",
  breakIntoStorm: "Break into storm",
  continueStorm: "Continue storm",
  addPart: "Add part",
  saveChanges: "Save changes",
  postStorm: "Post storm",
} as const);

const WAVE_CHAT_SETTINGS_MESSAGES = objectMessages("waves.chatSettings", {
  "access.public": "Public",
  "access.label": "Chat access",
  "access.privateGroup": "Private group",
  "access.unavailableGroup": "Group unavailable",
  "groups.admin": "Admins",
  "groups.drop": "Drop",
  "groups.view": "Visibility",
  "groups.vote": "Vote",
  "status.disabled": "Disabled",
  "status.editLabel": "Edit chat status",
  "status.enabled": "Enabled",
  "status.enableHelp":
    "The chat access group still controls who can chat when chat is enabled.",
  "status.enableLabel": "Enable chat",
  "status.label": "Chat status",
} as const);

const WAVE_LOADING_MESSAGES = objectMessages("waves", {
  loadingWave: "Loading {name}…",
  loadingWaveUnknown: "Loading wave…",
  loadingError: "This wave could not be loaded.",
  threadLoadError: "This thread could not be loaded.",
  loadingRetry: "Try again",
  loadingBack: "Back to wave list",
  loadingBackMessages: "Back to messages",
  loadingStatus: "Loading waves",
  "drops.editorLoadingStatus": "Loading editor",
} as const);

const WAVE_GIF_PICKER_MESSAGES = objectMessages("waves.gifPicker", {
  open: "Add GIF",
  dialogTitle: "GIF search",
  searchPlaceholder: "Search GIFs",
  noResults: "No GIFs found.",
  poweredBy: "Powered by {brandName}",
  poweredByPrefix: "Powered by",
  "status.checking": "Checking GIF search...",
  "status.ready": "GIF search is ready.",
  "unavailable.title": "GIF search is temporarily unavailable.",
  "unavailable.hint": "You can upload a GIF file instead.",
} as const);

const WAVE_EXPLORE_CARD_MESSAGES = objectMessages("waves.explore.card", {
  coverAlt: "{waveName} cover",
  "dropsCount.one": "{timeAgo} · {count} drop",
  "dropsCount.other": "{timeAgo} · {count} drops",
  "dropsCountAgo.one": "{timeAgo} ago · {count} drop",
  "dropsCountAgo.other": "{timeAgo} ago · {count} drops",
  noDropsYet: "No drops yet",
  viewAriaLabel: "View wave {waveName}",
  viewWithScoreAriaLabel: "View wave {waveName}. {scoreSummary}",
} as const);

const WAVE_SCORE_SUMMARY_MESSAGES = objectMessages("waves.score.summary", {
  title: "Score",
  quality: "Quality",
  hotness: "Hotness",
  waveRep: "Wave REP",
  learnMore: "Learn more",
  detailsAriaLabel: "Wave score details",
  openDetailsAriaLabel: "Open {waveName} score details, score {score}",
  scoreAria: "Wave score {visibilityScore}",
  qualityAria: "Quality {qualityScore}, 65% of visibility",
  hotnessAria: "Hotness {hotnessScore}, gated, 35% of visibility",
  repRawAndScore: "REP: {rawRep} raw, {repSortScore} score",
  repRaw: "REP: {rawRep} raw",
  repScore: "REP score: {repSortScore}",
  qualityValue: "{qualityScore} / 65%",
  hotnessValue: "{hotnessScore} / 35% gated",
  repRawAndScoreValue: "{rawRep} / score {repSortScore}",
  repScoreValue: "score {repSortScore}",
  lastMessage: "Last message",
  noMessagesYet: "No messages yet",
} as const);

const WAVE_SCORE_DETAILS_MESSAGES = objectMessages("waves.score.details", {
  statsAriaLabel: "Wave trust stats",
  visibilityAria: "Visibility score {visibilityScore} out of 100",
  hotnessAria: "Hotness score {hotnessScore} out of 100",
  hotnessTitle: "Hotness score: {hotnessScore}",
  qualityInput: "Quality input: {qualityScore} (35% of hotness)",
  recentTrustedActivity: "Recent trusted activity carries the other 65%",
  hotnessQualityGate: "Hotness is gated by quality before visibility",
  repRaw: "Wave REP: {rawRep} raw",
  repScore: "REP score: {repSortScore}",
  repQualityWeight: "REP contributes 35% of quality",
  repPositive: "positive {value}",
  repNegative: "negative {value}",
  repNeutral: "{value}",
  repAriaRaw: "Wave REP {value}",
  repTotalAria: "Wave REP total {value}",
  repAriaScore: "Wave REP score {repScore} out of 100",
  scoreLabel: "Score",
  hotLabel: "Hot",
  repLabel: "REP",
} as const);

const WAVE_REP_ACTION_MESSAGES = objectMessages("waves.rep.action", {
  add: "Add REP",
  edit: "Edit REP",
  addAriaLabel: "Add Wave REP to this wave",
  editAriaLabel:
    "Edit your Wave REP for this wave. Current contribution {contribution}",
  tooltip:
    "Add, increase, decrease, or remove your Wave REP using your available TDH-backed REP credit.",
} as const);

const WAVE_REP_MODAL_MESSAGES = objectMessages("waves.rep.modal", {
  title: "Rate Wave REP",
  closeAriaLabel: "Close Wave REP dialog",
  remove: "Remove",
  removeAriaLabel: "Remove Wave REP",
  noAvailableCredit:
    "No available Wave REP credit for this category. You can adjust existing REP when you have a current contribution, or come back when more credit is available.",
} as const);

const WAVE_REP_DETAILS_MESSAGES = objectMessages("waves.rep.details", {
  "summary.title": "Wave REP",
  "summary.contributors.one": "{count} contributor",
  "summary.contributors.few": "{count} contributors",
  "summary.contributors.other": "{count} contributors",
  "summary.total": "Total",
  "summary.yourRep": "Your REP",
  "summary.positive": "Positive",
  "summary.negative": "Negative",
  "categories.title": "Categories",
  "categories.loading": "Loading",
  "categories.all": "All",
  "categories.searchPlaceholder": "Search categories…",
  "categories.searchAriaLabel": "Search Wave REP categories",
  "categories.noMatches": "No matching categories",
  "categories.allAriaLabel":
    "Show all contributors, {rep} Wave REP from {contributors}",
  "categories.categoryAriaLabel":
    "Show contributors in {category}, {rep} Wave REP from {contributors}",
  "categories.empty": "No REP categories yet.",
  "categories.error": "Could not load categories.",
  "categories.loadMoreError": "Could not load more categories.",
  "categories.loadingMore": "Loading categories",
  "categories.loadMore": "Load more categories",
  "categories.searchMore": "Search more categories",
  "view.ariaLabel": "Wave REP detail view",
  "view.contributors": "Contributors",
  "view.activity": "Activity",
  "contributors.heading.all": "All contributors by Wave REP",
  "contributors.heading.category": "Contributors in {category}",
  "contributors.description.all": "{contributors}",
  "contributors.description.category": "{contributors}, {rep}",
  "contributors.error": "Could not load contributors.",
  "contributors.empty.all": "No Wave REP yet.",
  "contributors.empty.category": "No contributors in {category} yet.",
  "contributors.loadMoreError": "Could not load more contributors.",
  "contributors.loadingMore": "Loading contributors",
  "contributors.loadMore": "Load more contributors",
  "activity.title": "Wave REP activity",
  "activity.description": "Recent edits across all categories",
  "activity.unknownRater": "Unknown",
  "activity.to": "to",
  "activity.error": "Could not load Wave REP activity.",
  "activity.empty": "No Wave REP activity yet.",
  "activity.loadMoreError": "Could not load more activity.",
  "activity.loadingMore": "Loading activity",
  "activity.loadMore": "Load more activity",
  "activity.reason.lostTdh": "Lost TDH",
  "activity.reason.unknown": "{reason}",
  "actions.retry": "Retry",
  profileAvatarAlt: "{profile} profile",
  "rep.positive": "+{value}",
} as const);

const WAVE_SLOW_MODE_NOTICE_MESSAGES = objectMessages("waves.slowMode.notice", {
  cooldown: "Slow mode: send again in {countdown}",
  interval: "Slow mode: one message every {interval}",
} as const);

/** Reading, posting and voting in a wave. */
export const WAVE_THREAD_MESSAGES = {
  ...WAVE_NAVIGATION_MESSAGES,
  ...WAVE_SCORE_NAVIGATION_MESSAGES,
  ...WAVE_LEADERBOARD_MESSAGES,
  ...WAVE_VOTE_DETAILS_MESSAGES,
  ...WAVE_DROP_ACTIONS_MESSAGES,
  ...WAVE_PROPOSAL_CARD_MESSAGES,
  ...WAVE_COMPETITION_BADGE_MESSAGES,
  ...WAVE_VOTE_RATIONALE_MESSAGES,
  ...WAVE_VOTE_MODE_MESSAGES,
  ...WAVE_VOTE_MESSAGES,
  ...WAVE_VOTE_INSIGHTS_MESSAGES,
  ...WAVE_MY_VOTES_MESSAGES,
  ...WAVE_POLL_MESSAGES,
  ...WAVE_SUBMISSION_BUTTON_LABEL_MESSAGES,
  ...WAVE_HEADER_MESSAGES,
  ...WAVE_JOIN_MESSAGES,
  ...WAVE_DROP_ELIGIBILITY_MESSAGES,
  ...WAVE_NOTIFICATION_SETTINGS_MESSAGES,
  ...WAVE_ACCESS_MESSAGES,
  ...WAVE_LEADERBOARD_PHASE_MESSAGES,
  ...WAVE_RULES_SCHEDULE_MESSAGES,
  ...WAVE_CHAT_MESSAGES,
  ...WAVE_COMPOSER_ACTION_MESSAGES,
  ...WAVE_COMPOSER_PLACEHOLDER_MESSAGES,
  ...WAVE_DROP_EDITOR_MESSAGES,
  ...WAVE_STORM_COMPOSER_MESSAGES,
  ...WAVE_CHAT_SETTINGS_MESSAGES,
  ...WAVE_LOADING_MESSAGES,
  ...WAVE_GIF_PICKER_MESSAGES,
  ...WAVE_EXPLORE_CARD_MESSAGES,
  ...WAVE_SCORE_SUMMARY_MESSAGES,
  ...WAVE_SCORE_DETAILS_MESSAGES,
  ...WAVE_REP_ACTION_MESSAGES,
  ...WAVE_REP_MODAL_MESSAGES,
  ...WAVE_REP_DETAILS_MESSAGES,
  ...WAVE_SLOW_MODE_NOTICE_MESSAGES,
} as const;
