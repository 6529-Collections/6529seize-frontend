import interfaceControlsMessages from "@/i18n/messages/interfaceControls.en-US.json";
import searchMessages from "@/i18n/catalogs/header-search/en-US.json";
import { BOOKMARK_MESSAGES } from "@/i18n/messages/bookmarks";
import { NOTIFICATIONS_INBOX_MESSAGES } from "@/i18n/messages/notifications-inbox";
import { VOTING_CREDIT_RETURN_MESSAGES } from "@/i18n/messages/voting-credit-returns";
import additionalActionMessages from "@/i18n/messages/additionalAction.en-US.json";
import { EN_US_DROP_METADATA_MESSAGES } from "@/i18n/messages/drop-metadata";
import { EN_DROP_REQUIREMENT_MESSAGES } from "@/i18n/messages/drop-requirements";
import { EN_US_ARTWORK_SHARE_MESSAGES as artworkShareMessages } from "@/i18n/messages/artwork-share";
import pageShareMessages from "@/i18n/catalogs/page-share/en-US.json";
import appWalletRecoveryFilesMessages from "@/i18n/messages/appWalletRecoveryFiles.en-US.json";
/* eslint max-lines: "off" */

import {
  DISTRIBUTION_MESSAGES,
  LINK_PREVIEW_MESSAGES,
  MEDIA_VIDEO_MESSAGES,
  MEME_CALENDAR_MESSAGES,
  MEME_LAB_DETAIL_MESSAGES,
  MARKET_DEPTH_MESSAGES,
  THE_MEMES_DETAIL_ACTIVITY_MESSAGES,
  THE_MEMES_DETAIL_ART_MESSAGES,
  THE_MEMES_DETAIL_ARTIST_WORKS_MESSAGES,
  THE_MEMES_DETAIL_LIVE_MESSAGES,
  THE_MEMES_DETAIL_REFERENCES_MESSAGES,
  THE_MEMES_DETAIL_TIMELINE_MESSAGES,
  TIMELINE_MESSAGES,
} from "@/i18n/messages/collection-detail";
import emmaSnapshotsMessages from "@/i18n/messages/emmaSnapshots.en-US.json";
import aboutMessages from "@/i18n/messages/about.en-US.json";
import homeNewcomerMessages from "@/i18n/messages/homeNewcomer.en-US.json";
import identityGettingStartedMessages from "@/i18n/messages/identityGettingStarted.en-US.json";
import networkTdhSharedMessages from "@/i18n/messages/networkTdhShared.en-US.json";
import networkTdhVerifyMessages from "@/i18n/messages/networkTdhVerify.en-US.json";
import explainedKitMessages from "@/i18n/messages/explainedKit.en-US.json";
import explainedHubMessages from "@/i18n/messages/explainedHub.en-US.json";
import explainedTdhOverviewMessages from "@/i18n/messages/explainedTdhOverview.en-US.json";
import explainedTdhCheckMessages from "@/i18n/messages/explainedTdhCheck.en-US.json";
import explainedTdhDayMessages from "@/i18n/messages/explainedTdhDay.en-US.json";
import explainedTdhSureMessages from "@/i18n/messages/explainedTdhSure.en-US.json";
import explainedTdhSpecMessages from "@/i18n/messages/explainedTdhSpec.en-US.json";
import explainedTdhImplMessages from "@/i18n/messages/explainedTdhImpl.en-US.json";
import explainedTdhVersionsMessages from "@/i18n/messages/explainedTdhVersions.en-US.json";
import explainedTdhGlossaryMessages from "@/i18n/messages/explainedTdhGlossary.en-US.json";
import explainedTdhHowMessages from "@/i18n/messages/explainedTdhHow.en-US.json";
import explainedTdhWalletsMessages from "@/i18n/messages/explainedTdhWallets.en-US.json";
import explainedTdhDesignMessages from "@/i18n/messages/explainedTdhDesign.en-US.json";
import explainedTdhProofsMessages from "@/i18n/messages/explainedTdhProofs.en-US.json";
import explainedValidatorsHardwareMessages from "@/i18n/messages/explainedValidatorsHardware.en-US.json";
import pageMetadataMessages from "@/i18n/messages/pageMetadata.en-US.json";
import utcScheduleMessages from "@/i18n/messages/utcSchedule.en-US.json";
import identityMoveMessages from "@/i18n/messages/identityMove.en-US.json";
import displayTimeZoneMessages from "@/i18n/messages/displayTimeZone.en-US.json";
import wavesMoveMessages from "@/i18n/messages/wavesMove.en-US.json";
import { QR_SCANNER_MESSAGES } from "@/i18n/messages/qr-scanner";
import { CAPACITOR_CONNECT_MESSAGES } from "@/i18n/messages/capacitor-connect";
import { E2EE_SHARED_MESSAGES } from "@/i18n/messages/e2ee-shared";
import { LEGACY_BROWSER_MESSAGES } from "@/i18n/messages/legacy-browser";
import { EN_US_PAGINATION_MESSAGES } from "@/i18n/messages/pagination";
import { EN_US_DATE_COUNTDOWN_MESSAGES } from "@/i18n/messages/date-countdown";
import { EN_US_THE_MEMES_COLLECTORS_MESSAGES } from "@/i18n/messages/the-memes-collectors";
import { THE_MEMES_MINT_SUCCESS_MESSAGES } from "@/i18n/messages/the-memes-mint-success";
import { THE_MEMES_MINT_PROGRESS_MESSAGES } from "@/i18n/messages/the-memes-mint-progress";
import { EN_US_RECEIPT_SHARED_MESSAGES } from "@/i18n/messages/collect-receipts-shared";
import { CONTENT_MODERATION_MESSAGES } from "@/i18n/messages/content-moderation";
import { SIGNED_MESSAGES_MESSAGES } from "@/i18n/messages/signed-messages";
import { EULA_MESSAGES } from "@/i18n/messages/eula";
import { GLOBAL_ERROR_MESSAGES } from "@/i18n/messages/global-error";
import { MAPPING_TOOL_MESSAGES } from "@/i18n/messages/mapping-tools";
import { ARTWORK_DOCUMENTATION_INTEGRATION_MESSAGES } from "@/i18n/messages/artwork-documentation-integration";
import { COLLECT_SHARED_MESSAGES } from "@/i18n/messages/collect-shared";
import {
  namespaceMessages,
  objectMessages,
  PLEASE_TRY_AGAIN,
} from "@/i18n/messages/message-groups";

const REMEMES_DETAIL_MESSAGES = namespaceMessages("rememes.detail", [
  ["documentTitle", "{name} | ReMemes"],
  ["browserTitle", "{name} | ReMemes | 6529.io"],
  ["backLink.ariaLabel", "Back to ReMemes"],
  ["heading.ariaLabel", "ReMemes - {name}"],
  ["sections.details", "ReMeme details"],
  ["sections.tabs", "ReMemes page sections"],
  ["collection", "Collection"],
  ["createdBy", "Created by"],
  ["addedBy", "Added by"],
  ["external.etherscan", "View {collectionName} on Etherscan"],
  ["external.website", "Open collection website: {url}"],
  ["external.twitter", "Open @{username} on X"],
  ["tabs.overview", "Overview"],
  ["tabs.metadata", "Metadata"],
  ["tabs.references", "References"],
  ["replicas.title", "Replicas"],
  ["replicas.count", "(x{count})"],
  ["replicas.description", "* Replicas are tokens with identical images"],
  ["replicas.link", "View replica #{tokenId}"],
  ["tokenUri", "Token URI"],
  ["tokenType", "Token Type"],
  ["metadata.title", "Metadata"],
  ["properties.title", "Properties"],
  ["references.title", "The Memes References"],
  ["references.fetching", "Fetching references"],
  ["references.card", "View referenced Meme Card #{tokenId}: {name}"],
  ["references.artistName", "Artist Name: {artist}"],
  ["references.artistProfile", "Artist Profile:"],
] as const);

const USER_BRAIN_SIDEBAR_MESSAGES = objectMessages("user.brain.sidebar", {
  createdHeading: "Created Waves",
  createdMobileHeading: "Created waves",
  recentlyActiveHeading: "Recently Active In",
  lastPost: "Last post {time}",
  noPostsByProfile: "No posts by this profile",
  "totalWavePosts.one": "{count} total wave post",
  "totalWavePosts.other": "{count} total wave posts",
  privateWave: "Private wave",
  loadingWaveActivity: "Loading profile wave activity",
  loadingMoreWaveActivity: "Loading more profile wave activity",
  desktopScrollRegionLabel: "Brain waves",
  mobileStripLabel: "Brain waves",
  createdEmpty: "No accessible created waves.",
  recentEmpty: "No recent wave posts.",
  createdLoadError: "Created waves could not be loaded.",
  recentLoadError: "Recent wave activity could not be loaded.",
  loadMoreError: "More waves could not be loaded.",
  retry: "Retry",
  retryLoadMore: "Retry loading more",
  loadMore: "Load more",
  loadingMore: "Loading…",
  allWavesLoaded: "All waves loaded.",
  more: "More",
  showLess: "Show less",
  showMore: "Show more",
  viewMoreCreatedWaves: "View more created waves",
  createdModalTitle: "Created waves by {profile}",
  "loadedCreatedCount.one": "Showing {count} loaded wave",
  "loadedCreatedCount.other": "Showing {count} loaded waves",
  "createdCount.one": "{count} created wave",
  "createdCount.other": "{count} created waves",
  closeCreatedWaves: "Close created waves",
} as const);

const NEW_VERSION_TOAST_MESSAGES = objectMessages("newVersionToast", {
  refreshAction: "Refresh page",
  update: "Update",
  updateAction: "Update to the new version",
  title: "A new version is available",
  eyebrow: "Yes, again!",
} as const);

const NAVIGATION_MESSAGES = objectMessages("navigation", {
  "primary.nfts": "NFTs",
  "primary.waves": "Waves",
  "primary.dms": "DMs",
  "primary.join6529": "Join 6529",
  "primary.validator": "Validator",
  "primary.ai": "6529 AI",
  "primary.transactions": "Transactions",
  "primary.about": "About",
  "primary.museum": "Museum",
  "about.overview": "Overview",
  "primary.home": "Home",
  "sidebar.submenuLabel": "{section} sub-navigation",
  "sidebar.panelLabel": "{section} items",
  "account.notifications": "Notifications",
  "section.main": "Main",
  "section.utility": "Utility",
  "section.account": "Account",
  "waves.discover": "Discover Waves",
  "network.nerd": "Network Nerd",
  "subsection.networkPeople": "Network & Reputation",
  "subsection.networkData": "Network & Reputation",
  "subsection.nftReportingTools": "Collections & Minting",
  "subsection.developerOpenData": "Data & Developer Tools",
} as const);

const TITLE_CONTEXT_MESSAGES = objectMessages("titleContext", {
  "routes.waves": "Waves | Brain",
  "routes.notifications": "Notifications | Brain",
  "routes.messages": "Messages | Brain",
  "routes.memeCalendar": "Memes Minting Calendar",
  "routes.theMemes": "The Memes | Collections",
  "routes.memeLab": "Meme Lab | Collections",
  "routes.network": "Network",
  "routes.gradient": "6529 Gradient | Collections",
  "routes.nextGen": "NextGen | Collections",
  "routes.rememes": "Rememes | Collections",
  "routes.openData": "Open Data | Tools",
  "routes.discovery": "Discovery",
  "routes.profile": "Profile | 6529.io",
  "wave.default": "{waveName} | Brain",
  "wave.newMessages.one": "({count} new message) {waveName} | Brain",
  "wave.newMessages.other": "({count} new messages) {waveName} | Brain",
  "notifications.one": "({count} notification) {title}",
  "notifications.other": "({count} notifications) {title}",
} as const);

const MY_STREAM_CURATION_MESSAGES = objectMessages("waves.myStream.curation", {
  remove: "Remove",
  removing: "Removing",
  removeAriaLabel: "Remove drop from this curation",
  removingAriaLabel: "Removing drop from this curation",
  removeTitle: "Remove from curation",
} as const);

const MEMES_QUICK_VOTE_MESSAGES = objectMessages("memes.quickVote", {
  dialogLabel: "Memes quick vote",
  closeDialog: "Close quick vote",
  doneTitle: "You're all caught up",
  doneDescription: "No unrated memes are left in quick vote right now.",
  leftThisRound: "{count} left this round",
  unrated: "{count} unrated",
  summary: "{leftThisRound}, {unrated}",
  inMemesWave: "{leftThisRound}, {unrated} in the memes wave",
  remainingPower: "{amount} {unit} remaining",
  powerLeft: "{amount} {unit} left",
  unit: "votes",
  untitledSubmission: "Untitled submission",
  previewUnavailable: "Preview unavailable",
  vote: "Vote",
  voteAmount: "Vote {amount}",
  voted: "Voted",
  skip: "Skip",
  changeAmount: "Change vote amount",
  closeChangeAmount: "Close change vote amount",
  expandDescription: "See more",
  collapseDescription: "See less",
  swipeHint: "Swipe left to skip · right to vote {amount} {unit}",
} as const);

const MEMES_WAVE_FOOTER_MESSAGES = objectMessages("memes.waveFooter", {
  "quickVote.label": "Quick vote",
  "quickVote.open": "Open quick vote",
  "uncastPower.ariaLabel":
    "Uncast Power, {power} {votingLabel} left, {leftThisRound}, {unrated}",
  "uncastPower.compactLeft": "{count} left",
  "uncastPower.title": "Uncast Power",
  "uncastPower.visibleValue": "{power} {votingLabel}",
  "uncastPower.votes": "Votes",
  "uncastPower.votesVisible": "votes",
} as const);

const DROP_REACTION_MESSAGES = objectMessages("drops.reactions", {
  reactWith: "React with {emoji}",
  thumbsUp: "Thumbs up",
  unconfirmed:
    "Could not confirm your reaction. Refresh to check before trying again.",
  capabilityDisabled: "Reactions are disabled for this wave.",
  requestTimedOut:
    "The reaction request timed out. Refreshing the latest reaction state; wait before trying again.",
  "rateLimit.retryAfter.moment":
    "You are reacting too quickly. Try again in a moment.",
  "rateLimit.retryAfter.seconds.one":
    "You are reacting too quickly. Try again in {count} second.",
  "rateLimit.retryAfter.seconds.few":
    "You are reacting too quickly. Try again in {count} seconds.",
  "rateLimit.retryAfter.seconds.other":
    "You are reacting too quickly. Try again in {count} seconds.",
  "rateLimit.retryAfter.minutes.one":
    "You are reacting too quickly. Try again in {count} minute.",
  "rateLimit.retryAfter.minutes.few":
    "You are reacting too quickly. Try again in {count} minutes.",
  "rateLimit.retryAfter.minutes.other":
    "You are reacting too quickly. Try again in {count} minutes.",
} as const);

const WAVES_MOBILE_MESSAGES = objectMessages("waves.mobile", {
  "profileFeed.title": "Profile Waves Feed",
  "profileFeed.subtitle": "Featured drops from profile waves",
} as const);

const PROFILE_WAVE_FEED_MESSAGES = objectMessages("waves.profileFeed", {
  title: "Latest From Profile Waves",
  description: "See what the community is sharing in Profile Waves.",
  errorTitle: "Couldn’t load profile posts",
  errorDescription: "Refresh this view to try again.",
  emptyTitle: "No profile posts yet",
  emptyDescription: "New posts from members’ Profile Waves will appear here.",
} as const);

const USER_PROFILE_TABS_MESSAGES = objectMessages("user.profile.tabs", {
  navigationLabel: "Identity sections",
  loading: "Loading identity section…",
  scrollLeft: "Scroll identity sections left",
  scrollRight: "Scroll identity sections right",
  identity: "Identity",
  brain: "Brain",
  curation: "Curation",
  wallets: "Wallets",
  validators: "Validators",
  collected: "Collected",
  subscriptions: "Subscriptions",
  proxy: "Proxy",
  control: "Control",
  history: "History",
  "badges.beta": "Beta",
} as const);

const USER_PROFILE_IDENTITY_MOBILE_TABS_MESSAGES = objectMessages(
  "user.profile.identity.mobileTabs",
  {
    label: "Identity sections",
    rep: "REP",
    totalRep: "Total REP",
    "statementCount.one": "{count} statement",
    "statementCount.other": "{count} statements",
    nic: "NIC",
    idStatements: "ID Statements",
  } as const
);

const MENTION_SHORTCUT_COMPOSER_MESSAGES = objectMessages(
  "waves.composer.mentionShortcuts",
  {
    optionOne: "Quick tag · 1 profile",
    optionMany: "Quick tag · {count} profiles",
    loadErrorTitle: "Quick Tags couldn't be loaded.",
    loadErrorMessage: "Try again before sending this message.",
  } as const
);

const GROUP_MENTION_COMPOSER_MESSAGES = objectMessages(
  "waves.composer.groupMentions",
  {
    all: "All Wave followers",
    contributors: "Can post in this Wave",
    admins: "Wave creator and admins",
    devs6529: "6529 developers",
  } as const
);

const MENTION_SHORTCUT_SETTINGS_MESSAGES = objectMessages(
  "user.mentionShortcuts",
  {
    title: "Quick Tags",
    description:
      "Create private tags such as @frens. In a Wave composer, each Quick Tag expands into the profile handles you choose.",
    summaryDescription: "Mention several profiles with one shortcut.",
    manage: "Manage",
    back: "Back to Quick Tags",
    more: "+{count} more",
    memberCount: "{count} member",
    memberCountMany: "{count} members",
    new: "New Quick Tag",
    newShort: "+ New",
    create: "Create Quick Tag",
    edit: "Edit Quick Tag",
    editorDescription:
      "It expands into ordinary profile mentions before your message is sent.",
    cancel: "Cancel",
    name: "Quick Tag name",
    nameError: "Use 3–15 letters, numbers, or underscores.",
    reservedError:
      "That tag name is reserved. Try something a little more creative.",
    addProfiles: "Add profiles ({count}/{max})",
    searchLabel: "Search profiles by handle",
    searchPlaceholder: "Search by handle",
    searchPrompt: "Enter at least 3 characters to search profiles.",
    searchResults: "{count} profiles available.",
    searchResult: "1 profile available.",
    removeProfile: "Remove @{handle}",
    save: "Save Quick Tag",
    saving: "Saving…",
    created: "Quick Tag created.",
    updated: "Quick Tag updated.",
    saveErrorTitle: "Couldn't save Quick Tag.",
    saveErrorDetails: "Unable to save Quick Tag",
    deleteTitle: "Delete @{alias}?",
    deleteWarning: "This cannot be undone.",
    delete: "Delete Quick Tag",
    deleting: "Deleting Quick Tag.",
    deleted: "Quick Tag deleted.",
    deleteErrorTitle: "Couldn't delete Quick Tag.",
    deleteErrorDetails: "Unable to delete Quick Tag",
    loading: "Loading…",
    loadError: "Quick Tags could not be loaded.",
    retry: "Retry",
    empty: "You have no Quick Tags yet.",
    editAction: "Edit",
    deleteAction: "Delete",
  } as const
);

const USER_PROFILE_HEADER_MESSAGES = objectMessages("user.profileHeader", {
  "name.edit": "Edit {name}'s profile name",
  "classification.edit": "Edit {name}'s classification",
  "dm.createFailed.title": "Couldn't create this direct message.",
  "dm.createFailed.description": PLEASE_TRY_AGAIN,
  "name.validatorSince": "Validator on record since {date}",
  "pfp.alt": "{name}'s profile picture",
  "pfp.notShown": "This picture isn't shown.",
  "pfp.edit": "Edit {name}'s profile picture",
  "banner.edit": "Edit {name}'s profile banner",
  "banner.notShown": "This banner isn't shown.",
  "about.add": "Add About statement",
  "about.edit": "Edit About statement",
  "about.expand": "See more",
  "about.collapse": "See less",
  "aboutEdit.textareaLabel": "About statement",
  "aboutEdit.placeholder": "Write an About statement",
  "aboutEdit.characterCount": "{count}/{max}",
  "aboutEdit.cancel": "Cancel",
  "aboutEdit.save": "Save",
  "aboutEdit.success": "About statement saved.",
  "aboutEdit.errors.saveFailed":
    "Couldn't save this about statement. Please try again.",
  "aboutEdit.errors.close": "Dismiss About statement error",
  "aboutEdit.errors.unknown.title": "Couldn't save About",
  "aboutEdit.errors.hateSpeech.title": "Hate speech warning",
  "aboutEdit.errors.hateSpeech.value":
    "Your About statement was flagged for possible hate speech. Revise it and try again.",
  "aboutEdit.errors.personalInsults.title": "Personal insult warning",
  "aboutEdit.errors.personalInsults.value":
    "Your About statement was flagged for a possible personal insult. Revise it and try again.",
  "aboutEdit.errors.inappropriateLanguage.title": "Language warning",
  "aboutEdit.errors.inappropriateLanguage.value":
    "Your About statement was flagged for language that may be inappropriate. Revise it and try again.",
  "aboutEdit.errors.doxxing.title": "Privacy warning",
  "aboutEdit.errors.doxxing.value":
    "Your About statement may reveal another person's private information. Remove it and try again.",
  "edit.open": "Edit profile",
  "edit.label": "Edit",
  "edit.title": "Edit profile",
  "edit.banner": "Profile cover",
  "edit.bannerDescription":
    "Choose a gradient or upload an image for your profile cover.",
  "edit.bannerImageRequired": "Select an image to use as your banner.",
  "edit.pfp": "Profile picture",
  "edit.name": "Profile name",
  "edit.classification": "Classification",
  "edit.about": "About",
  "edit.aboutTitle": "Edit About",
  "edit.gradient": "Gradient",
  "edit.image": "Image",
  "edit.color1": "Background Color 1",
  "edit.color2": "Background Color 2",
  "edit.upload": "Click to upload",
  "edit.uploadPictureFile": "Upload image",
  "edit.dragDrop": "or drag and drop",
  "edit.coverFormats": "JPEG, JPG, PNG, GIF, WebP — max 2MB",
  "edit.pictureFormats": "JPEG, JPG, PNG, GIF, WEBP",
  "edit.coverPreview": "Banner preview",
  "edit.picturePreview": "Profile image",
  "edit.uploadCover": "Upload profile cover",
  "edit.uploadPicture": "Upload profile picture",
  "edit.namePlaceholder": "Please select a username",
  "edit.username": "Username",
  "edit.chooseMeme": "Choose a Meme",
  "edit.pictureSourceAlternative": "or",
  "edit.loadingMemes": "Loading Memes…",
  "edit.memesError": "Couldn't load Memes.",
  "edit.retry": "Try again",
  "edit.success": "Profile updated.",
  "edit.saveFailed": "Couldn't save your changes. Please try again.",
  "edit.partialSave":
    "Some changes were saved. Your remaining changes are still here; try saving again.",
  "edit.signIn": "Log in to save your profile.",
  "edit.nameUnavailable": "This profile name is not available.",
  "edit.discardTitle": "Discard your changes?",
  "edit.discardMessage": "Your unsaved profile changes will be lost.",
  "edit.discard": "Discard changes",
  "edit.keepEditing": "Keep editing",
} as const);

const USER_CIC_TYPE_MESSAGES = objectMessages("user.cicType", {
  details: "Network ID Check details",
  title: "Network ID Check",
  description:
    "Does the community believe this profile accurately represents its identity?",
} as const);

const FOLLOWERS_MESSAGES = objectMessages("followers", {
  "following.title": "Following",
  "following.open": "Open your following list: {count}",
  "following.loadingCount": "…",
  "following.unavailableCount": "Unavailable",
  "following.loading": "Loading following list…",
  "following.empty": "You aren't following anyone yet.",
  "following.error": "Couldn't load your following list. Please try again.",
  "following.retry": "Retry",
  "following.loadMore": "Load more",
  "modal.title": "Followers",
  "list.label": "Followers",
  "list.loading": "Loading followers",
  "list.empty": "No followers yet.",
  "profile.linkAriaLabel": "View {handle}'s profile",
  "profile.avatarAlt": "{handle}'s profile image",
} as const);

const PROFILE_FOLLOW_MESSAGES = objectMessages("profile.follow", {
  sendDirectMessage: "Send direct message",
  followBack: "Follow back",
  mutualStatus: "You follow each other",
  unfollow: "Unfollow",
  unblock: "Unblock",
  unblockProfile: "Unblock {handle}",
  "error.follow": "Couldn't follow this profile.",
  "error.unfollow": "Couldn't unfollow this profile.",
  "error.authenticate": "Couldn't verify your sign-in.",
  "error.retry": "Please try again.",
} as const);

const QUICK_DM_MESSAGES = objectMessages("quickDm", {
  regionAriaLabel: "Quick direct messages",
  openButtonAriaLabel: "Open quick direct messages",
  openButtonUnreadAriaLabel:
    "Open quick direct messages, {count} unread messages",
  openButtonTitle: "Direct messages",
  listTitle: "Messages",
  chatTitleFallback: "Messages",
  closeAriaLabel: "Close quick direct messages",
  newDirectMessageAriaLabel: "New direct message",
  createDmLabel: "Create DM",
  createModalTitle: "New message",
  recipientLabel: "To:",
  recipientAddMore: "Add more",
  recipientRemove: "Remove {name}",
  recipientPeople: "People",
  recipientLoading: "Searching for people",
  recipientResults: "People found: {count}",
  recipientEmpty: "No one found for “{query}”",
  recipientSearchError: "Couldn't search for people. Please try again.",
  recipientRetry: "Retry search",
  recipientLevel: "Level {level}",
  recipientLevelTdh: "Level {level} · {tdh} TDH",
  recipientOption: "{name} {details}",
  createMessage: "Message",
  createMessagePerson: "Message {name}",
  createMessagePeople: "Message {count} people",
  creating: "Creating...",
  createSelfIncluded: "You are already included in this direct message.",
  createSelfRemove: "You can't remove yourself from this direct message.",
  createError: "Couldn't create this direct message.",
  createModalCloseAriaLabel: "Close new direct message modal",
  backAriaLabel: "Back to direct message list",
  backUnreadAriaLabel: "Back to direct message list, unread messages available",
  openAll: "Open all messages",
  openAllAriaLabel: "Open all direct messages",
  showAll: "Show all",
  openConversation: "Open conversation",
  openConversationAriaLabel: "Open conversation with {name}",
  unreadCountAriaLabel: "{count} unread messages",
  unreadPreview: "New messages",
  noMessagesYet: "No messages yet",
  emptyTitle: "No direct messages yet",
  loadingStatus: "Loading direct messages",
  chatLoadError: "Unable to load this conversation.",
} as const);

const NOTIFICATIONS_FOLLOW_BUTTON_MESSAGES = objectMessages(
  "notifications.followButton",
  {
    follow: "Follow",
    following: "Following",
    "error.missingHandleTitle": "Couldn't follow this profile.",
    "error.missingHandleDescription": "This profile is missing a handle.",
  } as const
);

const NOTIFICATIONS_WAVE_CREATED_MESSAGES = objectMessages(
  "notifications.waveCreated",
  {
    normalCopy: "created a wave you can access:",
    dmCopy: "started a DM with you:",
    openDm: "Open DM",
    joinWave: "Join wave",
    joinedWave: "Joined",
    followCreator: "Follow creator",
    followingCreator: "Following creator",
  } as const
);

const NOTIFICATIONS_WAVE_FOLLOW_BUTTON_MESSAGES = objectMessages(
  "notifications.waveFollowButton",
  {
    join: "Join",
    joined: "Joined",
  } as const
);

const GROUP_NFT_OWNERSHIP_MESSAGES = objectMessages("groups.nftOwnership", {
  "collection.gradients": "Gradients",
  "collection.memelab": "Meme Lab",
  "collection.memes": "Memes",
  "collection.nextgen": "NextGen",
  "matchMode.any": "Own any",
  "matchMode.all": "Own all",
  requirementLabel: "{collection} requirement",
  tokenRequirementLabel: "{collection} token requirement",
  description:
    "Choose whether identities must own any selected token or all selected tokens.",
  "card.tooltip": "Internal NFT ownership requirements for this group.",
  "card.anyCollectionToken": "{collection}: any collection token",
  "card.anySelected": "{collection}: any selected ({count})",
  "card.allSelected": "{collection}: all selected ({count})",
} as const);

const NETWORK_GROUP_INSPECTION_MESSAGES = objectMessages(
  "network.groupInspection",
  {
    selectedGroup: "Selected group",
    close: "Clear selected group",
    membersTitle: "Members",
    membersUnavailable: "Group members unavailable.",
    bulkRep: "REP everyone matching criteria",
    bulkNic: "NIC everyone matching criteria",
    bulkActionsLabel: "Bulk rating actions",
    add: "Add",
    subtract: "Subtract",
    grant: "Grant",
    cancel: "Cancel",
    repCategory: "Rep Category",
    clearCategory: "Clear category",
    repCategoryRequired: "Please enter rep category",
    creditSummary:
      "You can grant up to {credit} {matter} to each of {count} members of the group.",
    progress: "{matter} Progress",
    keepOpen:
      "Keep this window open while we distribute credits across the group.",
    bulkRepSuccess: "REP distributed.",
    bulkNicSuccess: "NIC distributed.",
    source: "Source: filters + optional manual list",
    loading: "Loading group criteria",
    unavailableTitle: "Group criteria unavailable",
    unavailableDescription:
      "This group may be private, deleted, or temporarily unavailable.",
  } as const
);

const NETWORK_HEADER_ACTION_MESSAGES = objectMessages("network.actions", {
  openFilters: "Open group filters",
  openSort: "Open sort options",
  openNerd: "Open Nerd view",
} as const);

const NETWORK_GROUP_FILTER_MESSAGES = objectMessages("network.groupFilter", {
  filter: "Filter",
  all: "All filters",
  level: "Level",
  tdh: "TDH",
  nic: "NIC",
  rep: "Rep",
  nfts: "Required NFTs",
  collections: "Collection Access",
  xtdhGrant: "xTDH Grant",
  retiredRules:
    "xTDH is retired. To save this draft, remove any xTDH grant rule and switch any xTDH limit to TDH.",
  tdhDescription: "Set the minimum TDH for group members.",
  xtdhLimit:
    "This saved limit counts xTDH only. Switching to TDH may change who qualifies.",
  combinedLimit:
    "This saved limit counts TDH and xTDH. Switching to TDH alone may change who qualifies.",
  countTdh: "Count TDH alone",
  minimumTdh: "TDH at least",
  grantId: "Grant ID",
  grantRemoved: "You removed the xTDH grant rule from this draft.",
  allTokens: "Members must hold every token in this xTDH grant.",
  anyToken: "Members must hold at least one token in this xTDH grant.",
  removeGrantRule: "Remove grant rule",
  title: "Filter Network",
  suggestedName: "Network filter",
  defaultLabel: "All Network members",
  membersRoleLabel: "Network",
  createErrorTitle: "Couldn't create this group.",
  createErrorDescription: "Please check the group setup and try again.",
  createSuccess: "Group created and applied as the Network filter.",
} as const);

const WAVE_DROPS_SEARCH_MODAL_MESSAGES = objectMessages(
  "waves.drops.searchModal",
  {
    "advanced.allWaves": "all waves",
    "advanced.filters": "Search filters",
    "advanced.from": "From a specific user",
    "advanced.in": "In a specific wave",
    "advanced.removeFrom": "Remove author filter {name}",
    "advanced.removeIn": "Remove wave filter {name}",
    "advanced.idleAll":
      "Type at least {minLength} characters or add an author filter to search all waves.",
    "advanced.help":
      "Type from: to choose an author or in: to choose a wave. Use arrow keys and Enter to select. Remove the wave filter to search all waves. Prefix from: or in: with a backslash to search for that text literally.",
    "advanced.empty": "No matches found",
    "advanced.loading": "Loading suggestions…",
    "advanced.error": "Couldn't load suggestions. Try again.",
    authorFallback: "unknown author",
    clear: "Clear search",
    clearShort: "Clear",
    close: "Close search",
    descriptionPrefix: "in",
    "empty.description": "Try a different word or phrase.",
    "empty.title": "No messages found",
    "error.description": "Change the query or reopen search to try again.",
    "error.title": "Couldn't load results",
    "error.retry": "Try again",
    "error.retrying": "Trying again...",
    "idle.description":
      "Type at least {minLength} characters or add a filter to search this wave.",
    "idle.title": "Ready to search",
    inputDescription:
      "Type at least {minLength} characters or add a filter to search messages in {waveName}.",
    inputLabel: "Search messages in {waveName}",
    loadMore: "Load more",
    loadingMore: "Loading...",
    "loading.description": "Looking through {waveName}.",
    "loading.title": "Searching messages",
    placeholder: "Search messages",
    "result.openInWave": "Open message {serialNo} by {author} in {wave}",
    "result.open": "Open message {serialNo} by {author}",
    "result.checked": "Checked task",
    "result.emoji": "Emoji {shortcode}",
    "result.imageFallback": "image",
    "result.mediaOnly": "Message with media or an attachment",
    "result.serial": "Message #{serialNo}",
    "result.unavailable": "Message by {author} cannot be opened",
    "result.unchecked": "Unchecked task",
    "results.count.one": "{count} result",
    "results.count.few": "{count} results",
    "results.count.other": "{count} results",
    "results.queryPrefix": "for",
    "results.status.one": '{count} result for "{query}"',
    "results.status.few": '{count} results for "{query}"',
    "results.status.other": '{count} results for "{query}"',
    searchAll: "Search all 6529",
    "filters.after": "After",
    "filters.authorPlaceholder": "Search wave authors",
    "filters.authorResults": "Wave authors",
    "filters.before": "Before",
    "filters.clear": "Clear filters",
    "filters.clearAuthor": "Clear author",
    "filters.close": "Close filters",
    "filters.from": "From",
    "filters.invalidRange": '"After" must be earlier than "Before".',
    "filters.loadingAuthors": "Loading authors...",
    "filters.noAuthors": "No matching authors in this wave.",
    "filters.open": "Filters",
    "filters.removeAfter": "Remove after date filter {date}",
    "filters.removeAuthor": "Remove author filter {author}",
    "filters.removeBefore": "Remove before date filter {date}",
    "filters.title": "Search filters",
    "results.filtersApplied": "Filters applied",
    title: "Search messages",
  } as const
);

const WAVE_PREVIEW_MESSAGES = objectMessages("waves.preview", {
  level: "Level {level}",
  "drops.one": "{count} Drop",
  "drops.other": "{count} Drops",
  joined: "{count} Joined",
} as const);

const PROFILE_ACTIVITY_RATE_MESSAGES = objectMessages("profileActivity.rate", {
  runningTotal: "(total {total})",
  "matter.waveRep": "Wave REP",
} as const);

const ABOUT_TECH_MESSAGES = objectMessages("about.tech", {
  "metadata.title": "Tech",
  "metadata.description": "About",
  "index.eyebrow": "About / Tech",
  "index.title": "Tech Updates",
  "index.intro":
    "This is a current casual area for longer 6529 tech updates: repo work, bot notes, release context, and build reports that are too large for a single wave drop.",
  "index.longUpdates":
    "Long updates, repo analysis, bot context, and links back into the wave conversation.",
  "index.liveActivity":
    "{followTheRepo} is the dev team's live chat. Anyone can read it, and its subwaves carry the deploy and GitHub PR feeds. This page is the linkable longer-form shelf beside it.",
  "index.followTheRepo": "Follow The Repo",
  "index.activeTechnicalNotes": "Active Technical Notes",
  "index.authChanges": "Auth changes",
  "index.walletAuthenticationTitle": "Wallet authentication upgrade",
  "index.walletAuthenticationDescription":
    "What is changing with the new secure session, why users may be asked to upgrade, and what to expect during rollout.",
  "index.reportsEyebrow": "Index",
  "index.reportsTitle": "Reports",
  "index.openLatestReport": "Open latest report",
  "index.prsCovered": "PRs Covered",
  "notes.walletAuthentication.ariaLabel":
    "Wallet authentication upgrade: what is changing with the new secure session",
  "report.total": "Total",
  "report.repos": "Repos",
  "report.daily": "Daily",
  "report.prCount": "{count} PRs",
  "report.repoSummary": "{focus}. {count} PRs, {stateSummary}.",
  "report.liveActivity":
    "For live updates, see {followTheRepo}, the dev team's live chat. Anyone can read it, and its subwaves carry the deploy and GitHub PR feeds.",
  "report.tocDescription":
    "This report is split by repository. Use this index to jump directly to the area you want, or read through from the frontend app work into backend, Stream contracts, Safe app hardening, and review bot updates.",
  "walletAuth.metadata.title": "Wallet Authentication Update",
  "walletAuth.metadata.description":
    "A simple explanation of the new 6529 wallet authentication session.",
  "walletAuth.backToTech": "Back to Tech",
  "walletAuth.eyebrow": "Wallet Authentication",
  "walletAuth.title": "Wallet Authentication Update",
  "walletAuth.lead":
    "6529 is moving wallet sign-in to a newer secure session. Most people only need to sign once when they are prompted.",
  "walletAuth.whatIsChanging.title": "What is changing",
  "walletAuth.whatIsChanging.identity":
    "Your wallet is still your identity. The update changes the browser session that 6529 creates after you sign in.",
  "walletAuth.whatIsChanging.session":
    "The new session is easier to refresh, easier to revoke, and better for sharing a connection with your own devices.",
  "walletAuth.whatToDo.title": "What you need to do",
  "walletAuth.whatToDo.upgrade":
    "If you see the {prompt} prompt, connect the same wallet and sign the message.",
  "walletAuth.whatToDo.prompt": "Upgrade Authentication",
  "walletAuth.whatToDo.noGas":
    "The signature does not cost gas and does not send a transaction.",
  "walletAuth.whatToDo.reminder":
    "If you choose {action}, you can still upgrade from your profile menu.",
  "walletAuth.whatToDo.reminderAction": "Remind me later",
  "walletAuth.whyNow.title": "Why you may see this prompt",
  "walletAuth.whyNow.deadline":
    "Some older sessions can keep working until the upgrade deadline. During that time, 6529 may remind you to upgrade before the older session expires.",
  "walletAuth.whyNow.features":
    "Some newer features, including mobile connection sharing, need the new session before they can work.",
  "walletAuth.same.title": "What stays the same",
  "walletAuth.same.profile": "Your wallet address and profile do not change.",
  "walletAuth.same.assets": "You do not need to move tokens or assets.",
  "walletAuth.same.desktop":
    "The 6529 Desktop app continues using the existing connection flow during this rollout.",
  "walletAuth.builders.title": "Building with the API",
  "walletAuth.builders.body":
    "External clients should use the session-v2 API authentication guide instead of the user upgrade notes on this page.",
  "walletAuth.builders.link": "Open API authentication guide",
} as const);

const REVIEWBOT_USAGE_MESSAGES = objectMessages("reviewbotUsage", {
  "header.eyebrow": "Open Data",
  "header.title": "6529bot Usage",
  "header.description":
    "Public AI review activity across configured 6529 repositories.",
  "status.loading": "Loading 6529bot usage data.",
  "status.loaded":
    "6529bot usage data loaded. {reviewRuns} review runs across {dailyRows} daily rows.",
  "metrics.reviewRuns": "Review Runs",
  "metrics.uniquePrs": "Unique PRs",
  "metrics.estimatedSpend": "Estimated Spend",
  "metrics.averageRun": "Avg / Run",
  "metrics.averagePr": "Avg / PR",
  "metrics.tokens": "Tokens",
  "metrics.budgetSkips": "Budget Skips",
  "analysis.title": "Cost Analysis",
  "analysis.budgetSkipRate": "Budget Skip Rate",
  "analysis.averageTokensRun": "Avg Tokens / Run",
  "analysis.averageTokensPr": "Avg Tokens / PR",
  "analysis.topRepo": "Top Repo",
  "analysis.topProvider": "Top Provider",
  "analysis.topReviewType": "Top Review Type",
  "sections.dailyUsage": "Daily Usage",
  "sections.repositories": "Repositories",
  "sections.providersModels": "Providers and Models",
  "sections.reviewTypes": "Review Types",
  "columns.day": "Day",
  "columns.repository": "Repository",
  "columns.providerModel": "Provider and Model",
  "columns.reviewType": "Review Type",
  "columns.runs": "Runs",
  "columns.spend": "Spend",
  "columns.average": "Avg",
  "columns.tokens": "Tokens",
  "columns.skips": "Skips",
  "table.rows": "{count} rows",
  "table.scrollableLabel": "{title} table, scrollable",
  "table.empty": "No usage recorded.",
  window: "Window: {from} to {to}",
  "unavailable.title": "Usage Data Unavailable",
  "values.none": "None",
  "values.unknown": "unknown",
  "values.topCost": "{name} ({cost}, {percent})",
} as const);

const ATTACHMENT_MESSAGES = namespaceMessages("attachment", [
  ["pdf.pages", "PDF pages"],
  ["pdf.pageHeading", "Page {page}"],
  ["pdf.loading", "Loading PDF…"],
  ["pdf.loadingPage", "Loading page…"],
  [
    "pdf.error",
    "This PDF could not be previewed. Try again or open the full PDF.",
  ],
  [
    "pdf.tooLarge",
    "This PDF is too large for this preview. Open the full PDF to read it.",
  ],
  [
    "pdf.password",
    "This PDF requires a password. Open the full PDF to read it.",
  ],
  ["pdf.open", "Open full PDF"],
  ["pdf.retry", "Try again"],
  ["pdf.page", "Page {page} of {total}"],
  ["safety.ariaLabel", "Scanned and validated attachment"],
  ["safety.badge", "Scanned and validated"],
  ["safety.heading", "Attachment safety"],
  ["safety.hideDetails", "Hide safety details"],
  ["safety.sha256", "SHA-256"],
  ["safety.size", "Size {size}"],
  ["safety.viewDetails", "View safety details"],
] as const);

const COMMON_MESSAGES = objectMessages("common", {
  back: "Back",
  close: "Close",
  expandEditor: "Expand editor",
  expandSheet: "Expand sheet",
  collapseSheet: "Collapse sheet",
} as const);

const IDENTITY_FILTER_MESSAGES = objectMessages("identityFilter", {
  add: "Add",
  addAriaLabel: "Add identity filter",
  apply: "Done",
  clearAll: "Clear all",
  description:
    "Add handles, ENS names, or wallet addresses. Results update as filters change.",
  duplicate: "That identity is already included.",
  empty: "No identity filters added. Showing everyone.",
  inputLabel: "Handle, ENS name, or wallet address",
  open: "Filter by identity",
  placeholder: "Handle, ENS, or wallet address",
  remove: "Remove {identity} from filters",
  removeTooltip: "Clear",
  "selected.one": "{count} identity selected",
  "selected.other": "{count} identities selected",
  title: "Filter by identity",
} as const);

const DELEGATION_REGISTER_MESSAGES = objectMessages("delegation.register", {
  title: "Register Delegation",
  titleAsManager: "Register Delegation as Delegation Manager",
  description:
    "Register utility rights for another wallet. NFTs stay in the delegator wallet.",
  closeTitle: "Delegation",
  "delegator.label": "Delegator",
  "delegator.tooltip": "Address registering the delegation",
  "manager.label": "Delegation Manager",
  "manager.tooltip": "Address executing the delegation",
  "delegate.label": "Delegate Address",
  "delegate.tooltip": "Delegate to Address e.g. your hot wallet",
  "useCase.label": "Use Case",
  "useCase.tooltip": "Delegation Use Case",
  "useCase.placeholder": "Select Use Case",
  "useCase.option": "#{number} - {name}",
  "expiry.label": "Expiry Date",
  "expiry.tooltip": "Expiry date for delegation (optional)",
  "expiry.never": "Never",
  "expiry.selectDate": "Select Date",
  "tokens.label": "Tokens",
  "tokens.tooltip": "Tokens involved in the delegation (optional)",
  "tokens.all": "All",
  "tokens.selectTokenId": "Select Token ID",
  "supportedUseCases.note":
    "Note: The currently supported use cases on 6529.io are: #1 - All, #2 - Minting/Allowlist, #3 - Airdrops",
  "supportedUseCases.link":
    "Which use cases are supported? (opens in a new tab)",
  "submit.progressTitle": "Registering Delegation",
  "submit.label": "Register Delegation",
  "error.collection": "Missing or invalid Collection",
  "error.useCase": "Missing or invalid Use Case",
  "error.address": "Missing or invalid Address",
  "error.ownWallet": "Invalid Address - cannot delegate to your own wallet",
  "error.tokenId": "Missing or invalid Token ID",
} as const);

const OPEN_DATA_DOWNLOAD_MESSAGES = objectMessages("openData.downloads", {
  pageTitle: "{title} Downloads",
  "royalties.title": "Royalties",
  loading: "Loading downloads...",
  loadError: "Failed to load community downloads. Please try again.",
  "columns.date": "Date",
  "columns.link": "Link",
  "columns.tokenId": "Token ID",
} as const);

const DATE_PICKER_MESSAGES = objectMessages("datePicker", {
  utcNote: "Dates are in UTC. The latest date you can select is today in UTC.",
  afterTodayError: "Dates cannot be later than today in UTC.",
} as const);

const MEME_DATA_TABLE_MESSAGES = objectMessages("memeData", {
  "heading.gas": "Meme Gas",
  "heading.accounting": "Meme Accounting",
  "collection.label": "Collection",
  "collection.theMemes": "The Memes",
  "collection.memeLab": "Meme Lab",
  "filters.artist": "Artist",
  "filters.period": "Period",
  "filters.all": "All",
  "filters.primarySales": "Primary Sales",
  "filters.customBlocks": "Custom Blocks",
  "filters.date.today": "Today",
  "filters.date.yesterday": "Yesterday",
  "filters.date.lastSevenDays": "Last 7 Days",
  "filters.date.monthToDate": "Month to Date",
  "filters.date.lastMonth": "Last Month",
  "filters.date.yearToDate": "Year to Date",
  "filters.date.lastYear": "Last Year",
  "filters.date.all": "All",
  "filters.date.customDates": "Custom Dates",
  "filters.blocks.both": "from block: {from} to block: {to}",
  "filters.blocks.from": "from block: {from}",
  "filters.blocks.to": "to block: {to}",
  "filters.dates.both": "from: {from} to: {to}",
  "filters.dates.from": "from: {from}",
  "filters.dates.to": "to: {to}",
  download: "Download",
  "columns.memeCardCount": "Meme Card (x{count})",
  "columns.memeLabCardCount": "Meme Lab Card (x{count})",
  "columns.artist": "Artist",
  "columns.gasEth": "Gas (ETH)",
  "columns.volume": "Volume",
  "columns.primaryProceeds": "Primary Proceeds",
  "columns.royalties": "Royalties",
  "columns.effectiveRoyalty": "Effective Royalty %",
  "columns.artistSplit": "Artist Split",
  total: "TOTAL",
  "gas.loadError": "Error: Failed to load gas data. Please try again.",
  "gas.empty": "No gas info found for selected dates",
  "royalties.loadError":
    "Error: Failed to load royalties data. Please try again.",
  "royalties.empty": "No royalties found for selected dates",
  ethFootnote: "All values are in ETH",
  "tooltip.primaryProceeds.label": "About primary proceeds",
  "tooltip.primaryProceeds.description":
    "Total Minter payments less the Manifold fee",
  "tooltip.artistSplit.label": "About the artist split",
  "tooltip.artistSplit.primaryMemeLab":
    "Primary mint revenues in Meme Lab are split between the artist and the collection solely at the artist's discretion.",
  "tooltip.artistSplit.secondaryMemeLab":
    "Secondary royalties in Meme Lab are split between the artist and the collection solely at the artist's discretion.",
  "tooltip.artistSplit.primaryMemes":
    "Primary mint revenues in The Memes are split 50:50 between the artist and the collection.",
  "tooltip.artistSplit.secondaryMemes":
    "Secondary royalties in The Memes are split 50:50 between the artist and the collection.",
  "tooltip.artistSplit.customArrangements":
    "6529 and 6529er have custom arrangements not reflected here for simplicity.",
  "token.manualSaleNote":
    "Figures not easily calculable as card was sold manually",
} as const);

const TOKEN_NUMBER_MESSAGE = "Token #{tokenId}";

/**
 * en-US source copy that every page bundles. Feature namespaces that only some
 * pages need live in `@/i18n/namespaces` instead; `en-US.complete.ts` combines
 * both into the complete dictionary.
 */
export const EN_US_ROOT_MESSAGES = {
  "user.profile.identity.statements.copied": "Copied!",
  ...interfaceControlsMessages,
  "languageNotice.title": "Translations are in beta",
  "languageNotice.warning":
    "There may be translation errors. Before signing, voting or sending funds, check the details in English.",
  "languageNotice.english": "Switch to English (US)",
  "waves.tabs.scrollLeft": "Scroll wave sections left",
  "waves.tabs.scrollRight": "Scroll wave sections right",
  "customSnapshot.addWallets.title": "Add wallets",
  "customSnapshot.addWallets.capacity":
    "Each custom snapshot supports up to {limit} wallets. Larger lists are split automatically.",
  "customSnapshot.addWallets.batchLimit":
    "You can add up to {limit} wallets in one batch.",
  "customSnapshot.addWallets.summary":
    "Wallets added: {wallets}. Custom snapshots to create: {snapshots}.",
  "customSnapshot.addWallets.warning":
    "Batch limit exceeded. Maximum wallets per batch: {limit}.",
  "drop.upload.fileLabel": "{extension} file: {name}",
  "groups.creator.profilePicture": "Group creator profile picture",
  "groups.members.profilePicture": "Profile picture for {name}",
  "groups.members.selectedPicture": "Profile picture for selected profile",
  "identityFilter.clearAllTooltip": "Clear All",
  "identityFilter.clearSearch": "Clear all wallet filters from search",
  "identityFilter.removeFromSearch": "Remove {identity} from search",
  "network.actions.active": "{label} (active)",
  "notifications.reactions.new": "New reactions",
  "profile.pictureLabel": "{name} profile picture",
  "profile.tooltip.generic": "User profile",
  "profile.tooltip.named": "User profile for {name}",
  "profile.viewAuthor": "View author profile",
  "profile.viewHandle": "View @{handle}",
  "waves.featuredFallback": "Featured wave",
  "waves.imageFallback": "Wave picture",
  "waves.mentionAvatar": "Wave {name} avatar",
  "waves.namedImage": "Wave {name}",
  "waves.openFeatured": "Open featured wave",
  "drop.attachments.options": "Attachment options",
  "header.moreActions": "More header actions",
  "mappingTools.dropFile": "Drag and drop your file here, or click to upload",
  "mappingTools.uploadCsvFile": "Upload CSV file",
  "mappingTools.uploadFile": "Upload File",
  "navigation.serviceStatus": "Status",
  "navigation.sidebar.closeOverlay": "Close menu overlay",
  "navigation.sidebar.desktop": "Desktop navigation",
  "navigation.sidebar.primary": "Primary sidebar",
  "navigation.sidebar.toggleRight": "Toggle right sidebar",
  "profile.avatar.fileSizeError": "File size must be {limit} or less",
  "profile.search.suggestions": "Profile suggestions",
  "rep.categories.globalSections": "Global REP category sections",
  "rep.categories.loadingOverview": "Loading category overview",
  "toast.dismissNotification": "Dismiss notification",
  "waves.vote.choosePositive": "Choose positive votes",
  "navigation.skipToMain": "Skip to main content",
  "groups.ratings.updateFailedTitle": "Couldn't update group members' ratings.",
  "waves.curation.submitFailedTitle": "Couldn't submit this curation drop.",
  "waves.drop.actions.markUnreadFailedTitle":
    "Couldn't mark this drop as unread.",
  "waves.drop.actions.markUnreadFailedDetails": "Could not mark as unread.",
  "memes.submission.failedTitle": "Couldn't submit this artwork.",
  "memes.submission.failed": "Submission failed. Please try again.",
  "waves.quorumProposal.submitFailedTitle": "Couldn't submit this proposal.",
  "common.pleaseTryAgain": "Please try again.",
  "common.submit": "Submit",
  "common.avatar": "{name} avatar",
  "common.avatarPossessive": "{name}'s avatar",
  "common.profilePicture": "{name}'s profile picture",
  "common.noResults": "No results",
  "common.copy": "Copy",
  "common.copied": "Copied",
  "common.view": "View",
  "common.open": "Open",
  "common.markAsUnread": "Mark as unread",
  "common.loadMore": "Load more",
  "waves.loadingWaves": "Loading waves...",
  "waves.unableToLoad": "Unable to load your waves",
  "waves.waveDetails": "Wave details for {name}",
  "waves.openDrop": "Open drop",
  "waves.openNumberedDrop": "Open Drop #{number}",
  "common.copyTokenSelection": "Copy token selection",
  "common.processing": "Processing",
  "common.nextStep": "Next",
  "common.retry": "Retry",
  "common.apply": "Apply",
  "common.select": "Select",
  "common.yes": "Yes",
  "common.no": "No",
  "common.search": "Search",
  "common.clear": "Clear",
  "common.description": "Description",
  "common.copyLink": "Copy link",
  "common.openLink": "Open link",
  "common.loading": "Loading…",
  "waves.metadata.addTitle": "Add title",
  "waves.metadata.category": "Category",
  "waves.metadata.addMetadata": "Add metadata",
  "waves.metadata.dropTitle": "Drop title",
  "common.save": "Save",
  "common.saving": "Saving...",
  "common.edit": "Edit",
  "common.more": "More",
  "common.moreActions": "More actions",
  "common.unavailable": "Unavailable",
  "common.tryAgain": "Try again",
  "common.remove": "Remove",
  "common.add": "Add",
  "common.closeModal": "Close modal",
  "common.cancel": "Cancel",
  "common.confirm": "Confirm",
  "drop.media.previousImage": "Previous image",
  "drop.media.nextImage": "Next image",
  "drop.previousPart": "Previous part",
  "drop.nextPart": "Next part",
  "artworkAlerts.label": "Artwork alerts",
  "artworkAlerts.on": "On",
  "artworkAlerts.off": "Off",
  "artworkAlerts.saving": "Please wait…",
  "artworkAlerts.mainStage":
    "Get notified when this artist submits to The Memes Main Stage.",
  "artworkAlerts.enabled": "Artwork alerts are on.",
  "artworkAlerts.disabled": "Artwork alerts are off.",
  "artworkAlerts.retry": "Try again",
  "artworkAlerts.saveFailed": "Couldn’t save artwork alerts.",
  "artworkAlerts.tryAgain": "Please try again.",
  "artworkAlerts.sessionChanged": "Your session changed. Please try again.",
  "artworkAlerts.notification":
    "{artist} submitted {artwork} to {competition}.",
  "artworkAlerts.untitled": "untitled artwork",
  "emoji.picker.label": "Emoji picker",
  "emoji.picker.openLabel": "Open emoji picker",
  "emoji.picker.closeLabel": "Close emoji picker",
  "emoji.picker.loading": "Loading emoji picker...",
  "emoji.picker.unavailable": "Emoji picker is unavailable.",
  "waves.historyGap.load": "Load more messages",
  "waves.historyGap.loaded": "More messages loaded",
  "waves.historyGap.loading": "Loading more messages…",
  "waves.historyGap.retry": "Could not load messages. Try again",

  ...NOTIFICATIONS_INBOX_MESSAGES,
  ...VOTING_CREDIT_RETURN_MESSAGES,
  "tokenList.thumbnail.loading": "Loading thumbnail",
  "tokenList.thumbnail.failed": "Failed to load thumbnail",
  "tokenList.thumbnail.error": "Load Error",
  "tokenList.thumbnail.tokenId": "#{tokenId}",
  "header.menu.open": "Open menu",
  "header.menu.close": "Close menu",
  "header.navigation.loading": "Loading navigation…",
  "messages.loading": "Loading messages",
  // The header and the drop actions menu link to artwork documentation from
  // any page; the rest of its copy is @/i18n/namespaces/artwork-documentation.
  "artworkDocumentation.title": "Artwork documentation",
  "artworkDocumentation.myWorks": "My artwork documentation",
  "waves.information.avatarLabel": "Open wave details",
  "waves.information.members": "Members",
  "waves.information.discardMessage": "Your unsaved changes will be lost.",
  "waves.information.discardTitle": "Discard changes?",
  "waves.information.turnOffChat": "Turn off chat?",
  "waves.information.turnOffChatMessage":
    "Members will no longer be able to send chat messages. You can turn chat back on here.",
  "waves.information.turnOffChatAction": "Turn off chat",
  "waves.information.choosePicture": "Choose photo",
  "waves.information.picturePreview": "Wave picture preview",
  "waves.information.open": "About {name}",
  ...additionalActionMessages,
  ...EN_DROP_REQUIREMENT_MESSAGES,
  ...EN_US_DROP_METADATA_MESSAGES,
  "delegation.consolidation.instructions.title":
    "Every pair of wallets · both directions",
  "delegation.consolidation.instructions.steps":
    "A consolidation holds up to {limit} wallets. Each wallet registers a link to every other wallet, so every wallet signs and needs ETH for gas.",
  "delegation.consolidation.instructions.guided":
    "Use guided setup: one transaction per wallet, in the safe order",
  "delegation.consolidation.instructions.publicLink":
    "Anyone can see that these wallets are linked. Existing profile data may be combined.",
  "drop.composer.image": "Image",
  "drop.composer.selectImage": "Select image",
  "drop.composer.removeImage": "Remove image",
  "drop.composer.uploadingImage": "Uploading image…",
  "drop.upload.avifMismatch":
    "The image content does not match its file type. Export it again with the correct extension.",
  "drop.upload.animatedAvif":
    "Animated AVIF is not supported. Export a still AVIF image or use GIF.",
  "drop.upload.chooseFiles": "Upload media",
  "drop.upload.preparingFile": "Preparing {file}",
  "drop.upload.preparing": "Preparing image…",
  "drop.upload.fileLimit":
    "A drop can contain up to {count} files. Extra files were not added.",
  "drop.upload.duplicatesSkipped": "Duplicate files were skipped.",
  "drop.upload.unsupported": "Unsupported file: {files}",
  "drop.upload.acceptedFormats":
    "Supported formats: {formats}. AVIF still images only.",
  "drop.upload.dropHere": "Drop files here",
  "drop.upload.invalidFile": "Could not add {file}",
  "drop.upload.empty": "Choose a file that is not empty.",
  "drop.upload.tooLarge": "Media files must be 500 MB or smaller.",
  "drop.upload.tooLargeLimit": "Media files must be {limit} or smaller.",
  "drop.upload.tooLargeNoLimit":
    "This file is larger than the upload limit. Choose a smaller file.",
  "drop.upload.limitReached":
    "You have reached the upload limit for the last 24 hours. Try again later.",
  "drop.upload.imageTooLarge":
    "Image files must be {limit} MiB or smaller. Export a smaller image and try again.",
  "drop.upload.submitFailed": "Couldn't submit this drop.",
  "drop.upload.tryAgain": PLEASE_TRY_AGAIN,
  "drop.upload.unsupportedType": "File type not supported.",
  "drop.upload.uploadFailed": "Error uploading file. Please try again.",
  "drop.upload.attachmentValidationFailed":
    "{file} failed attachment validation.",
  "drop.upload.imagePreview": "Preview of {file}",
  "drop.upload.removeFile": "Remove file",

  "nftNavigation.previous.ariaLabel": "Previous NFT",
  "nftNavigation.previous.title": "Previous Card",
  "nftNavigation.next.ariaLabel": "Next NFT",
  "nftNavigation.next.title": "Next Card",
  "profile.metadata.unavailable.title": "Profile temporarily unavailable",
  "profile.metadata.unavailable.description":
    "This public profile could not be loaded.",
  "profile.metadata.pathTitle": "{display} - {pathTitle}",
  "profile.metadata.title": "{pageTitle} | 6529.io",
  "profile.metadata.description":
    "Explore {display}'s public identity and activity.",
  "profile.metadata.ogImageAlt": "{display} profile social card",
  "waves.pageMetadata.title": "{waveName} | Brain",
  "waves.pageMetadata.publicDescription": "Explore {waveName}, a public Wave.",
  "waves.pageMetadata.privateDescription": "Explore this Wave.",
  "waves.pageMetadata.ogImageAlt": "{waveName} wave social card",
  "nft.metadata.itemTitle": "{name} | {collection}",
  "nft.metadata.description": "{name} · {collection}",
  "nft.metadata.descriptionWithArtist": "{name} · {artist} · {collection}",
  "memes.proposalFrame.enable": "Add a proposal card frame (optional)",
  "memes.proposalFrame.description":
    "This card has plans. Add an animated border that says this is a proposal and the artwork may change. Your media will be embedded in an HTML artwork.",
  "memes.proposalFrame.orientation": "Frame orientation",
  "memes.proposalFrame.portrait": "Vertical",
  "memes.proposalFrame.landscape": "Horizontal",
  "memes.proposalFrame.preview": "Proposal frame preview",
  "memes.proposalFrame.artwork": "Proposal artwork",
  "memes.proposalFrame.missingTitle":
    "Add an artwork title before creating the proposal frame.",
  "memes.proposalFrame.publishError":
    "Unable to prepare the proposal card. Please try again.",
  "memes.proposalFrame.missingPreview":
    "Add a preview image for this proposal card.",
  "memes.proposalFrame.previewError":
    "Unable to prepare the proposal frame preview. Please try again.",
  "singleDrop.share": "Share",
  "singleDrop.shareLabel": "Share drop",
  "singleDrop.shared": "Link shared",
  "singleDrop.close": "Close",
  "singleDrop.closeLabel": "Close panel",
  "singleDrop.loading": "Loading…",
  "singleDrop.loadError": "This content could not be loaded.",
  "singleDrop.showChat": "Show chat",
  "singleDrop.hideChat": "Hide chat",
  "singleDrop.chatLabel": "Drop chat",
  "singleDrop.closeChat": "Close chat",
  ...artworkShareMessages,
  ...pageShareMessages,
  ...COLLECT_SHARED_MESSAGES,
  "nftActivity.loading": "Loading NFT activity…",
  "nftActivity.error": "Could not load NFT activity.",
  "nftActivity.moreError": "Could not load more NFT activity.",
  "nftActivity.retry": "Try again",
  "nftActivity.empty": "No NFT activity found.",
  "nftActivity.notAvailable": "Not available",
  "nftActivity.tableLabel": "NFT activity",
  "nftActivity.cardTitle": "Card Activity",
  "nftActivity.action": "Action",
  "nftActivity.item": "Item",
  "nftActivity.maker": "From / maker",
  "nftActivity.recipient": "To / recipient",
  "nftActivity.totalPrice": "Total",
  "nftActivity.date": "Date",
  "nftActivity.collectionWide":
    "Collection-level order · card eligibility varies",
  "nftActivity.quantity": "Quantity {quantity}",
  "nftActivity.token": TOKEN_NUMBER_MESSAGE,
  "nftActivity.observedStatus": "Observed status",
  "nftActivity.providerEvent": "Observed provider event",
  "nftActivity.providerStatus": "Confirmed by provider status",
  "nftActivity.elapsedExpiry": "Expired at the stated order time",
  "nftActivity.scrollRegion": "Scrollable NFT activity table",
  "nftActivity.transactionLink":
    "View transaction on Etherscan (opens in a new tab)",
  "nftActivity.marketHistory":
    "Marketplace actions are available from {date}; earlier on-chain history may still appear.",
  "nftActivity.loadingMore": "Loading more…",
  "nftActivity.loadMore": "Load more",
  "nftActivity.collections.memes": "The Memes",
  "nftActivity.collections.memeLab": "Meme Lab",
  "nftActivity.collections.gradients": "6529 Gradient",
  "nftActivity.collections.nextgen": "NextGen",
  "nftActivity.actions.sale": "Sold",
  "nftActivity.actions.purchase": "Purchased",
  "nftActivity.actions.mint": "Minted",
  "nftActivity.actions.airdrop": "Airdropped",
  "nftActivity.actions.transfer": "Transferred",
  "nftActivity.actions.burn": "Burned",
  "nftActivity.actions.listing": "Listed",
  "nftActivity.actions.offer": "Offer",
  "nftActivity.actions.cancellation": "Cancelled",
  "nftActivity.actions.expiration": "Expired",
  "nftActivity.actions.invalidation": "Invalidated",
  "nftActivity.actions.revalidation": "Revalidated",
  "nftActivity.actions.fulfilled": "Order filled",
  "nftActivity.actions.unknown": "Unknown action ({action})",
  "nftActivity.filters.collection": "Collection",
  "nftActivity.filters.type": "Activity type",
  "nftActivity.filters.all": "All activity",
  "nftActivity.filters.airdrops": "Airdrops",
  "nftActivity.filters.mints": "Mints",
  "nftActivity.filters.sales": "Sales",
  "nftActivity.filters.purchases": "Purchases",
  "nftActivity.filters.transfers": "Transfers",
  "nftActivity.filters.burns": "Burns",
  "nftActivity.filters.listings": "Listings",
  "nftActivity.filters.offers": "Offers",
  "nftActivity.filters.cancellations": "Cancellations",
  "nftActivity.filters.expirations": "Expirations",
  "nftActivity.filters.invalidations": "Invalidations",
  "nftActivity.filters.revalidations": "Revalidations",
  ...appWalletRecoveryFilesMessages,
  "nftPicker.address.label": "Select collection",
  "nftPicker.address.placeholder": "Paste an Ethereum contract address…",
  "nftPicker.address.help":
    "Paste the collection's Ethereum contract address (0x…). Collection-name search is unavailable.",
  "nftPicker.address.invalid":
    "Enter a valid Ethereum contract address: 0x followed by 40 hexadecimal characters.",
  "nftPicker.address.loading": "Looking up collection…",
  "nftPicker.address.error": "Could not load this collection. Try again.",
  "nftPicker.address.notFound":
    "No collection metadata found for this address. Check the address and try another.",
  "nftPicker.address.unsupported":
    "Only ERC-721 collections can be selected here.",
  "nftPicker.address.found": "Select the collection below to continue.",
  "nftPicker.address.retry": "Try again",
  "profilePreferences.title": "Profile Preferences",
  "profilePreferences.button": "Preferences",
  "profilePreferences.loading": "Loading profile preferences",
  "profilePreferences.loadError":
    "Couldn’t load profile preferences. Please try again.",
  "profilePreferences.save": "Save",
  "profilePreferences.saving": "Saving…",
  "profilePreferences.saveSuccess": "Profile preferences saved.",
  "profilePreferences.saveProfileChanged":
    "The active profile changed during the save. Check your profile and try again.",
  "profilePreferences.saveError":
    "Couldn’t save profile preferences. Please try again.",
  "profilePreferences.dm.heading": "Who can start a direct message with me?",
  "profilePreferences.dm.linkLabel": "Message preferences",
  "profilePreferences.dm.description":
    "This controls who can start a conversation with you or add you to an encrypted group. You can still use chats you already share.",
  "profilePreferences.dm.EVERYONE.label": "Everyone",
  "profilePreferences.dm.EVERYONE.description":
    "Any profile can start a new conversation with you.",
  "profilePreferences.dm.PEOPLE_I_FOLLOW.label": "People I follow",
  "profilePreferences.dm.PEOPLE_I_FOLLOW.description":
    "Only profiles you follow can start a new conversation with you.",
  "profilePreferences.dm.NOBODY.label": "Nobody",
  "profilePreferences.dm.NOBODY.description":
    "No one can start a new conversation with you.",
  "profilePreferences.dm.GROUP_MEMBERS.label": "People who meet my criteria",
  "profilePreferences.dm.GROUP_MEMBERS.description":
    "Set rules such as level, TDH, REP, NIC, NFT ownership or specific profiles.",
  "profilePreferences.dm.blockNote":
    "Profiles you block can never start a new conversation with you, whichever option you choose.",
  "profilePreferences.dm.group.setCriteria": "Set criteria",
  "profilePreferences.dm.group.editCriteria": "Edit criteria",
  "profilePreferences.dm.group.done": "Done",
  "profilePreferences.dm.group.required": "Add criteria to save this option.",
  "profilePreferences.dm.group.unavailable":
    "Your saved criteria are unavailable. Until you save new criteria, only people you follow can start a new conversation with you.",
  "profilePreferences.dm.group.allowFollowed":
    "People I follow can always message me",
  "profilePreferences.dm.group.allowFollowedDescription":
    "Profiles you follow can start a conversation even if they don’t meet your criteria.",
  "profilePreferences.dm.group.dialogTitle": "Who can message you",
  "profilePreferences.dm.group.dialogDescription":
    "Set the criteria people need to meet to contact you.",
  "profilePreferences.dm.group.suggestedName": "Can message me",
  "profilePreferences.dm.group.createErrorTitle":
    "Couldn’t save your criteria.",
  "profilePreferences.dm.group.createError": PLEASE_TRY_AGAIN,
  "directMessageAdmission.notAccepting":
    "@{handle} doesn’t accept new direct messages.",
  "directMessageAdmission.peopleIFollowOnly":
    "@{handle} only accepts new direct messages from people they follow.",
  "directMessageAdmission.groupMembersOnly":
    "@{handle} only accepts new direct messages from members of a group they chose.",
  "directMessageAdmission.senderBlockedRecipient":
    "You blocked @{handle}. Unblock them to start a new direct message.",
  "profilePreferences.dm.createRetry": PLEASE_TRY_AGAIN,
  "profilePreferences.notifications.heading": "Notifications",
  "profilePreferences.notifications.linkLabel": "Notification preferences",
  "profilePreferences.notifications.description":
    "Choose between All and Essential notifications.",
  "profilePreferences.notifications.ALL.label": "All",
  "profilePreferences.notifications.ALL.description":
    "Essential security and account notifications, plus the optional categories selected below.",
  "profilePreferences.notifications.ESSENTIAL_ONLY.label": "Essential",
  "profilePreferences.notifications.ESSENTIAL_ONLY.description":
    "Security and account notifications only.",
  "profilePreferences.notifications.paused": "Paused",
  "profilePreferences.notifications.category.direct_messages":
    "Direct messages and wave activity",
  "profilePreferences.notifications.category.mentions_replies_quotes":
    "Mentions, replies, and quotes",
  "profilePreferences.notifications.category.reactions_votes_boosts":
    "Reactions, votes, and boosts",
  "profilePreferences.notifications.category.new_followers": "New followers",
  "profilePreferences.notifications.category.rep_and_nic":
    "REP and NIC updates",
  "profilePreferences.notifications.category.subscription_coverage":
    "Subscription coverage",
  "profilePreferences.notifications.deviceNote":
    "Push notifications are managed separately on each device.",
  "notifications.filter.ariaLabel": "Filter notifications: {selection}",
  "notifications.filter.selected": "{count} selected",
  "notifications.filter.sheetTitle": "Filter notifications",
  "notifications.status.unread": "Unread",
  "notifications.unknownProfile": "Unknown profile",
  "notifications.preview.expand": "Show full drop",
  "notifications.filter.option.mentions": "Mentions",
  "notifications.filter.option.replies": "Replies",
  "notifications.filter.option.identity": "Identity",
  "notifications.filter.option.reactions": "Reactions",
  "notifications.filter.option.invites": "Invites",
  "notifications.filter.option.subscriptions": "Subscriptions",
  "linkPreview.twitter.kind.article": "Article",
  "linkPreview.twitter.kind.post": "Post",
  "linkPreview.twitter.article.provider": "Article on X",
  "linkPreview.twitter.article.read": "Read article: {title}",
  ...IDENTITY_FILTER_MESSAGES,
  ...DELEGATION_REGISTER_MESSAGES,
  ...identityGettingStartedMessages,
  "nextgen.brand": "NextGen",
  "nextgen.navigation.featured": "Featured",
  "nextgen.navigation.collections": "Collections",
  "nextgen.navigation.artists": "Artists",
  "nextgen.navigation.about": "About",
  "nextgen.navigation.featuredAriaLabel": "NextGen featured",
  "nextgen.navigation.sectionsAriaLabel": "NextGen sections",
  "nextgen.token.navigation.viewOwnerCollected": "View {profile}'s collected",
  "nextgen.token.saveOrShareResolution": "Save or share {resolution} image",
  "nextgen.token.downloadResolution": "Download {resolution} image",
  "nextgen.token.downloadImage": "Download token image",
  "nextgen.token.downloadImageOptions": "Download token image options",
  "nextgen.token.saveOrShareOptions": "Save or share options",
  "nextgen.home.byArtist": "by {artist}",
  "nextgen.home.exploreCollection": "Explore Collection",
  "nextgen.home.summary":
    "NextGen is an on-chain generative art NFT contract. It is also a tool to support the ambitious aspirations of the 6529 community in the areas of art experimentation and decentralized social organization.",
  "nextgen.home.learnMore": "Learn More",
  "nextgen.home.exploreNamedCollection": "Explore {collectionName}",
  "nextgen.home.featuredArtist": "Featured Artist",
  "nextgen.home.distributionPlan": "Distribution Plan",
  "nextgen.about.title": "About NextGen",
  "nextgen.about.sections.overallApproach": "Overall Approach",
  "nextgen.about.sections.nativeAllowlists": "Native Allowlists",
  "nextgen.about.sections.nativeDelegation": "Native Delegation",
  "nextgen.about.sections.personalization":
    "Personalization, Customization and Collector Provenance",
  "nextgen.about.sections.extraOnChain": "Extra On-Chain™",
  "nextgen.about.sections.artistProvenance": "Artist Provenance",
  "nextgen.about.sections.randomization": "Multiple Randomization Methods",
  "nextgen.about.sections.phases": "Phases / Periodicity",
  "nextgen.about.sections.mintingSales": "Minting Sales Models",
  "nextgen.about.sections.libraries": "On-Chain Libraries",
  "nextgen.about.sections.moreInformation": "More Information",
  "nextgen.about.sections.collectionsModel": "NextGen Collections Model",
  "nextgen.loadError.tokens": "Tokens could not be loaded.",
  "nextgen.loadError.traits": "Collection traits could not be loaded.",
  "nextgen.loadError.mintOptions": "Mint options could not be loaded.",
  "nextgen.loadError.allowlistProofs": "Allowlist proofs could not be loaded.",
  "nextgen.loadError.burnProof": "The burn proof could not be loaded.",
  "nextgen.loadError.retry": "Try again",
  "auth.sessionUpgrade.action": "Upgrade Authentication",
  "auth.signIn.rateLimited":
    "Too many sign-in attempts. Wait a moment, then try again.",
  "auth.signModal.connectionUpdateRequired": "Connection Update Required",
  "auth.signModal.upgradeAuthentication": "Upgrade Authentication",
  "waves.signIn.post": "Sign in to 6529 to post",
  "waves.signIn.newHere":
    "New here? Sign a message with your wallet to get started.",
  "auth.signModal.authenticationRequest": "Sign in to 6529",
  "auth.signModal.walletAddress": "Wallet address",
  "auth.signModal.noTransaction": "No transaction or gas fees.",
  "auth.signModal.connectionShareLead":
    "This shared connection uses the previous authentication flow. Reshare the connection from a device that is already signed in with the new authentication.",
  "auth.signModal.sessionUpgradeLead":
    "We have upgraded wallet authentication. Sign once to move this connected wallet to the new secure session.",
  "auth.signModal.authLead": "Sign a message to confirm this address is yours.",
  "auth.signModal.connectionSharePrimary":
    "Use connection sharing from an active session-v2 web connection, then open the new shared connection on this device.",
  "auth.signModal.disconnectedUpgradePrimary":
    "Reconnect this wallet and sign once to upgrade this browser session.",
  "auth.signModal.sessionUpgradePrimary":
    "Your current connection will stay available while the new session is created.",
  "auth.signModal.authPrimary":
    "This signature will be used to generate a secure token (JWT) to authenticate your session.",
  "auth.signModal.sharedConnection":
    "If this is a shared connection, reshare the connection from a device that is already signed in with the new authentication.",
  "auth.signModal.timeLeft": "Time left to upgrade: {timeLeft}.",
  "auth.signModal.timeLeft.now": "now",
  "auth.signModal.timeLeft.lessThanOneHour": "less than 1 hour",
  "auth.signModal.timeLeft.days.one": "{count} day",
  "auth.signModal.timeLeft.days.many": "{count} days",
  "auth.signModal.timeLeft.hours.one": "{count} hour",
  "auth.signModal.timeLeft.hours.many": "{count} hours",
  "auth.signModal.manualUpgrade":
    "Connection sharing and some newer features need the new secure session.",
  "auth.signModal.connectWalletPrompt": "Connect your wallet to continue.",
  "auth.proxySwitch.connectWallet":
    "Reconnect your wallet to switch profiles. Your current profile will stay signed in.",
  "auth.proxySwitch.unsupportedNetwork":
    "Switch your wallet to a supported network, then select the profile again.",
  "auth.proxySwitch.contextChanged":
    "Your wallet, profile, or network changed. Select the profile again to continue.",
  "auth.proxySwitch.failed":
    "Couldn't switch profiles. Your current profile is still selected. Please try again.",
  "auth.signOut.error.disconnectAndLogout": "Failed to disconnect and logout",
  "auth.signOut.error.allProfiles": "Failed to sign out all profiles",
  "auth.signOut.error.retry": "Failed to sign out. Please try again.",
  "auth.signOut.error.allProfilesRetry":
    "Failed to sign out all profiles. Please try again.",
  "auth.displayedProfileChanged":
    "Nothing was sent: the signed-in profile changed in another tab. Check the profile shown here and try again.",
  "auth.signModal.noGas":
    "Your signature will not cost any gas and is purely for authentication purposes.",
  "auth.signModal.connect": "Connect",
  "auth.signModal.sign": "Sign message",
  "auth.signModal.learnMore": "Learn more about this update",
  "auth.signModal.remindLater": "Remind me later",
  "auth.signModal.cancel": "Cancel",
  "auth.signModal.confirmInWallet": "Check your wallet…",
  "acceptConnection.title": "Accept Connection Sharing",
  "acceptConnection.sharedConnectionFallback": "Shared connection",
  "acceptConnection.home": "Take me home",
  "acceptConnection.limit.title": "Connected profile limit reached",
  "acceptConnection.limit.message":
    "You can keep up to {maxCount} connected profiles. Sign out from one profile, then scan this connection link again.",
  "acceptConnection.incoming.title": "Incoming connection from",
  "acceptConnection.incoming.profileStatsLabel": "TDH: {tdh}",
  "acceptConnection.incoming.permissions":
    "Accepting also enables these on this device",
  "acceptConnection.currentProfile.prefix": "Your current profile",
  "acceptConnection.currentProfile.willStayAvailable": "will stay available.",
  "acceptConnection.currentProfile.switchAfterAccepting":
    "You can switch between both after accepting.",
  "acceptConnection.action.processing": "Processing",
  "acceptConnection.action.accept": "Accept connection",
  "acceptConnection.action.acceptWithSetup": "Accept and enable both",
  "acceptConnection.unsupportedWeb":
    "Open this connection link in the 6529 mobile app.",
  "acceptConnection.unsupportedLegacyDesktop":
    "This connection link can only be accepted in the 6529 Desktop Classic app.",
  "acceptConnection.missingParameters": "Missing required parameters",
  "acceptConnection.toast.maxProfiles": "Maximum connected profiles reached",
  "acceptConnection.toast.invalidResponse": "Invalid connection response",
  "acceptConnection.toast.persistFailed": "Failed to store connected profile",
  "acceptConnection.toast.acceptFailed":
    "Couldn't accept this connection. Please try again.",
  "navigation.primary.ariaLabel": "Primary navigation",
  "navigation.primary.loading.home": "Loading home",
  "navigation.primary.loading.discovery": "Loading discovery",
  "navigation.primary.loading.network": "Loading network",
  "navigation.primary.loading.collections": "Loading collections",
  "navigation.primary.loading.notifications": "Loading notifications",
  "appWallet.validation.name.alphanumericSpaces":
    "Name can only contain alphanumeric characters and spaces",
  "appWallet.validation.password.minLength":
    "Password must be at least {count} characters long",
  "appWallet.validation.password.noWhitespace":
    "Password must not contain any whitespace characters",
  "appWallet.validation.password.lowercase":
    "Password must include a lowercase letter",
  "appWallet.validation.password.uppercase":
    "Password must include an uppercase letter",
  "appWallet.validation.password.number": "Password must include a number",
  "appWallet.validation.password.symbol": "Password must include a symbol",
  "appWallet.modal.close": "Close wallet dialog",
  "appWallet.modal.cancel": "Cancel",
  "appWallet.modal.walletName": "Wallet Name",
  "appWallet.modal.walletNamePlaceholder": "My Wallet...",
  "appWallet.modal.walletPassword": "Wallet Password",
  "appWallet.modal.passwordPlaceholder": "Enter password",
  "appWallet.modal.showPassword": "Show password",
  "appWallet.modal.hidePassword": "Hide password",
  "appWallet.modal.createTitle": "Create New Wallet",
  "appWallet.modal.importTitle": "Import Wallet",
  "appWallet.modal.unlockTitle": "Unlock Wallet",
  "appWallet.modal.create": "Create",
  "appWallet.modal.creating": "Creating...",
  "appWallet.modal.import": "Import",
  "appWallet.modal.importing": "Importing...",
  "appWallet.modal.unlock": "Unlock",
  "appWallet.modal.unlocking": "Unlocking...",
  "appWallet.modal.createHelp":
    "Provide a name and password for your new wallet.",
  "appWallet.modal.unlockHelp": "Provide your wallet password to continue.",
  "appWallet.modal.unlockFailed": "Failed to unlock wallet",
  "appWallet.modal.createFailed":
    "Couldn't create this wallet. Check the details and try again.",
  "appWallet.modal.createSuccess": "Wallet created.",
  "appWallet.modal.recoveryDownloadPrompt":
    "Download the recovery file now to keep access to {walletName}.",
  "appWallet.modal.importFailed":
    "Couldn't import this wallet. Check the file and try again.",
  "appWallet.modal.importSuccess": "Wallet imported.",
  "appWallet.modal.sensitiveConfirmation":
    "Type {confirmation} to confirm {action}",
  "appWallet.signing.messageTitle": "Sign this message?",
  "appWallet.signing.typedDataTitle": "Sign this data?",
  "appWallet.signing.transactionTitle": "Approve this transaction?",
  "appWallet.signing.help":
    "Check every detail. Approve only a request you started, and cancel if anything looks unfamiliar.",
  "appWallet.signing.wallet": "Wallet",
  "appWallet.signing.message": "Message",
  "appWallet.signing.rawMessage": "Message (raw data)",
  "appWallet.signing.primaryType": "Data type",
  "appWallet.signing.domainName": "Requested by",
  "appWallet.signing.verifyingContract": "Contract",
  "appWallet.signing.typedDataContent": "Content",
  "appWallet.signing.to": "To",
  "appWallet.signing.newContract": "New contract deployment",
  "appWallet.signing.value": "Amount",
  "appWallet.signing.valueNative": "{amount} {symbol}",
  "appWallet.signing.valueUnknownChain":
    "{amount} in the smallest unit of the native token of chain ID {id}",
  "appWallet.signing.valueUnknownNetwork":
    "{amount} in the smallest unit of the native token of an unspecified network",
  "appWallet.signing.network": "Network",
  "appWallet.signing.networkName": "{name} (chain ID {id})",
  "appWallet.signing.unknownNetwork": "Unknown network",
  "appWallet.signing.notSpecified": "Not specified",
  "appWallet.signing.callData": "Contract call",
  "appWallet.signing.callDataNone": "None",
  "appWallet.signing.callDataNoSelector":
    "Yes, {count} bytes without a function selector",
  "appWallet.signing.callDataCreation":
    "Contract creation, {count} bytes of code",
  "appWallet.signing.contentUnavailable":
    "This content cannot be shown, so it cannot be signed here. Cancel this request.",
  "appWallet.signing.callDataSelector": "Yes, function selector {selector}",
  "appWallet.signing.sign": "Sign",
  "appWallet.signing.approveTransaction": "Approve",
  "profileSetup.requiredTitle": "You need to set up a profile to continue.",
  "profileSetup.messagesDescription": "Create a profile to access messages.",
  "profileSetup.notificationsDescription":
    "Create a profile to access notifications.",
  "profileSetup.createAction": "Create profile",
  "desktop.profiles.restoreError":
    "Your saved identities could not be opened. You can browse signed out, or restart 6529 Desktop and allow access to the system keychain to restore them.",
  "desktop.profiles.restart": "Restart to restore identities",
  "desktop.profiles.restartError":
    "Could not restart 6529 Desktop. Quit and reopen it to try again.",
  "desktop.profiles.saveError":
    "Could not save your identities. Retry before quitting to keep your changes.",
  "desktop.profiles.saveRetrying": "Saving your identities again…",
  "desktop.profiles.retry": "Retry",
  "desktopNotifications.someone": "Someone",
  "desktopNotifications.followed": "{handle} is now following you",
  "desktopNotifications.viewProfile": "View profile",
  "desktopNotifications.viewDrop": "View drop",
  "desktopNotifications.mentioned": "{handle} mentioned you",
  "desktopNotifications.nicTitle": "Updated NIC rating",
  "desktopNotifications.nicBody":
    "{handle} updated your NIC by {amount}\nNew total: {total}",
  "desktopNotifications.repTitle": "Updated REP",
  "desktopNotifications.repTitleCategory": "Updated REP for “{category}”",
  "desktopNotifications.repBody":
    "{handle} updated your REP by {amount}\nNew total: {total}",
  "desktopNotifications.quoted": "{handle} quoted you",
  "desktopNotifications.replied": "{handle} replied",
  "desktopNotifications.rated": "{handle} rated {vote}",
  "desktopNotifications.reacted": "{handle} reacted {reaction}",
  "desktopNotifications.reactedWithImage": "{handle} reacted",
  "desktopNotifications.reactedNamed": "{handle} reacted “{reaction}”",
  "desktopNotifications.boosted": "{handle} boosted your drop 🔥",
  "desktopNotifications.waveInvite": "{handle} invited you to a wave: {wave}",
  "desktopNotifications.viewWave": "View wave",
  "desktopNotifications.someWave": "a wave",
  "desktopNotifications.waveDrop": "{handle} in {wave}",
  "desktopNotifications.waveDropRated":
    "{handle} rated a drop {vote} in {wave}",
  "desktopNotifications.generic": "You have a new notification from {handle}",
  "desktopNotifications.viewNotification": "View notification",
  "desktopNotifications.mediaAttachment": "Media attachment",
  "desktopUpdate.available": "A new version of 6529 Desktop is available.",
  "desktopUpdate.availableVersion": "6529 Desktop {version} is available.",
  "desktopUpdate.download": "Download update",
  "desktopUpdate.downloading": "Downloading the update…",
  "desktopUpdate.downloadingPercent": "Downloading the update… {percent}",
  "desktopUpdate.ready": "The update is ready. Restart 6529 Desktop to finish.",
  "desktopUpdate.restart": "Restart to update",
  "desktopUpdate.failed": "The update could not be downloaded.",
  "desktopUpdate.retry": "Try again",
  "desktopUpdate.later": "Not now",
  "desktopUpdate.openPage": "Open download page",
  "desktopUpdate.pageOpened":
    "The download page is open in your browser. Download and install the new version from there.",
  "desktopUpdate.pageFailed":
    "The download page did not open. Open {url} in your browser.",
  "desktop.titleStrip.label": "6529 Desktop window title",
  "desktop.titleStrip.back": "Back",
  "desktop.titleStrip.forward": "Forward",
  "desktop.titleStrip.refresh": "Refresh",
  "desktop.titleStrip.copyLink": "Copy link",
  "desktop.titleStrip.linkCopied": "Link copied",
  "desktop.titleStrip.copyFailed": "Could not copy the link",
  "desktop.titleStrip.appInfo": "App info",
  "desktop.titleStrip.appInfoUpdate": "App info (update available)",
  "desktop.appInfo.title": "About 6529 Desktop",
  "desktop.appInfo.version": "Version",
  "desktop.appInfo.environment": "Environment",
  "desktop.appInfo.checkUpdates": "Check for updates",
  "desktop.titleStrip.appInfoState": "App info ({label})",
  "desktop.update.heading": "Updates",
  "desktop.update.lastChecked": "Last checked {time}.",
  "desktop.update.checkNow": "Check now",
  "desktop.update.updateNow": "Update now",
  "desktop.update.restart": "Restart to update",
  "desktop.update.tryAgain": "Try again",
  "desktop.update.notNow": "Not now",
  "desktop.update.releaseNotes": "Release notes for {version} on 6529.io",
  "desktop.update.notesHeading": "What's in {version}",
  "desktop.busy.uploading": "A file is still uploading",
  "desktop.busy.sending": "A drop is still being sent",
  "desktop.update.requested": "6529 Desktop is checking the release list.",
  "desktop.update.downloadPage": "Download page on 6529.io",
  "desktop.update.settingCheck": "Check for new releases",
  "desktop.update.settingAuto": "Install updates automatically",
  "desktop.update.settingAutoNeedsCheck":
    "Turn on Check for new releases first.",
  "desktop.update.settingsFailed":
    "The setting could not be changed. Try again.",
  "desktop.update.restartFailed": "6529 Desktop can't restart to update now.",
  "desktop.update.restartFailedReason":
    "6529 Desktop can't restart to update now. {reason}",
  "desktop.update.updateNotStarted":
    "6529 Desktop didn't start the update. Try again in a moment.",
  "desktop.appInfo.checkingUpdates": "Checking for updates…",
  "desktop.appInfo.noUpdates": "No updates found.",
  "desktop.appInfo.checkFailed": "Couldn’t check for updates. Try again.",
  "desktopConnect.title": "Connect a wallet",
  "desktopConnect.intro":
    "6529 Desktop cannot use browser extensions directly. Choose how to connect:",
  "desktopConnect.walletConnect": "Scan with a phone wallet",
  "desktopConnect.walletConnectDescription":
    "WalletConnect: scan a QR code with the wallet app on your phone.",
  "desktopConnect.browserWallet": "Use a browser wallet",
  "desktopConnect.browserWalletDescription":
    "MetaMask, Rabby and other browser extensions. Opens your web browser.",
  "desktopConnect.status.waiting":
    "Finish signing in in your browser. This waits for two minutes.",
  "desktopConnect.status.signingIn": "Signing in…",
  "desktopConnect.status.failed": "Signing in did not work. Try again.",
  "desktopConnect.status.expired": "The browser sign-in timed out. Try again.",
  "desktopConnect.status.startFailed":
    "Could not open your browser. Try again.",
  "desktopConnect.cancel": "Cancel",
  "desktopConnect.status.walletConnectFailed":
    "Could not open WalletConnect. Try again.",
  "desktopWalletRequest.title": "Signature request",
  "desktopWalletRequest.transactionTitle": "Transaction",
  "desktopWalletRequest.waiting":
    "Your browser opened a page to sign with your wallet. Finish there; this waits for five minutes.",
  "desktopWalletRequest.code":
    "Request code {code}. The browser page shows the same code.",
  "desktopWalletRequest.fingerprint":
    "Content fingerprint {fingerprint}. The browser page shows the same fingerprint.",
  "desktopWalletRequest.reopen": "Open the page again",
  "desktopWalletRequest.close": "Close",
  "desktopWalletRequest.cancel": "Cancel",
  "desktopWalletRequest.openFailed":
    "Your browser did not open. Open {site} in your browser yourself.",
  "desktopWalletRequest.cancelled": "The signature request was cancelled.",
  "desktopWalletRequest.expired": "The signature request timed out. Try again.",
  "desktopWalletRequest.refused":
    "The browser page would not sign this request. Continue on {site} in your browser instead.",
  "desktopWalletRequest.failed":
    "The signature request did not work. Try again.",
  "desktopWalletRequest.busy":
    "Another signature request is still open. Finish or cancel it first.",
  "desktopWalletRequest.unverified":
    "The signature could not be checked against your account. Smart-contract wallets such as Safe cannot sign here; continue on {site} in your browser instead.",
  "desktopWalletRequest.reopenWait": "You can open it again in a few seconds.",
  "desktopWalletRequest.continueInBrowser": "Continue in your browser",
  "desktopWalletRequest.tradeOnWebsite":
    "Trading is not available in 6529 Desktop with a browser wallet. Continue on {site} in your browser.",
  "desktopWalletRequest.notForwarded":
    "6529 Desktop does not send this kind of signature to your browser wallet. Continue on {site} in your browser, where your wallet signs it directly.",
  "desktopWalletRequest.transactionNotForwarded":
    "6529 Desktop does not send this transaction to your browser wallet. Continue on {site} in your browser, where your wallet sends it directly.",
  "browserConnector.title": "Sign in to 6529 Desktop",
  "browserConnector.description":
    "Sign in to 6529 Desktop with a browser wallet.",
  "browserConnector.checking": "Checking the sign-in link…",
  "browserConnector.target.local":
    "This returns to 6529 Desktop (local build).",
  "browserConnector.target.staging":
    "This returns to 6529 Desktop (staging build).",
  "browserConnector.signing": "Waiting for your wallet to sign…",
  "browserConnector.connectIntro":
    "Connect the browser wallet you want to use in 6529 Desktop.",
  "browserConnector.connect": "Connect wallet",
  "browserConnector.signIntro":
    "Sign a message with {address} to sign in to 6529 Desktop. Signing costs nothing.",
  "browserConnector.sign": "Sign and return to 6529 Desktop",
  "browserConnector.failed": "The message was not signed. Try again.",
  "browserConnector.returned":
    "Signed. Return to 6529 Desktop to finish. You can close this tab.",
  "browserConnector.openApp": "Open 6529 Desktop",
  "browserConnector.problem.invalid":
    "This link is not a valid 6529 Desktop sign-in link. Start again from 6529 Desktop.",
  "browserConnector.problem.expired":
    "This sign-in link has expired. Start again from 6529 Desktop.",
  "browserConnector.wallet.title": "Sign for 6529 Desktop",
  "browserConnector.wallet.checking": "Checking the request from 6529 Desktop…",
  "browserConnector.wallet.code":
    "Request code {code}. Check that 6529 Desktop shows the same code.",
  "browserConnector.wallet.safety":
    "6529 never asks for your recovery phrase or password. Signing costs nothing and sends no transaction.",
  "browserConnector.wallet.messageIntro":
    "6529 Desktop asks {address} to sign this message:",
  "browserConnector.wallet.typedIntro": "6529 Desktop asks {address} to sign:",
  "browserConnector.wallet.schema.encryptedMessagesGrant":
    "Let 6529 Desktop on this computer send and read your encrypted messages.",
  "browserConnector.wallet.schema.signedMessagesGrant":
    "Turn on signed messages for 6529 Desktop on this computer.",
  "browserConnector.wallet.schema.memesSubmission":
    "Submit “{artwork}” to {destination}.",
  "browserConnector.wallet.schema.profileSitePublish":
    "Publish version {version} of the profile site for {handle}.",
  "browserConnector.wallet.schema.pqEnrolment":
    "Turn on post-quantum protection for the encrypted chats of {profile}.",
  "browserConnector.wallet.details": "Everything you sign",
  "browserConnector.wallet.connectIntro":
    "Connect the browser wallet for {address} to continue.",
  "browserConnector.wallet.switchAccount.connected":
    "This browser wallet is connected as:",
  "browserConnector.wallet.switchAccount.requested":
    "6529 Desktop asked this account to sign:",
  "browserConnector.wallet.switchAccount.action":
    "Switch your wallet to that account to continue, or disconnect it and connect that account.",
  "browserConnector.wallet.disconnect": "Disconnect wallet",
  "browserConnector.wallet.switchNetwork":
    "Switch your wallet to the network this request is for.",
  "browserConnector.wallet.switchNetworkAction": "Switch network",
  "browserConnector.wallet.sign": "Sign in wallet",
  "browserConnector.wallet.decline": "Decline",
  "browserConnector.wallet.signing": "Waiting for your wallet…",
  "browserConnector.wallet.failed":
    "Your wallet did not sign this, and nothing was sent. Try again, or decline.",
  "browserConnector.wallet.walletRejected":
    "You closed the request in your wallet. Nothing was signed or sent. Sign again, or decline.",
  "browserConnector.wallet.returned":
    "Done. Return to 6529 Desktop. You can close this tab.",
  "browserConnector.wallet.declined":
    "Declined. Return to 6529 Desktop. You can close this tab.",
  "browserConnector.wallet.problem.invalid":
    "This page did not get a valid request from 6529 Desktop, so there is nothing to sign. Start again from 6529 Desktop.",
  "browserConnector.wallet.problem.expired":
    "This request has expired. Nothing was signed. Start again from 6529 Desktop.",
  "browserConnector.wallet.refusal.unreadable-message":
    "This page will not ask your wallet to sign this request: the message is not readable text.",
  "browserConnector.wallet.refusal.sign-in-message":
    "This page will not ask your wallet to sign this request: it is a sign-in message. Sign in from 6529 Desktop instead.",
  "browserConnector.wallet.refusal.unknown-message":
    "This page will not ask your wallet to sign this request: it is not a message 6529 Desktop signs from here. Continue on {site} in your browser instead.",
  "browserConnector.wallet.format.drop":
    "Create a 6529 drop. This also covers accepting a wave's terms.",
  "browserConnector.wallet.format.decisionVote":
    "Cast your vote in a 6529 decision.",
  "browserConnector.wallet.format.decisionEntry":
    "Submit an entry to a 6529 decision.",
  "browserConnector.wallet.refusal.unknown-typed-data":
    "This page will not ask your wallet to sign this request: it is a kind of request 6529 Desktop does not send from here. Nothing was signed. Continue on {site} in your browser instead.",
  "browserConnector.tx.intro":
    "6529 Desktop asks {address} to send this transaction:",
  "browserConnector.tx.title.delegation.register": "Register a delegation",
  "browserConnector.tx.title.delegation.registerAsManager":
    "Register a delegation as a delegation manager",
  "browserConnector.tx.title.delegation.update": "Update a delegation",
  "browserConnector.tx.title.delegation.batchRegister":
    "Register several delegations",
  "browserConnector.tx.title.delegation.revoke": "Revoke a delegation",
  "browserConnector.tx.title.delegation.revokeAsManager":
    "Revoke a delegation as a delegation manager",
  "browserConnector.tx.title.delegation.batchRevoke":
    "Revoke several delegations",
  "browserConnector.tx.title.delegation.lockCollection":
    "Lock or unlock a collection for delegations",
  "browserConnector.tx.title.delegation.lockUseCase":
    "Lock or unlock a use case for delegations",
  "browserConnector.tx.title.memes.mint": "Mint a The Memes card",
  "browserConnector.tx.title.memes.mintBatch": "Mint The Memes cards",
  "browserConnector.tx.title.memes.mintProxy":
    "Mint The Memes cards for another wallet",
  "browserConnector.tx.title.nextgen.mint": "Mint NextGen tokens",
  "browserConnector.tx.title.subscriptions.topUp":
    "Top up your Memes subscription balance",
  "browserConnector.tx.title.nft.transfer721": "Transfer an NFT",
  "browserConnector.tx.title.nft.transfer1155": "Transfer NFTs",
  "browserConnector.tx.title.nft.batchTransfer1155": "Transfer several NFTs",
  "browserConnector.tx.title.provenance.openRelease":
    "Open a 6529 Provenance release",
  "browserConnector.tx.title.provenance.publish":
    "Publish records to 6529 Provenance",
  "browserConnector.tx.title.provenance.sealRelease":
    "Seal a 6529 Provenance release",
  "browserConnector.tx.contract": "Contract",
  "browserConnector.tx.contract.delegation": "6529 delegation contract",
  "browserConnector.tx.contract.memes": "Manifold claim contract for The Memes",
  "browserConnector.tx.contract.nextgen": "NextGen minter contract",
  "browserConnector.tx.contract.subscriptions":
    "6529 subscriptions wallet (seize.6529.eth)",
  "browserConnector.tx.contract.nft": "6529 NFT contract",
  "browserConnector.tx.contract.provenance": "6529 Provenance registry",
  "browserConnector.tx.transfer.recipient":
    "Recipient: the NFTs go to this address",
  "browserConnector.tx.transfer.identity": "6529 profile: {name}",
  "browserConnector.tx.transfer.identityChecking":
    "Looking up the 6529 profile for this address…",
  "browserConnector.tx.transfer.identityNone":
    "No 6529 profile was found for this address.",
  "browserConnector.tx.transfer.identityUnavailable":
    "The 6529 profile for this address could not be looked up.",
  "browserConnector.tx.transfer.identityNote":
    "The profile comes from 6529 profile data. It is not part of the transaction: check the address itself.",
  "browserConnector.tx.transfer.contract":
    "This address is a contract. If it cannot handle NFTs, they can be lost. Send only if you know this contract accepts them.",
  "browserConnector.tx.transfer.codeChecking":
    "Checking whether this address is a contract. Send only if you know this address can receive these NFTs.",
  "browserConnector.tx.transfer.codeUnavailable":
    "It could not be checked whether this address is a contract.",
  "browserConnector.tx.transfer.codeCheckFailed":
    "We couldn’t check whether this address is a contract. You could lose your NFTs. Send only if you know this address can receive them.",
  "browserConnector.tx.transfer.confirm":
    "I checked that this is the right recipient. Transfers cannot be undone.",
  "browserConnector.tx.sender.checking":
    "Checking that this wallet may publish to this registry…",
  "browserConnector.tx.sender.ok":
    "Checked: this wallet may publish to this registry.",
  "browserConnector.tx.sender.denied":
    "This wallet is neither a publisher nor the owner of this registry, so the transaction would fail. Start again from 6529 Desktop with an authorized wallet.",
  "browserConnector.tx.sender.unavailable":
    "It could not be checked whether this wallet may publish. You can check again or send it anyway.",
  "browserConnector.tx.sender.checkUnavailable":
    "We couldn’t check whether this wallet may publish. You can check again.",
  "browserConnector.tx.sender.confirmUnavailable":
    "I want to continue without checking this wallet’s permission to publish.",
  "browserConnector.tx.provenance.none": "None",
  "browserConnector.tx.provenance.digest": "Hash",
  "browserConnector.tx.provenance.digestValue": "{algorithm} {digest}",
  "browserConnector.tx.provenance.manifestCid": "Manifest CID",
  "browserConnector.tx.provenance.rootCid": "Root CID",
  "browserConnector.tx.provenance.arweaveId": "Arweave ID",
  "browserConnector.tx.provenance.sourceCommit": "Source commit",
  "browserConnector.tx.provenance.label": "Label",
  "browserConnector.tx.provenance.release": "Release",
  "browserConnector.tx.provenance.expectedCount": "Expected record count",
  "browserConnector.tx.provenance.record": "Record {position}",
  "browserConnector.tx.provenance.subject": "Subject ID",
  "browserConnector.tx.provenance.recordType": "Record type ID",
  "browserConnector.tx.provenance.schema": "Schema ID",
  "browserConnector.tx.provenance.cid": "CID",
  "browserConnector.tx.provenance.expectedVersion":
    "Versions before this record",
  "browserConnector.tx.provenance.newSubject": "0 (a new subject)",
  "browserConnector.tx.provenance.effectiveAt": "Effective time",
  "browserConnector.tx.provenance.effectiveAtValue":
    "{time} UTC, as the publisher states it",
  "browserConnector.tx.network": "Network",
  "browserConnector.tx.network.mainnet": "Ethereum",
  "browserConnector.tx.network.sepolia": "Sepolia test network",
  "browserConnector.tx.count": "Number",
  "browserConnector.tx.value": "Amount",
  "browserConnector.tx.valueAmount":
    "{amount} ETH, plus the network fee your wallet sets",
  "browserConnector.tx.highImpact": "Check this carefully before you send it.",
  "browserConnector.tx.effect.delegate":
    "{delegate} can act for this wallet for use case {useCase}.",
  "browserConnector.tx.effect.onBehalfOf":
    "You act on behalf of {delegator} as its delegation manager.",
  "browserConnector.tx.effect.recipient":
    "You pay, and what you mint goes to {recipient}.",
  "browserConnector.tx.effect.mintAsDelegate":
    "You mint as a delegate of {delegator}.",
  "browserConnector.tx.effect.largeValue": "This sends more than 1 ETH.",
  "browserConnector.tx.understand": "I understand",
  "browserConnector.tx.details":
    "Everything this transaction sends ({function})",
  "browserConnector.tx.data": "Call data",
  "browserConnector.tx.proof": "allowlist proof ({count} hashes)",
  "browserConnector.tx.proofs": "allowlist proofs ({count})",
  "browserConnector.tx.quoted": "“{text}”",
  "browserConnector.tx.field": "{name}: {value}",
  "browserConnector.tx.useCase": "{id} ({name})",
  "browserConnector.tx.plainTransfer": "plain ETH transfer",
  "browserConnector.tx.yes": "Yes",
  "browserConnector.tx.no": "No",
  "browserConnector.tx.check.checking":
    "Checking that this transaction would go through…",
  "browserConnector.tx.check.ok":
    "Checked: this transaction would go through now.",
  "browserConnector.tx.check.reverted": "This transaction would fail: {reason}",
  "browserConnector.tx.check.unavailable":
    "This transaction could not be checked right now. You can check again or send it anyway.",
  "browserConnector.tx.check.details": "Details",
  "browserConnector.tx.check.again": "Check again",
  "browserConnector.tx.check.sendAnyway": "Send anyway",
  "browserConnector.tx.check.cannotSimulate":
    "This transaction could not be checked right now.",
  "browserConnector.tx.check.withoutSimulation": "Continue without simulation",
  "browserConnector.tx.price.checking": "Checking the current price…",
  "browserConnector.tx.price.ok": "The amount matches the current price.",
  "browserConnector.tx.price.mismatch":
    "The amount does not match the current price. Start again from 6529 Desktop.",
  "browserConnector.tx.price.unavailable":
    "The current price could not be read. Check that the amount is right before you send.",
  "browserConnector.tx.price.confirmUnavailable":
    "I want to continue without checking the current mint price.",
  "browserConnector.tx.tooLate":
    "Less than a minute is left for this request. Start again from 6529 Desktop.",
  "browserConnector.tx.safety":
    "6529 never asks for your recovery phrase or password. Your wallet shows the network fee before you confirm.",
  "browserConnector.tx.send": "Send in wallet",
  "browserConnector.tx.failed":
    "Your wallet did not send the transaction. Try again, or decline.",
  "browserConnector.tx.walletRejected":
    "You closed the request in your wallet. Nothing was sent. Send again, or decline.",
  "browserConnector.tx.sent":
    "Sent. Return to 6529 Desktop. Transaction {hash}",
  "browserConnector.tx.explorer": "View the transaction on Etherscan",
  "desktopWalletRequest.transactionWaiting":
    "Your browser opened a page to send this transaction with your wallet. Finish there; this waits for five minutes.",
  "desktopWalletRequest.transactionUpdate":
    "This version of 6529 Desktop cannot send this transaction from your browser wallet. Update 6529 Desktop, or continue on {site} in your browser.",
  "desktopWalletRequest.transactionUnverified":
    "Your wallet reports it sent the transaction {hash}. 6529 Desktop could not confirm it yet. Check it in a block explorer before you try again.",
  "desktopWalletRequest.transactionMismatch":
    "The transaction {hash} on chain is not the one 6529 Desktop asked for. Check it in a block explorer and in your wallet.",
  "desktopWalletRequest.lateTransaction":
    "A transaction you approved after its request ended was sent: {hash}. Check it in a block explorer before you try again.",
  "desktopWalletRequest.explorer": "View on Etherscan",
  "browserConnector.wallet.refusal.unknown-transaction":
    "This page will not ask your wallet to send this transaction: 6529 Desktop does not send it from here. Continue on {site} in your browser instead.",
  "browserConnector.wallet.refusal.safe-tx-rule":
    "This page will not ask your wallet to sign this Safe transaction: its details are outside what 6529 Desktop sends from here. Nothing was signed. Continue on {site} in your browser instead.",
  "desktopWalletRequest.safeTxUpdate":
    "This version of 6529 Desktop cannot ask your browser wallet to sign this Safe transaction. Update 6529 Desktop, or continue on {site} in your browser.",
  "browserConnector.safeTx.title":
    "Approve a 6529 Provenance governance action as a signer of this Safe",
  "browserConnector.safeTx.signatureOnly":
    "This is a signature, not a transaction. It does not cost gas. The action happens when enough signers approve and someone executes it.",
  "browserConnector.safeTx.safe": "Safe",
  "browserConnector.safeTx.safeName": "6529 Provenance test Safe",
  "browserConnector.safeTx.safeThreshold":
    "6529 Provenance test Safe ({threshold} of {owners} signers)",
  "browserConnector.safeTx.nonce": "Safe transaction number (nonce)",
  "browserConnector.safeTx.queued":
    "(queued: the Safe is at {current}; earlier ones must run first)",
  "browserConnector.safeTx.callTitle": "{position}. {action}",
  "browserConnector.safeTx.registry.provenanceTest":
    "6529 Provenance test registry",
  "browserConnector.safeTx.registry.museumCatalog":
    "6529 Network Museum catalog registry (test)",
  "browserConnector.safeTx.call.governance.registerCanonicalization":
    "Register a canonicalization",
  "browserConnector.safeTx.call.governance.registerRecordType":
    "Register a record type",
  "browserConnector.safeTx.call.governance.registerSchema":
    "Register a schema (by hash and CID)",
  "browserConnector.safeTx.call.governance.setPublisher":
    "Grant or revoke a publisher key",
  "browserConnector.safeTx.call.governance.deleteVersion":
    "Delete a record version",
  "browserConnector.safeTx.call.governance.deleteVersions":
    "Delete a range of record versions",
  "browserConnector.safeTx.call.governance.deleteSubject":
    "Delete a subject and all its versions",
  "browserConnector.safeTx.call.governance.freeze":
    "Freeze the registry for good",
  "browserConnector.safeTx.call.governance.declareSuccessor":
    "Declare a successor registry (this also freezes it)",
  "browserConnector.safeTx.call.governance.transferOwnership":
    "Start transferring ownership of the registry",
  "browserConnector.safeTx.call.governance.acceptOwnership":
    "Accept ownership of the registry for this Safe",
  "browserConnector.safeTx.high":
    "This grants a key the right to publish records in the registry. Check the key before you sign.",
  "browserConnector.safeTx.critical":
    "This changes who controls the registry, freezes it or removes records. It cannot be undone once executed. Check every value before you sign.",
  "browserConnector.safeTx.understand":
    "I checked this action and want to approve it",
  "browserConnector.safeTx.check.finished": "Checks finished.",
  "browserConnector.safeTx.check.blocked": "Not offered for signing: {reason}",
  "browserConnector.safeTx.check.checking":
    "Checking the Safe and the registry on chain…",
  "browserConnector.safeTx.check.ok":
    "Checked: the Safe owns the registry, your wallet is one of its signers, and the transaction number is not used.",
  "browserConnector.safeTx.check.okPendingOwner":
    "Checked: the Safe is the registry's pending owner, your wallet is one of its signers, and the transaction number is not used.",
  "browserConnector.safeTx.check.unavailable":
    "The Safe and the registry could not be checked right now, so nothing is offered to sign. Check again.",
  "browserConnector.safeTx.check.notOwner":
    "The registry {registry} is not owned by this Safe, so nothing is offered to sign.",
  "browserConnector.safeTx.check.notPendingOwner":
    "This Safe is not the pending owner of the registry {registry}, so it cannot accept ownership.",
  "browserConnector.safeTx.check.notSigner":
    "Your wallet is not one of this Safe's signers, so nothing is offered to sign.",
  "browserConnector.safeTx.check.usedNonce":
    "The Safe has already used this transaction number (it is at {nonce}). Start again from 6529 Desktop.",
  "browserConnector.wallet.refusal.transaction-rule":
    "This page will not ask your wallet to send this transaction: its details are outside what 6529 Desktop sends from here. Nothing was sent. Continue on {site} in your browser instead.",
  "browserConnector.wallet.refusal.wrong-wallet":
    "This page will not ask your wallet to sign this request: it names a different wallet than the one asked to sign.",
  "browserConnector.wallet.refusal.wrong-origin":
    "This page will not ask your wallet to sign this request: it names a different app than 6529 Desktop.",
  "browserConnector.wallet.refusal.statement-mismatch":
    "This page will not ask your wallet to sign this request: its description does not match what it would sign.",
  "browserConnector.wallet.refusal.context-mismatch":
    "This page will not ask your wallet to sign this request: the content 6529 Desktop sent does not match what the message commits to. Nothing was signed.",
  "browserConnector.wallet.fingerprint": "Content fingerprint: {fingerprint}",
  "browserConnector.wallet.fingerprintOnly":
    "6529 Desktop did not send the content, so this page cannot show it. The message below identifies the content only by its fingerprint. Check that 6529 Desktop shows the same fingerprint, and sign only if you started this action there.",
  "browserConnector.wallet.contentVerified":
    "This page recomputed the fingerprint from this content and it matches the message, so this is exactly what you sign.",
  "browserConnector.wallet.content.wave": "In wave {waveId}",
  "browserConnector.wallet.content.replyTo": "In reply to drop {dropId}",
  "browserConnector.wallet.content.noText": "(no text)",
  "browserConnector.wallet.content.quote": "Quotes drop {dropId}",
  "browserConnector.wallet.content.media": "Media ({mimeType}): {url}",
  "browserConnector.wallet.content.attachments": "Attachments: {count}",
  "browserConnector.wallet.content.terms": "You also accept the wave's terms:",
  "browserConnector.wallet.content.vote":
    "Set your vote to {value} on entry {entryId}.",
  "browserConnector.wallet.content.decision":
    "Decision {competitionId} in wave {waveId}",
  "browserConnector.wallet.content.committed":
    "Everything this signature commits to",
  "browserConnector.wallet.content.message": "The message your wallet signs",
  "browserConnector.wallet.tellApp": "Tell 6529 Desktop and close",
  "headerUserMenu.profile": "Profile",
  "headerUserMenu.connectDevice": "Connect Device",
  "headerUserMenu.profiles": "Profiles",
  "headerUserMenu.addProfile": "Add profile",
  "headerUserMenu.connectedWallet": "Connected wallet: {wallet}",
  "headerUserMenu.noConnectedWallet": "No wallet connected",
  "headerUserMenu.connectedWalletMismatch":
    "This wallet isn't one of the active profile's wallets.",
  "appSidebar.openingAccountConnection": "Opening account connection",
  "appSidebar.copyAddress": "Copy wallet address",
  "appSidebar.addressCopied": "Address copied",
  "appSidebar.addressCopyFailed": "Couldn’t copy the wallet address.",
  "appSidebar.openProfile": "Open {name} profile",
  "appSidebar.accountSwitchFailed":
    "Failed to switch connected account. Please try again.",
  "appSidebar.accountConnectionFailed":
    "Failed to open the account connection. Please try again.",
  "appSidebar.connect": "Connect",
  "appSidebar.connectWallet": "Connect Wallet",
  "appSidebar.connectFailed": "Failed to open wallet connection",
  "appSidebar.disconnectWallet": "Disconnect Wallet",
  "appSidebar.disconnectWalletFailed": "Failed to disconnect wallet",
  "appSidebar.disconnectAndLogout": "Disconnect & Logout",
  "appSidebar.signOutAllProfiles": "Sign Out All Profiles",
  "appSidebar.pushNotifications": "Push Notifications",
  "appSidebar.pushNotificationsOff": "Notifications are off in iOS Settings.",
  "appSidebar.openNotificationSettings": "Open Notification Settings",
  "appSidebar.enableNotificationsManually":
    "In Settings, go to Notifications, select this app, and turn on Allow Notifications.",
  "appSidebar.storefrontCountryCode": "App Store storefront: {countryCode}",
  "appSidebar.storefrontLoading": "Reading App Store storefront…",
  "appSidebar.storefrontUnavailable": "App Store storefront unavailable",
  "appSidebar.network": "Network: {chain}",
  "appSidebar.switchChain": "Switch to {chain}",
  "headerUserMenu.switchToProfile": "Switch to {profile} ({wallet})",
  "headerUserMenu.signOutAll": "Sign out all",
  "headerUserMenu.logout": "Logout",
  "webSidebar.account.loading": "Loading account",
  "webSidebar.account.connect": "Connect Wallet",
  "webSidebar.account.connectFailed":
    "Failed to open wallet connection. Please try again.",
  "webSidebar.account.retry": "Profile unavailable. Retry",
  "webSidebar.accountMenu.openAriaLabel": "Open account and profiles menu",
  "webSidebar.accountMenu.openWithSwitchAriaLabel":
    "Open account and profiles menu (double-click to switch profiles)",
  "headerWaveLinkAction.share": "Share wave",
  "headerWaveLinkAction.copy": "Copy wave link",
  "headerWaveLinkAction.feedback.shared": "Link shared",
  "headerWaveLinkAction.feedback.copied": "Link copied",
  "acceptConnection.incoming.profileStats": "TDH: {tdh} · Level: {level}",
  "openData.metadata.description": "Download public 6529 datasets.",
  "home.boostedDrop.anonymousAuthor": "Anonymous",
  "home.boostedDrop.badge": "Boosted drop",
  "home.boostedDrop.boost": "Boost",
  "home.boostedDrop.boostDrop": "Boost drop by {author}",
  "home.boostedDrop.boosted": "Boosted",
  "home.boostedDrop.boostCount.one": "{count} boost",
  "home.boostedDrop.boostCount.few": "{count} boosts",
  "home.boostedDrop.boostCount.many": "{count} boosts",
  "home.boostedDrop.compactAuthor": "by {author}",
  "home.boostedDrop.internalLinkSource": "{source} link",
  "home.boostedDrop.internalLinks.networkWaveScoreTitle": "Network: Wave Score",
  "home.boostedDrop.openDrop": "Open boosted drop from {author}",
  "home.boostedDrop.removeBoost": "Remove boost",
  "home.boostedDrop.removeBoostFromDrop": "Remove boost from drop by {author}",
  "home.boostedDrop.viewAuthor": "View {author}'s profile",
  ...homeNewcomerMessages,
  "home.mintSubscriptions.balanceLabel": "Balance",
  "home.mintSubscriptions.infoLinkAriaLabel":
    "Learn more about The Memes subscriptions",
  "home.mintSubscriptions.profileSubscriptionsLink": "My subscriptions",
  "home.mintSubscriptions.manageSubscriptionsLink": "Manage",
  "home.mintSubscriptions.connectToSubscribe": "Connect to Subscribe",
  "home.mintSubscriptions.connectFailed":
    "Failed to open wallet connection. Please try again.",
  "home.mintSubscriptions.awarenessLabel": "Subscription Minting",
  "home.mintSubscriptions.action.manage": "Manage",
  "home.mintSubscriptions.action.setUp": "Set up",
  "home.mintSubscriptions.subscribeLabel": "Subscribe",
  "home.mintSubscriptions.subscribedLabel": "Subscribed",
  "home.mintSubscriptions.aboveEligibility":
    "Requested {requested} · Eligible {eligible}",
  "home.mintSubscriptions.subscriptionsCount.none": "No subscriptions",
  "home.mintSubscriptions.subscriptionsCount.one": "x{count} subscription",
  "home.mintSubscriptions.subscriptionsCount.other": "x{count} subscriptions",
  "home.mintSubscriptions.subscriptionsLoading": "Loading subscription count",
  "home.mintSubscriptions.tooltip.connect":
    "Connect to set up subscription minting.",
  "home.mintSubscriptions.tooltip.dropped":
    "Subscription minting is closed for this drop.",
  "home.mintSubscriptions.tooltip.manage.one":
    "You are subscribed for x{count} copy of this drop.",
  "home.mintSubscriptions.tooltip.manage.few":
    "You are subscribed for x{count} copies of this drop.",
  "home.mintSubscriptions.tooltip.manage.many":
    "You are subscribed for x{count} copies of this drop.",
  "home.mintSubscriptions.tooltip.manageFallback":
    "You are subscribed for this drop.",
  "home.mintSubscriptions.tooltip.mintDay":
    "Subscription minting cannot be changed on mint day.",
  "home.mintSubscriptions.tooltip.profileSubscribe":
    "You are not subscribed for this drop.",
  "home.mintSubscriptions.tooltip.proxy":
    "Manage subscriptions from your own profile, not a proxy session.",
  "home.mintAllowlist.label": "Your allowance",
  "home.mintAllowlist.allocationsAriaLabel":
    "Mint allocations for the connected wallet",
  "home.mintAllowlist.connectWallet": "Connect your wallet to view details.",
  "home.mintAllowlist.checking": "Checking…",
  "home.mintAllowlist.notPublished":
    "Available once distribution is published.",
  "home.mintAllowlist.notFound": "None found for this wallet.",
  "home.mintAllowlist.unavailable": "Temporarily unavailable.",
  "home.mintAllowlist.phase.phase0": "Phase 0",
  "home.mintAllowlist.phase.phase1": "Phase 1",
  "home.mintAllowlist.phase.phase2": "Phase 2",
  "home.mintAllowlist.phase.public": "Public",
  "home.mintAllowlist.pill.airdrop": "{phase} · {airdrop}x Airdrop",
  "home.mintAllowlist.pill.allowlist": "{phase} · {allowlist}x Allowlist",
  "home.mintAllowlist.pill.mixed":
    "{phase} · {airdrop}x Airdrop · {allowlist}x Allowlist",
  "subscriptions.page.refreshError":
    "Some subscription data could not be refreshed. Previously loaded data may be out of date.",
  "subscriptions.upcoming.changeError": "Could not change token subscription.",
  "subscriptions.upcoming.countError": "Could not update subscription count.",
  "subscriptions.upcoming.countLabel": "Subscription Count: x{count}",
  "subscriptions.upcoming.countUpdatedDetail": "{title} #{token}: {count}.",
  "subscriptions.upcoming.subscribeSuccess": "Subscribed.",
  "subscriptions.upcoming.tokenTitle": "{title} #{token}",
  "subscriptions.upcoming.unsubscribeSuccess": "Unsubscribed.",
  "subscriptions.upcoming.subscribed": "Subscribed",
  "subscriptions.upcoming.notSubscribed": "Not subscribed",
  "subscriptions.upcoming.quantity":
    "Subscription quantity for {title} #{token}",
  "subscriptions.history.viewTransaction": "View transaction on Etherscan",
  "subscriptions.history.meme": "Meme",
  "subscriptions.history.contract": "Contract {address}",
  "subscriptions.history.quantity": "x{count}",
  "subscriptions.history.redeemedEntryTitle":
    "Redeemed Subscription for {contract} #{token} {count}",
  "subscriptions.history.redeemedAddress": "Airdrop Address: {address}",
  "subscriptions.history.redeemedBalance":
    "Balance after redemption: {balance}",
  "subscriptions.history.fromWallet": "from: {address}",
  "subscriptions.page.retry": "Retry",
  "subscriptions.airdrop.title": "Delivery address",
  "subscriptions.airdrop.change": "Change delivery address",
  "subscriptions.airdrop.empty": "No delivery address on file",
  "subscriptions.airdrop.set": "Set delivery address",
  "subscriptions.details.title": "Details",
  "subscriptions.details.status": "Status",
  "subscriptions.details.drops": "Drops funded",
  "subscriptions.details.mode": "Mode",
  "subscriptions.details.eligibility": "Eligibility",
  "subscriptions.details.none": "None",
  "subscriptions.details.unavailable": "Unavailable",
  "subscriptions.answer.covered": "Covered until {date}",
  "subscriptions.answer.runningLow": "Running low, covered until {date}",
  "subscriptions.answer.actionRequired": "Your next drop is not fully funded",
  "subscriptions.answer.actionRequiredVisitor":
    "The next intended drop is not fully funded",
  "subscriptions.answer.next.one": "Next: {drop} · {date} · {count} card.",
  "subscriptions.answer.next.many": "Next: {drop} · {date} · {count} cards.",
  "subscriptions.answer.today": "Minting today",
  "subscriptions.answer.keepMinting": "Top up to keep minting.",
  "subscriptions.answer.plan": "Plan a top up before then.",
  "subscriptions.answer.choose": "Turn on the drops you want below.",
  "subscriptions.answer.topUpAndChoose":
    "Top up, then turn on the drops you want below.",
  "subscriptions.answer.topUpFor": "Top up to receive The Memes #{token}.",
  "subscriptions.balance.loading": "Loading balance",
  "subscriptions.balance.refresh": "Refresh balance",
  "subscriptions.mode.label": "Automatic subscription mode",
  "subscriptions.mode.since": "{mode} since {date}",
  "subscriptions.mode.automaticDescription":
    "Automatic airdrops of all eligible drops unless you opt-out",
  "subscriptions.mode.manualDescription":
    "You have to opt-in to each specific drop",
  "subscriptions.settings.editions": "Edition Preference",
  "subscriptions.settings.all": "All eligible",
  "subscriptions.settings.loading": "Loading settings",
  "subscriptions.settings.eligibilityBadge": "Eligibility x{count}",
  "subscriptions.settings.allDescription":
    "You will receive all editions you are eligible for",
  "subscriptions.settings.oneDescription": "You will receive only one edition",
  "subscriptions.topUp.ios": "Top-up on 6529.io",
  "subscriptions.topUp.remaining": "Remaining {period} {number}",
  "subscriptions.topUp.remainingEon": "Remaining Eon {number}",
  "subscriptions.topUp.remainingEpoch": "Remaining Epoch {number}",
  "subscriptions.topUp.remainingEra": "Remaining Era {number}",
  "subscriptions.topUp.remainingPeriod": "Remaining Period {number}",
  "subscriptions.topUp.remainingSeason": "Remaining SZN {number}",
  "subscriptions.topUp.remainingYear": "Remaining Year {number}",
  "subscriptions.topUp.other": "Other",
  "subscriptions.topUp.countPlaceholder": "count",
  "subscriptions.topUp.customLabel": "Other card count",
  "subscriptions.topUp.more": "More",
  "subscriptions.topUp.less": "Less",
  "subscriptions.topUp.showDeepTime": "Show Deep Time Subscriptions",
  "subscriptions.topUp.hideDeepTime": "Hide Deep Time Subscriptions",
  "subscriptions.topUp.cancel": "Cancel",
  "subscriptions.upcoming.title": "Upcoming Drops",
  "subscriptions.upcoming.more": "More",
  "subscriptions.upcoming.showMore": "Show More",
  "subscriptions.upcoming.showLess": "Show Less",
  "subscriptions.upcoming.loading": "Loading upcoming drops",
  "subscriptions.upcoming.empty": "No upcoming drops found",
  "subscriptions.row.cards.one": "{count} card",
  "subscriptions.row.cards.many": "{count} cards",
  "subscriptions.history.title": "Subscription History",
  "subscriptions.history.redeemed": "Redeemed",
  "subscriptions.history.logs": "Log",
  "subscriptions.history.topups": "Top Ups",
  "subscriptions.history.redeemedTitle": "Redeemed Subscriptions",
  "subscriptions.history.logsTitle": "Log History",
  "subscriptions.history.topupsTitle": "Top Up History",
  "subscriptions.history.emptyRedeemed": "No Redeemed Subscriptions found",
  "subscriptions.history.emptyLogs": "No logs found",
  "subscriptions.history.emptyTopups": "No Top Ups found",
  "subscriptions.history.loading": "Loading {title}",
  "subscriptions.coverage.summary.nextFundedDrops": "Next {count} drops funded",
  "subscriptions.coverage.summary.fundedDropsAbout":
    "About {count} drops funded",
  "subscriptions.coverage.summary.fundedDropsAtLeast":
    "At least {count} drops funded",
  "subscriptions.coverage.summary.currentSettingsNote":
    "At the current mint price and current subscription settings.",
  "subscriptions.coverage.summary.paidTitle": "Subscription paid",
  "subscriptions.coverage.summary.paid":
    "The subscription for {meme} is already paid.",
  "subscriptions.coverage.summary.forecastSnapshot": "Last forecast: {funded}.",
  "subscriptions.coverage.summary.paymentUnavailable":
    "This subscription could not be checked. It will be checked again shortly.",
  "subscriptions.coverage.summary.uncoveredToday": "Today’s mint isn’t covered",
  "subscriptions.coverage.summary.uncovered":
    "The Memes #{token} isn’t covered",
  "subscriptions.coverage.summary.partiallyCoveredToday":
    "Today’s mint isn’t fully covered",
  "subscriptions.coverage.summary.partiallyCovered":
    "The Memes #{token} isn’t fully covered",
  "subscriptions.coverage.summary.partialEditions":
    "{funded} of {total} editions funded",
  "subscriptions.coverage.summary.partialDeadline.one":
    "Top up by {deadline} to receive the remaining {count} edition of The Memes #{token}.",
  "subscriptions.coverage.summary.partialDeadline.few":
    "Top up by {deadline} to receive the remaining {count} editions of The Memes #{token}.",
  "subscriptions.coverage.summary.partialDeadline.many":
    "Top up by {deadline} to receive the remaining {count} editions of The Memes #{token}.",
  "subscriptions.coverage.summary.deadlinePassed": "Deadline passed",
  "subscriptions.coverage.summary.expiredDeadline":
    "Top-up deadline: {deadline}.",
  "subscriptions.coverage.summary.viewHistory": "View history",
  "subscriptions.coverage.summary.topUpFutureDrops": "Top up for future drops",
  "subscriptions.coverage.summary.lastKnown": "Last known coverage",
  "subscriptions.coverage.summary.lastUpdated":
    "Last updated {time}. May be out of date.",
  "subscriptions.coverage.title": "Subscription coverage",
  "subscriptions.coverage.loading": "Loading subscription coverage",
  "subscriptions.coverage.unavailable":
    "Coverage is temporarily unavailable. Your subscription settings have not changed.",
  "subscriptions.coverage.visitor.unavailable":
    "Coverage is temporarily unavailable.",
  "subscriptions.coverage.visitor.noEligibility":
    "This profile is not currently eligible for an upcoming Meme mint.",
  "subscriptions.coverage.visitor.noSelections":
    "No drops are selected in Manual mode.",
  "subscriptions.coverage.visitor.unknown":
    "Some forecast information is missing.",
  "subscriptions.coverage.stale":
    "Last known coverage is shown and may be out of date.",
  "subscriptions.coverage.refresh": "Refresh coverage",
  "subscriptions.coverage.status.covered": "Covered",
  "subscriptions.coverage.status.planTopUp": "Plan a top up",
  "subscriptions.coverage.status.runningLow": "Running low",
  "subscriptions.coverage.status.actionRequired": "Action required",
  "subscriptions.coverage.status.notSetUp": "Not set up",
  "subscriptions.coverage.status.noEligibility": "No current eligibility",
  "subscriptions.coverage.status.noSelections": "No upcoming drops selected",
  "subscriptions.coverage.status.unknown": "Coverage unavailable",
  "subscriptions.coverage.action.setUp": "Set up",
  "subscriptions.coverage.action.chooseDrops": "Choose drops",
  "subscriptions.coverage.action.topUp": "Top up",
  "subscriptions.coverage.action.topUpSubscriptions": "Top up subscriptions",
  "subscriptions.coverage.action.manage": "Manage",
  "subscriptions.coverage.action.reviewSettings": "Review settings",
  "subscriptions.coverage.header.title": "Subscriptions",
  "subscriptions.coverage.mode.automatic": "Automatic",
  "subscriptions.coverage.mode.manual": "Manual",
  "subscriptions.coverage.mode.notConfigured": "Not configured",
  "subscriptions.coverage.balanceEth": "{amount} ETH",
  "subscriptions.coverage.dropsFunded.one": "{count} drop funded",
  "subscriptions.coverage.dropsFunded.many": "{count} drops funded",
  "subscriptions.coverage.eligibility": "Eligibility ×{count}",
  "subscriptions.coverage.eligibilityUnknown": "Eligibility unavailable",
  "subscriptions.coverage.editions.one": "One edition",
  "subscriptions.coverage.editions.all": "All eligible editions",
  "subscriptions.coverage.capacity": "Balance capacity",
  "subscriptions.coverage.capacityUnit": "mints",
  "subscriptions.coverage.allocated": "Forecast use",
  "subscriptions.coverage.allocatedUnit": "allocated",
  "subscriptions.coverage.basis":
    "Projected from current eligibility, settings, balance, and the published Meme schedule.",
  "subscriptions.coverage.fundedThrough": "Funded through",
  "subscriptions.coverage.fundedAtLeastThrough": "Funded at least through",
  "subscriptions.coverage.nextUnfunded": "Next unfunded",
  "subscriptions.coverage.summary.nextDrop": "Next drop",
  "subscriptions.coverage.projected": "Projected",
  "subscriptions.coverage.memeToken": "The Memes #{token}",
  "subscriptions.coverage.topUpBy":
    "Top up by {deadline} to receive The Memes #{token}.",
  "subscriptions.coverage.noDeadline":
    "No authoritative top-up deadline is available yet.",
  "subscriptions.coverage.recommended":
    "Recommended: add {amount} ETH for {count} funded drops.",
  "subscriptions.coverage.recommendedThrough":
    "Recommended: add {amount} ETH for {count} funded drops through The Memes #{token}.",
  "subscriptions.coverage.notSetUp.description":
    "Set up subscriptions to receive eligible Meme drops automatically or select individual drops.",
  "subscriptions.coverage.noEligibility.description":
    "This profile is not currently eligible for an upcoming Meme mint. Adding funds does not change eligibility.",
  "subscriptions.coverage.noSelections.description":
    "No drops are selected in Manual mode. Choose a drop to see how long your balance will last.",
  "subscriptions.coverage.unknown.description":
    "Some forecast information is missing. Review settings or refresh when the schedule is available.",
  "subscriptions.coverage.covered.description":
    "Your next selected drops are fully funded.",
  "subscriptions.coverage.earlyWarning.description":
    "You are covered for now. Plan a top up before coverage ends.",
  "subscriptions.coverage.runningLow.description":
    "Your balance covers only a few more selected drops.",
  "subscriptions.coverage.actionRequired.description":
    "The immediate next intended drop is not fully funded.",
  "subscriptions.coverage.actionRequired.oneFundedDescription":
    "One selected drop is fully funded. Add funds to cover more upcoming drops.",
  "subscriptions.coverage.header.through":
    "{status} · through The Memes #{token}, {date}",
  "subscriptions.coverage.header.atLeastThrough":
    "{status} · at least through The Memes #{token}, {date}",
  "subscriptions.coverage.header.noFundedThrough": "{status}",
  "subscriptions.page.title": "Subscription minting",
  "subscriptions.page.settingsTitle": "Minting settings",
  "subscriptions.page.learnMore": "Learn more",
  "subscriptions.page.topUpTitle": "Top up",
  "subscriptions.balance.title": "Subscription balance",
  "subscriptions.balance.ethUnit": "ETH",
  "subscriptions.balance.mintCapacity.one": "{count} mint available",
  "subscriptions.balance.mintCapacity.many": "{count} mints available",
  "subscriptions.balance.mintCapacity.unknown": "mint capacity unavailable",
  "subscriptions.topUp.recommended": "Recommended",
  "subscriptions.topUp.minimum": "Minimum for next drop",
  "subscriptions.topUp.coversDrops.one":
    "Funds {count} intended drop through The Memes #{token}",
  "subscriptions.topUp.coversDrops.few":
    "Funds {count} intended drops through The Memes #{token}",
  "subscriptions.topUp.coversDrops.many":
    "Funds {count} intended drops through The Memes #{token}",
  "subscriptions.topUp.chooseAmount": "Choose a top-up amount",
  "subscriptions.topUp.submit": "Top up {amount} ETH",
  "subscriptions.topUp.cardCount.one": "{count} Card",
  "subscriptions.topUp.cardCount.many": "{count} Cards",
  "subscriptions.topUp.cardOption.one": "{label} - {count} Card",
  "subscriptions.topUp.cardOption.many": "{label} - {count} Cards",
  "subscriptions.topUp.modalSubtitle.one": "{count} Card - {amount} ETH",
  "subscriptions.topUp.modalSubtitle.many": "{count} Cards - {amount} ETH",
  "subscriptions.topUp.validation.selectOption": "Select a top-up option",
  "subscriptions.topUp.validation.wallet":
    "You must have an active wallet connection to top up",
  "subscriptions.topUp.validation.priceMismatch":
    "The server lists a card price of {serverPrice} ETH but this page uses {localPrice} ETH, so nothing was sent. Refresh the page and try again.",
  "subscriptions.topUp.validation.amountMismatch":
    "This top-up amount does not match the selected number of cards, so nothing was sent. Refresh the page and try again.",
  "subscriptions.topUp.sendingTo": "Sending to",
  "subscriptions.notification.title": "Subscription coverage",
  "subscriptions.notification.earlyWarning":
    "Your subscription balance is getting low.",
  "subscriptions.notification.runningLow":
    "Only a few intended drops remain fully funded.",
  "subscriptions.notification.actionRequired":
    "Your immediate next intended drop is not fully funded.",
  "subscriptions.notification.through":
    "{count} · funded through The Memes #{token}, {date}",
  "subscriptions.notification.noRunway": "{count}",
  "subscriptions.notification.topUpBy":
    "Top up by {deadline} to receive The Memes #{token}.",
  "subscriptions.notification.nextUnfunded":
    "Next unfunded: The Memes #{token}, {date}.",
  "home.nextMint.status": "Next mint",
  "home.nextMint.noImage": "No image",
  "home.nextMint.untitled": "Untitled",
  "home.nextMint.anonymous": "Anonymous",
  "home.nextMint.stats.wave": "Wave",
  "home.nextMint.stats.submitted": "Submitted",
  "home.nextMint.stats.rating": "Rating",
  "home.nowMinting.editionDetails.toggle": "Edition Details",
  "home.nowMinting.editionDetails.mintDate": "Mint date",
  "home.nowMinting.editionDetails.fileType": "File type",
  "home.nowMinting.editionDetails.dimensions": "Dimensions",
  "home.nowMinting.editionDetails.collection": "Collection",
  "home.nowMinting.editionDetails.season": "Season",
  "home.nowMinting.editionDetails.distributionPlan": "Distribution Plan",
  "home.nowMinting.editionDetails.view": "View",
  "home.comingUp.title": "Coming up",
  "home.comingUp.credits.withNames": "with {names}",
  "home.comingUp.credits.moreNames": "+{count} more",
  "home.comingUp.credits.viewAllCredits": "View all collaborators on this drop",
  "home.comingUp.credits.anonymousArtist": "Anonymous",
  "home.comingUp.subtitle": "Next in queue and current vote leaders.",
  "home.comingUp.viewAll": "View all",
  "home.comingUp.loading": "Loading upcoming artwork…",
  "home.nowMinting.countdown.startsIn": "{phase} Starts In",
  "home.nowMinting.countdown.endsIn": "{phase} Ends In",
  "home.nowMinting.stats.soldOut": "Sold Out",
  "home.nowMinting.stats.unavailable": "Unavailable",
  "home.nowMinting.stats.edition": "Edition",
  "home.nowMinting.stats.status": "Status",
  "home.nowMinting.stats.mintPrice": "Mint price",
  "home.nowMinting.stats.floor": "Floor",
  "home.nowMinting.stats.balance.seized": "SEIZED x{count}",
  "home.nowMinting.stats.balance.unseized": "UNSEIZED",
  "home.exploreWaves.heading.title": "Tired of bot replies?",
  "home.exploreWaves.heading.subtitle":
    "Join the most interesting chats in crypto",
  "home.exploreWaves.status.defaultLabel": "waves",
  "home.exploreWaves.status.loading": "Loading {label}",
  "home.exploreWaves.status.empty": "No {label}",
  "home.exploreWaves.status.showing": "Showing {count} {label}",
  "home.exploreWaves.error.message":
    "Could not load {label}. Please try again.",
  "home.exploreWaves.error.retry": "Try again",
  "home.exploreWaves.viewAll": "View all",
  "waveChat.boostedDrops.display.description":
    "How boosted-drop cards show in chat.",
  "waveChat.boostedDrops.display.expanded": "Expanded",
  "waveChat.boostedDrops.display.hidden": "Hidden",
  "waveChat.boostedDrops.display.compact": "Compact",
  "waveChat.boostedDrops.display.label": "Boosted drops",
  "waveChat.boostedDrops.display.menuCurrent": "Boosted drops: {mode}",
  "waveChat.boostedDrops.display.sectionTitle": "Your display",
  "waveChat.boostedDrops.display.personalTooltip":
    "This setting only changes how boosted drops appear to you. It does not affect what other people see.",
  "waveChat.boostedDrops.display.personalTooltipAriaLabel":
    "About your display preference",
  "theMemes.documentTitle": "The Memes | Collections",
  "theMemes.description.collections": "Collections",
  "theMemes.mint.metadata.description":
    "View the latest mint from The Memes collection.",
  "theMemes.mint.openWebMint": "Mint on 6529.io",
  "theMemes.mint.connect.connectedProfile": "Connected Profile",
  "theMemes.mint.connect.profileStats": "TDH: {tdh} - Level: {level}",
  "theMemes.mint.connect.mintForMe": "Mint for me",
  "theMemes.mint.connect.mintForFren": "Mint for fren",
  "theMemes.title": "The Memes",
  "theMemes.sorting.regionLabel": "Meme sorting",
  "theMemes.sorting.sortBy": "Sort by",
  "theMemes.sorting.directionLegend": "Sort direction",
  "theMemes.sorting.ascendingLabel": "Sort ascending",
  "theMemes.sorting.descendingLabel": "Sort descending",
  "theMemes.sorting.sortButtonLabel": "Sort by {sort}",
  "theMemes.filters.triggerAriaLabel": "{filter}: {value}",
  "theMemes.filters.year.label": "Year",
  "theMemes.filters.year.all": "All Years",
  "theMemes.filters.year.option": "Year {year}",
  "theMemes.filters.season.label": "Season",
  "theMemes.filters.season.all": "All Seasons",
  "theMemes.filters.season.allForYear": "All Year {year}",
  "theMemes.loading.fetching": "Fetching",
  "theMemes.empty.title": "No memes found",
  "theMemes.empty.description": "Try a different season or sort option.",
  "theMemes.mint.transaction.title": "Mint The Memes",
  "theMemes.mint.transaction.titleWithTokenId": "Mint: The Memes #{tokenId}",
  "theMemes.mint.transaction.confirmWallet": "Confirm in your wallet",
  "theMemes.mint.transaction.submitted": "Transaction Submitted - SEIZING",
  "theMemes.mint.transaction.success": "SEIZED!",
  "theMemes.mint.transaction.error": "Transaction failed",
  "theMemes.mint.transaction.errorDetails": "{message}",
  "theMemes.mint.phaseCard.statusLabel": "Status",
  "theMemes.mint.phaseCard.status.upcoming": "UPCOMING",
  "theMemes.mint.phaseCard.status.active": "ACTIVE",
  "theMemes.mint.phaseCard.status.completed": "COMPLETED",
  "theMemes.mint.phaseCard.started": "Started",
  "theMemes.mint.phaseCard.ends": "Ends",
  "theMemes.mint.phaseCard.ended": "Ended",
  "theMemes.mint.phaseCard.expectedStart": "Expected start",
  "theMemes.mint.phaseCard.expectedEnd": "Expected end",
  "theMemes.mint.phaseCard.airdrops": "Airdrops: x{count}",
  "theMemes.mint.phaseEligibility.unlimited": "Unlimited spots",
  "theMemes.mint.phaseEligibility.loading": "Loading eligibility...",
  "theMemes.mint.phaseEligibility.unavailable": "Eligibility unavailable",
  "theMemes.mint.phaseEligibility.none": "No eligible spots",
  "theMemes.mint.phaseEligibility.allowlist.one": "{allowlist} eligible spot",
  "theMemes.mint.phaseEligibility.allowlist.few": "{allowlist} eligible spots",
  "theMemes.mint.phaseEligibility.allowlist.many": "{allowlist} eligible spots",
  "theMemes.mint.phaseEligibility.airdrop":
    "{airdrop}x Airdrop · nothing to mint",
  "theMemes.mint.phaseEligibility.mixed":
    "{allowlist}x Allowlist · {airdrop}x Airdrop",
  "theMemes.mint.subscriptionAirdrop.phase.phase0": "Phase 0",
  "theMemes.mint.subscriptionAirdrop.phase.phase1": "Phase 1",
  "theMemes.mint.subscriptionAirdrop.phase.phase2": "Phase 2",
  "theMemes.mint.subscriptionAirdrop.phase.public": "Public phase",
  "theMemes.mint.subscriptionAirdrop.pending.one":
    "{phase}: your subscription covers 1 card. It will be airdropped to {address}, so you do not need to mint it here.",
  "theMemes.mint.subscriptionAirdrop.pending.many":
    "{phase}: your subscription covers {count} cards. They will be airdropped to {address}, so you do not need to mint them here.",
  "theMemes.mint.subscriptionAirdrop.airdropped.one":
    "{phase}: your subscription card has been airdropped to {address}.",
  "theMemes.mint.subscriptionAirdrop.airdropped.many":
    "{phase}: your {count} subscription cards have been airdropped to {address}.",
  "theMemes.card.linkAriaLabel": "View {name}, card #{tokenId}",
  "theMemes.card.metric.unavailable": "-",
  "theMemes.card.metric.editionSize": "Edition Size: {value}",
  "theMemes.card.metric.tdh": "TDH: {value}",
  "theMemes.card.metric.collectors": "Collectors: {value}",
  "theMemes.card.metric.unique": "Unique: {value}",
  "theMemes.card.metric.uniqueExMuseum": "Unique Ex-Museum: {value}",
  "theMemes.card.metric.floorPrice": "Floor Price: {value}",
  "theMemes.card.metric.floorPriceUnavailable": "Floor Price: N/A",
  "theMemes.card.metric.highestOffer": "Highest Offer: {value}",
  "theMemes.card.metric.highestOfferUnavailable": "Highest Offer: N/A",
  "theMemes.card.metric.marketCap": "Market Cap: {value}",
  "theMemes.card.metric.marketCapUnavailable": "Market Cap: N/A",
  "theMemes.card.metric.volume": "Volume ({volumeType}): {value}",
  "theMemes.card.metric.ethValue": "{value} ETH",
  "theMemes.detail.mobile.readMore": "Read more",
  "theMemes.detail.mobile.showLess": "Show less",
  "theMemes.detail.mobile.showProperties": "Show all {count} properties",
  "theMemes.detail.mobile.fewerProperties": "Show fewer",
  "theMemes.detail.backLink.ariaLabel": "Back to The Memes",
  "theMemes.detail.heading.card": "Card {tokenId}",
  "theMemes.detail.heading.ariaLabel": "Card {tokenId} - {name}",
  "theMemes.detail.loadError.message":
    "We couldn't load this card. Please try again.",
  "theMemes.detail.loadError.retry": "Try again",
  "theMemes.detail.mainStageSubmission.title": "Main Stage Submission",
  "theMemes.detail.sections.ariaLabel": "Meme page sections",
  "theMemes.detail.history.ariaLabel": "Meme history sections",
  "theMemes.detail.tabs.overview": "Overview",
  "theMemes.detail.tabs.yourCards": "Your Cards",
  "theMemes.detail.tabs.details": "Details",
  "nftDetail.tabs.loading": "Loading section…",
  "theMemes.detail.tabs.references": "References",
  "theMemes.detail.tabs.collectors": "Collectors",
  "theMemes.detail.tabs.history": "History",
  "theMemes.detail.tabs.activity": "Activity",
  "theMemes.detail.tabs.cardActivity": "Card Activity",
  "theMemes.detail.tabs.timeline": "Timeline",
  "theMemes.detail.tabs.yourTransactions": "Your Transactions",
  ...EN_US_THE_MEMES_COLLECTORS_MESSAGES,
  ...THE_MEMES_DETAIL_LIVE_MESSAGES,
  ...THE_MEMES_DETAIL_ACTIVITY_MESSAGES,
  ...THE_MEMES_DETAIL_TIMELINE_MESSAGES,
  ...THE_MEMES_DETAIL_REFERENCES_MESSAGES,
  ...THE_MEMES_DETAIL_ARTIST_WORKS_MESSAGES,
  ...THE_MEMES_DETAIL_ART_MESSAGES,
  ...TIMELINE_MESSAGES,
  ...MEME_CALENDAR_MESSAGES,
  "theMemes.sort.age": "Age",
  "theMemes.sort.editionSize": "Edition Size",
  "theMemes.sort.meme": "Meme",
  "theMemes.sort.collectors": "Collectors",
  "theMemes.sort.tdh": "TDH",
  "theMemes.sort.uniquePercent": "Unique %",
  "theMemes.sort.uniquePercentExMuseum": "Unique % Exc. Museum",
  "theMemes.sort.floorPrice": "Floor Price",
  "theMemes.sort.marketCap": "Market Cap",
  "theMemes.sort.volume": "Volume",
  "theMemes.sort.highestOffer": "Highest Offer",
  "theMemes.volume.trigger": "Volume",
  "theMemes.volume.triggerWithValue": "Volume: {volumeType}",
  "theMemes.volume.24Hours": "24 Hours",
  "theMemes.volume.7Days": "7 Days",
  "theMemes.volume.30Days": "30 Days",
  "theMemes.volume.allTime": "All Time",
  "memeLab.documentTitle": "Meme Lab | Collections",
  "memeLab.title": "Meme Lab",
  "memeLab.collections.title": "Meme Lab Collections",
  "memeLab.collections.documentTitle":
    "{collectionName} | Meme Lab Collections",
  "memeLab.description.collections": "Collections",
  "memeLab.metadata.description":
    "Meme Lab is a 6529 NFT collection connected to The Memes.",
  "memeLab.sorting.regionLabel": "Meme Lab sorting",
  "memeLab.sorting.collectionRegionLabel": "Meme Lab collection sorting",
  "memeLab.sorting.sortBy": "Sort by",
  "memeLab.sorting.directionLegend": "Sort direction",
  "memeLab.sorting.ascendingLabel": "Sort ascending",
  "memeLab.sorting.descendingLabel": "Sort descending",
  "memeLab.sorting.sortButtonLabel": "Sort by {sort}",
  "memeLab.loading.fetching": "Fetching",
  "memeLab.results.gridLabel": "Meme Lab cards",
  "memeLab.results.artistGridLabel": "Meme Lab cards by {artistName}",
  "memeLab.results.collectionGridLabel": "Meme Lab cards in {collectionName}",
  "memeLab.collection.view": "view",
  "memeLab.collection.viewAriaLabel": "View {collectionName} collection",
  "memeLab.card.linkAriaLabel": "View {name}, Meme Lab card #{tokenId}",
  "memeLab.card.metric.unavailable": "-",
  "memeLab.card.metric.artists": "Artists: {value}",
  "memeLab.card.metric.editionSize": "Edition Size: {value}",
  "memeLab.card.metric.collectors": "Collectors: {value}",
  "memeLab.card.metric.unique": "Unique: {value}",
  "memeLab.card.metric.uniqueExMuseum": "Unique Ex-Museum: {value}",
  "memeLab.card.metric.floorPrice": "Floor Price: {value}",
  "memeLab.card.metric.floorPriceUnavailable": "Floor Price: N/A",
  "memeLab.card.metric.highestOffer": "Highest Offer: {value}",
  "memeLab.card.metric.highestOfferUnavailable": "Highest Offer: N/A",
  "memeLab.card.metric.marketCap": "Market Cap: {value}",
  "memeLab.card.metric.marketCapUnavailable": "Market Cap: N/A",
  "memeLab.card.metric.volume": "Volume ({volumeType}): {value}",
  "memeLab.card.metric.volumeUnavailable": "Volume ({volumeType}): N/A",
  "memeLab.card.metric.ethValue": "{value} ETH",
  "memeLab.sort.age": "Age",
  "memeLab.sort.editionSize": "Edition Size",
  "memeLab.sort.artists": "Artists",
  "memeLab.sort.collections": "Collections",
  "memeLab.sort.collectors": "Collectors",
  "memeLab.sort.uniquePercent": "Unique %",
  "memeLab.sort.uniquePercentExMuseum": "Unique % Exc. Museum",
  "memeLab.sort.floorPrice": "Floor Price",
  "memeLab.sort.marketCap": "Market Cap",
  "memeLab.sort.volume": "Volume",
  "memeLab.sort.highestOffer": "Highest Offer",
  ...MEME_LAB_DETAIL_MESSAGES,
  ...MARKET_DEPTH_MESSAGES,
  ...DISTRIBUTION_MESSAGES,
  "rememes.documentTitle": "ReMemes | Collections",
  "rememes.title": "ReMemes",
  "rememes.description.collections": "Collections",
  "rememes.logoAlt": "ReMemes",
  "rememes.actions.add": "Add ReMeme",
  "rememes.results.count": "(x{count})",
  "rememes.results.gridLabel": "ReMemes results",
  "rememes.sorting.filterLabel": "Sort",
  "rememes.sort.random": "Random",
  "rememes.sort.recentlyAdded": "Recently Added",
  "rememes.tokenType.filterLabel": "Token Type",
  "rememes.tokenType.all": "All",
  "rememes.tokenType.erc721": "ERC-721",
  "rememes.tokenType.erc1155": "ERC-1155",
  "rememes.memeReference.filterLabel": "Meme Reference",
  "rememes.memeReference.all": "All",
  "rememes.loading.fetching": "Fetching",
  "rememes.refresh.ariaLabel": "Refresh ReMemes results",
  "rememes.refresh.tooltip": "Refresh results",
  "rememes.card.linkAriaLabel": "View {name}, ReMeme #{tokenId}",
  "rememes.card.tokenAriaLabel": TOKEN_NUMBER_MESSAGE,
  "rememes.card.replicaCount": "(x{count})",
  "user.collected.cards.listLabel": "Collected cards",
  "user.collected.navigation.backToCollected": "Back to {profile}'s collected",
  "user.collected.empty.noCards": "No cards to display",
  "user.collected.empty.filtered": "No artwork matches these filters.",
  "user.collected.empty.clearFilters": "Clear filters",
  "user.collected.empty.fullSetter": "Congratulations, full setter!",
  "user.collected.empty.memesFullSetter":
    "Congratulations, The Memes full setter!",
  "user.collected.empty.seasonFullSetter":
    "Congratulations, {season} full setter!",
  "user.collected.empty.gradientFullSetter":
    "Congratulations, Gradient full setter!",
  "user.collected.empty.memeLabFullSetter":
    "Congratulations, Meme Lab full setter!",
  "user.collected.empty.nextGenFullSetter":
    "Congratulations, Next Gen full setter!",
  "user.collected.filters.view": "View",
  "user.collected.filters.view.native": "Native",
  "user.collected.filters.view.network": "Network",
  "user.collected.filters.collection": "Collection",
  "user.collected.filters.collection.all": "All",
  "user.collected.filters.collection.allCollections": "All Collections",
  "user.collected.filters.collection.unknown": "Unknown Collection",
  "user.collected.filters.collection.memes": "The Memes",
  "user.collected.filters.collection.nextgen": "NextGen",
  "user.collected.filters.collection.gradients": "Gradients",
  "user.collected.filters.collection.memeLab": "Meme Lab",
  "user.collected.filters.collection.network": "Network",
  "user.collected.filters.sortBy": "Sort By",
  "user.collected.filters.sort.tokenId": "Token ID",
  "user.collected.filters.sort.tdh": "TDH",
  "user.collected.filters.sort.rank": "Rank",
  "user.collected.filters.seized": "Seized",
  "user.collected.filters.seized.all": "All",
  "user.collected.filters.seized.allCards": "All Cards",
  "user.collected.filters.seized.seized": "Seized",
  "user.collected.filters.seized.notSeized": "Not Seized",
  "user.collected.filters.scrollLeft": "Scroll filters left",
  "user.collected.filters.scrollRight": "Scroll filters right",
  "profileCms.header.openWebsite": "Open {handle} website",
  "profileCms.header.website": "Website",
  "profileCms.nav.label": "{siteTitle} navigation",
  "profileCms.state.eyebrow": "Profile website",
  "profileCms.state.loading.title": "Loading website",
  "profileCms.state.empty.title": "Website page not found",
  "profileCms.state.empty.description":
    "This profile website is published, but this page is not available.",
  "profileCms.state.routeUnavailable.title": "Website route unavailable",
  "profileCms.error.title": "Website unavailable",
  "profileCms.error.retry": "Try again",
  "profileCms.error.description": "This profile website could not be rendered.",
  "profileCms.block.unsupported": "Unsupported block",
  "profileCms.block.videoUnavailable": "Video unavailable",
  "profileCms.block.audioUnavailable": "Audio unavailable",
  "profileCms.block.galleryUnavailable": "Gallery unavailable",
  "profileCms.block.openLink": "Open link",
  "profileCms.block.linkUnavailable": "Link unavailable",
  "profileCms.block.nftReferenceUnavailable": "NFT reference unavailable",
  "profileCms.block.collectionFallback": "Collection",
  "profileCms.block.transactionFallback": "Transaction",
  "profileCms.block.imageUnavailable": "Image unavailable",
  "profileCms.media.noCaptions":
    "No captions were provided for this media asset.",
  "profileCms.media.captionTrackLabel": "Description",
  "profileCms.reference.tokenTitle": TOKEN_NUMBER_MESSAGE,
  "profileCms.reference.chain": "Chain {chainId}",
  "profileCms.walletGallery.title": "Wallet gallery",
  "profileCms.walletGallery.summary.one": "{count} wallet",
  "profileCms.walletGallery.summary.many": "{count} wallets",
  "profileCms.walletGallery.blockNumber": "Block",
  "profileCms.walletGallery.capturedAt": "Captured",
  "profileCms.interactive.deepZoom.title": "Deep zoom preview",
  "profileCms.interactive.deepZoom.description":
    "This V1 renderer keeps deep zoom static until the interactive viewer is enabled.",
  "profileCms.interactive.embed.title": "Embedded media preview",
  "profileCms.interactive.embed.description":
    "This embed is not marked for sandboxed rendering.",
  "profileCms.interactive.embed.iframeTitle": "Embedded profile website media",
  "profileCms.interactive.object.title": "3D object preview",
  "profileCms.interactive.object.description":
    "Load the GLB or glTF viewer when you are ready to inspect the model.",
  "profileCms.interactive.room.title": "Room preview",
  "profileCms.interactive.room.description":
    "Enter a simple exhibition room. Every artwork still links to its canonical 2D detail page.",
  "profileCms.interactive.openSourceMedia": "Open source media",
  "profileCms.interactive.enterRoom": "Enter room",
  "profileCms.interactive.fullscreen": "Full screen",
  "profileCms.interactive.exitFullscreen": "Exit full screen",
  "profileCms.interactive.loadObject": "Load 3D object",
  "profileCms.interactive.loading": "Loading {progress}%",
  "profileCms.interactive.loadError":
    "The 3D preview could not be loaded. Use the 2D links below.",
  "profileCms.interactive.mobileFallback":
    "This mobile view uses the static poster and 2D links for a lighter, more reliable experience.",
  "profileCms.interactive.openFallback": "Open 2D fallback",
  "profileCms.interactive.roomWorksLabel": "Room artworks",
  "profileCms.interactive.lookLeft": "Look left",
  "profileCms.interactive.lookRight": "Look right",
  "profileCms.interactive.lookUp": "Look up",
  "profileCms.interactive.lookDown": "Look down",
  "profileCms.interactive.panLeft": "Pan left",
  "profileCms.interactive.panRight": "Pan right",
  "profileCms.interactive.panUp": "Pan up",
  "profileCms.interactive.panDown": "Pan down",
  "profileCms.interactive.canvasLabel": "Interactive 3D preview",
  "profileCms.interactive.budgetWarning":
    "This 3D asset is above the declared performance budget, so loading may be slow.",
  ...USER_BRAIN_SIDEBAR_MESSAGES,
  "user.collected.networkCards.listLabel": "Collected network cards",
  "user.collected.networkCards.empty": "No network tokens found",
  "user.collected.networkCards.defaultCollection": "Network",
  "user.collected.networkCards.defaultTokenName": TOKEN_NUMBER_MESSAGE,
  "user.collected.networkCards.imageAlt": "Network token image for {name}",
  "user.collected.networkCards.tokenLabel": "#{tokenId}",
  "profile.mute.action.mute": "Mute notifications",
  "profile.mute.action.unmute": "Unmute notifications",
  "profile.mute.action.muteAriaLabel": "Mute notifications from this profile",
  "profile.mute.action.unmuteAriaLabel":
    "Unmute notifications from this profile",
  "profile.mute.error.mute": "Couldn't mute this profile.",
  "profile.mute.error.unmute": "Couldn't unmute this profile.",
  "profile.mute.error.description": PLEASE_TRY_AGAIN,
  "profile.mute.status.muted": "Notifications from this profile are muted.",
  "profile.mute.status.unmuted":
    "Notifications from this profile are not muted.",
  "profile.subscriptions.noAllocation": "No subscription allocation",
  "profile.subscriptions.mintingToday.label": "Minting Today",
  "profile.subscriptions.mintingToday.tooltip":
    "No changes allowed on minting day",
  "drop.media.alt": "Drop media",
  "drop.media.processing": "Processing image",
  "drop.media.processingGeneric": "Processing media",
  "drop.media.loading": "Loading image",
  "drop.media.unavailable": "Image unavailable",
  "drop.media.viewOriginal": "View original",
  "drop.media.viewOptimized": "View optimized",
  "drop.media.originalGifAlt": "Original GIF animation",
  "drop.media.loadingOriginalGif": "Loading original GIF",
  "drop.media.originalGifFailed":
    "Couldn't load the original GIF. You can try again.",
  "drop.media.originalImageAlt": "Original image",
  "drop.media.loadingOriginalImage": "Loading original image",
  "drop.media.originalImageFailed":
    "Couldn't load the original image. You can try again.",
  "drop.media.previewAlt": "Expanded image preview",
  "drop.media.previewUnavailable": "Preview unavailable",
  "drop.media.linkFallback.tokenTitle": "{marketplace} · Token #{tokenId}",
  "drop.media.linkFallback.identity": "{chain} · {contract}",
  "drop.media.linkFallback.chain.ethereum": "Ethereum",
  "drop.media.linkFallback.linkLabel": "NFT link",
  "drop.media.linkFallback.openLink": "Open link",
  "drop.media.linkFallback.openAria": "Open {title}",
  "drop.media.linkFallback.openExternalAria":
    "Open {title} (opens in a new tab)",
  "drop.media.linkFallback.copyLink": "Copy link",
  "drop.media.linkFallback.linkCopied": "Link copied",
  "drop.media.linkFallback.copyListing": "Copy listing link",
  "drop.media.linkFallback.listingCopied": "Listing link copied",
  "drop.media.retryPreview": "Retry preview",
  "drop.media.unavailableGeneric": "Media unavailable",
  "drop.media.loadFailed": "Couldn’t load image.",
  "drop.media.videoLoadFailed": "Couldn’t load video.",
  "drop.media.retry": "Retry",
  "drop.media.gifAnimationAlt": "Animated GIF",
  "drop.media.expandedGifAnimationAlt": "Expanded GIF animation",
  "drop.media.playAnimation": "Play animation",
  "drop.media.pauseAnimation": "Pause animation",
  "drop.media.openPreview": "Open image preview",
  "drop.media.openMedia": "Open drop media",
  "drop.media.saveDialogTitle": "Save image",
  "media.saveOrShare": "Save or share",
  "media.saveOrShareNamed": "Save or share {name}",
  "leaderboard.saveOrSharePage": "Save or share page",
  "leaderboard.saveOrShareAllPages": "Save or share all pages",
  "media.download": "Download",
  "media.downloading": "Downloading",
  "media.saveOrShareMedia": "Save or share media",
  "media.saveToPhotos": "Save to Photos",
  "media.savedToPhotos": "Saved to Photos.",
  "media.photosAccessDenied":
    "Allow Photos access in iOS Settings to save this file.",
  "media.photosSaveFailed":
    "Couldn’t save this file to Photos. Try again or use Save to Files.",
  "media.photosDismiss": "OK",
  "media.close": "Close media",
  "media.cancelDownload": "Cancel download",
  "media.downloadComplete": "Download complete",
  "media.downloadDone": "Complete",
  "media.dismissDownloadComplete": "Dismiss download complete",
  "media.downloadFile": "Download file",
  "media.downloadingFile": "Downloading file",
  "media.downloadingProgress": "Downloading {percentage}%",
  "media.openInNewTab": "Open in new tab",
  "nextgen.token.resolutionLoading": "{resolution} Loading…",
  "nextgen.token.resolutionComingSoon": "{resolution} Coming Soon",
  "nextgen.token.comingSoon": "Coming Soon",
  "nextgen.token.openResolutionInNewTab":
    "Open {resolution} image in a new tab",
  "leaderboard.downloadPage": "Download Page",
  "leaderboard.downloadAllPages": "Download All Pages",
  "drop.additionalInfo.saveVideo": "Save video",
  "drop.additionalInfo.previewImage": "Preview Image",
  "drop.additionalInfo.promoVideo": "Promo Video",
  "drop.additionalInfo.additionalMedia": "Additional Media",
  "drop.additionalInfo.aboutArtist": "About the Artist",
  "drop.additionalInfo.commentary": "Artwork Commentary",
  "drop.additionalInfo.previewImageAlt": "Preview image",
  "drop.additionalInfo.mediaAlt": "Additional media {index}",
  "drop.additionalInfo.openPreviewImage": "Open preview image",
  "drop.additionalInfo.openMedia": "Open additional media {index}",
  "drop.sourceAddress.heading": "Source address",
  "drop.sourceAddress.description":
    "Where the artwork file is stored. Copy it to open the file with an Arweave or IPFS tool.",
  "drop.sourceAddress.copy": "Copy",
  "drop.sourceAddress.copyLabel": "Copy source address",
  "drop.sourceAddress.copied": "Source address copied",
  "drop.sourceAddress.copyUnconfirmed":
    "Couldn’t confirm the copy. Select the address to copy it.",
  "drop.sourceAddress.copyFailed": "Couldn’t copy the source address",
  "drop.media.processingFailed": "Image processing failed.",
  "drop.media.processingTimedOut": "Image processing timed out.",
  "media.interactive.untrustedContent": "Untrusted interactive content",
  "media.interactive.frameTitle": "Interactive HTML media",
  "media.interactive.loading": "Loading interactive media",
  "media.interactive.fullscreen": "Full screen",
  "walletAddress.copy.optionsAriaLabel": "Copy wallet options",
  "walletAddress.copy.ensAriaLabel": "Copy ENS name",
  "walletAddress.copy.walletAriaLabel": "Copy wallet address",
  "walletAddress.copy.tooltip": "Copy",
  "walletAddress.copy.copiedTooltip": "Copied",
  ...QR_SCANNER_MESSAGES,
  ...CAPACITOR_CONNECT_MESSAGES,
  ...E2EE_SHARED_MESSAGES,
  ...LEGACY_BROWSER_MESSAGES,
  "drops.additionalActionBadge.label": "Additional Action",
  "drops.additionalActionBadge.tooltip":
    "The creator marked this submission as promising an extra action beyond the artwork, such as an event, donation, physical item, airdrop, or future deliverable.",
  "drops.validatorBadge.label": "Validator on record since {date}",
  ...USER_PROFILE_TABS_MESSAGES,
  ...USER_PROFILE_IDENTITY_MOBILE_TABS_MESSAGES,
  ...MENTION_SHORTCUT_COMPOSER_MESSAGES,
  "waves.composer.mentions.level": "Level {level}",
  "waves.composer.mentions.profileAlt": "Profile for {handle}",
  ...GROUP_MENTION_COMPOSER_MESSAGES,
  ...MENTION_SHORTCUT_SETTINGS_MESSAGES,
  ...USER_PROFILE_HEADER_MESSAGES,
  ...USER_CIC_TYPE_MESSAGES,
  ...FOLLOWERS_MESSAGES,
  ...PROFILE_FOLLOW_MESSAGES,
  "waves.sidebar.pinControl.viewerChanged":
    "The active profile changed. Please try again.",
  ...wavesMoveMessages,
  ...QUICK_DM_MESSAGES,
  ...NOTIFICATIONS_FOLLOW_BUTTON_MESSAGES,
  ...NOTIFICATIONS_WAVE_CREATED_MESSAGES,
  ...NOTIFICATIONS_WAVE_FOLLOW_BUTTON_MESSAGES,
  ...NETWORK_GROUP_INSPECTION_MESSAGES,
  ...NETWORK_GROUP_FILTER_MESSAGES,
  ...NETWORK_HEADER_ACTION_MESSAGES,
  ...WAVE_DROPS_SEARCH_MODAL_MESSAGES,
  "waves.subwaves.accessWarning.title": "Parent wave restrictions apply",
  "waves.subwaves.accessWarning.message":
    "Some members of this group cannot access the parent wave, so they will not be able to open this subwave. You can still use this group.",
  "waves.subwaves.accessWarning.continue": "Continue anyway",
  "waves.subwaves.accessWarning.back": "Go back",
  "waves.subwaves.accessWarning.checkFailed":
    "Couldn't check parent wave access. Please try again.",
  ...GROUP_NFT_OWNERSHIP_MESSAGES,
  ...WAVE_PREVIEW_MESSAGES,
  ...PROFILE_ACTIVITY_RATE_MESSAGES,
  "profileActivity.heading": "Activity Log",
  "profileActivity.types": "Activity types",
  "profileActivity.filterTypesLabel": "Filter activity types: {title}",
  "profileActivity.loading": "Loading activity log",
  "profileActivity.empty": "No Activity Log",
  "profileActivity.loadError": "Unable to load activity log.",
  "profileActivity.retry": "Retry",
  ...aboutMessages,
  ...emmaSnapshotsMessages,
  ...networkTdhSharedMessages,
  ...networkTdhVerifyMessages,
  ...explainedKitMessages,
  ...explainedHubMessages,
  ...explainedTdhOverviewMessages,
  ...explainedTdhCheckMessages,
  ...explainedTdhDayMessages,
  ...explainedTdhSureMessages,
  ...explainedTdhSpecMessages,
  ...explainedTdhImplMessages,
  ...explainedTdhVersionsMessages,
  ...explainedTdhGlossaryMessages,
  ...explainedTdhHowMessages,
  ...explainedTdhWalletsMessages,
  ...explainedTdhDesignMessages,
  ...explainedTdhProofsMessages,
  ...explainedValidatorsHardwareMessages,
  ...pageMetadataMessages,
  ...utcScheduleMessages,
  ...identityMoveMessages,
  ...displayTimeZoneMessages,
  ...ABOUT_TECH_MESSAGES,
  ...REVIEWBOT_USAGE_MESSAGES,
  ...REMEMES_DETAIL_MESSAGES,
  ...MEDIA_VIDEO_MESSAGES,
  ...ATTACHMENT_MESSAGES,
  ...LINK_PREVIEW_MESSAGES,
  ...COMMON_MESSAGES,
  ...EN_US_PAGINATION_MESSAGES,
  ...EN_US_DATE_COUNTDOWN_MESSAGES,
  ...OPEN_DATA_DOWNLOAD_MESSAGES,
  ...DATE_PICKER_MESSAGES,
  ...MEME_DATA_TABLE_MESSAGES,
  ...searchMessages,
  ...NEW_VERSION_TOAST_MESSAGES,
  ...NAVIGATION_MESSAGES,
  "navigation.nfts.theMemes": "The Memes",
  "navigation.nfts.gradient": "6529 Gradient",
  "navigation.nfts.nextGen": "NextGen",
  "navigation.nfts.memeLab": "Meme Lab",
  "navigation.nfts.rememes": "ReMemes",
  "navigation.nfts.stream": "6529 Stream",
  "stream.placeholder.title": "6529 Stream",
  "stream.placeholder.body":
    "6529 Stream is being rebuilt. You can follow the work in the 6529-works repository on GitHub.",
  "stream.placeholder.repositoryLink": "6529-works on GitHub",
  "stream.placeholder.metadataDescription":
    "6529 Stream is being rebuilt. Follow the work in the 6529-works repository on GitHub.",
  "navigation.nfts.activity": "NFT Activity",
  "navigation.nfts.memesCalendar": "Memes Calendar",
  ...EULA_MESSAGES,
  "access.pageTitle": "Access Page",
  "access.codeInput.label": "Team Login",
  "access.codeInput.placeholder": "Enter password",
  "access.denied": "Access Denied!",
  "access.verifyFailed": "Could not verify access. Please try again.",
  "access.verifying": "Verifying code…",
  "access.openingPage": "Opening page…",
  ...GLOBAL_ERROR_MESSAGES,
  ...MAPPING_TOOL_MESSAGES,
  ...TITLE_CONTEXT_MESSAGES,
  ...MY_STREAM_CURATION_MESSAGES,
  ...BOOKMARK_MESSAGES,
  ...ARTWORK_DOCUMENTATION_INTEGRATION_MESSAGES,
  ...MEMES_QUICK_VOTE_MESSAGES,
  ...MEMES_WAVE_FOOTER_MESSAGES,
  ...DROP_REACTION_MESSAGES,
  ...WAVES_MOBILE_MESSAGES,
  ...PROFILE_WAVE_FEED_MESSAGES,
  "waves.quorumProposal.progress": "Proposal progress",
  "waves.quorumProposal.preview": "Preview",
  "waves.quorumProposal.discardMessage": "Unsaved changes will be lost.",
  "waves.artistPreview.submissionCategories": "Submission categories",
  "waves.artistPreview.activeSubmissions": "Active Submissions",
  "waves.artistPreview.mintedMemes": "Minted to Memes",
  ...THE_MEMES_MINT_SUCCESS_MESSAGES,
  ...THE_MEMES_MINT_PROGRESS_MESSAGES,
  ...CONTENT_MODERATION_MESSAGES,
  ...SIGNED_MESSAGES_MESSAGES,
  ...EN_US_RECEIPT_SHARED_MESSAGES,
  "collect.selection.processing": "Processing",
  "collect.goal.updatingAfterPurchase": "Updating your collection progress…",
  "collect.goal.updatePending":
    "Your purchase is confirmed. Collection progress is still updating; you can leave this page.",
  "collect.trade.purchasePending":
    "A purchase from this listing is pending. Check its progress in Orders.",
  "collect.selection.processingArtwork": "Processing purchase of {title}",
  "collect.receipt.loadError":
    "This receipt could not be loaded. Your transaction is unaffected. You can find your activity in Orders.",
  "collect.activity.title": "Transaction progress",
  "marketDepth.orders.requestedNotShown":
    "This listing is not in the current order book. Its receipt remains in Orders.",
  "collect.activity.completed": "Your activity is confirmed",
  "collect.activity.receiptReady": "Your receipt is ready in Orders.",
  "collect.activity.processing": "Your transaction is processing",
  "collect.activity.checking": "Checking transaction progress",
  "collect.activity.leave":
    "You can leave this page. Your transaction will continue, and you can check its progress in Orders.",
  "collect.activity.recover":
    "You can check the latest status in Orders. No new transaction will be sent automatically.",
  "collect.activity.viewOrders": "View in Orders",
  "collect.activity.dismiss": "Dismiss transaction progress",
  "waves.discovery.activeVotes": "Active Votes",
  "waves.discovery.recommendations": "Worth Checking Out",
  "waves.discovery.activeVotesDescription":
    "Community decisions powered by TDH.",
  "waves.discovery.recommendationsDescription":
    "Highly rated waves you don’t follow.",
  "waves.discovery.publicRecommendationsDescription":
    "Highly rated waves you don’t follow.",
  "waves.discovery.activeDiscussions": "Active discussions",
  "waves.discovery.unfollowedDiscussions":
    "Active discussions you are not yet following",
  "waves.discovery.newestWaves": "Newest waves",
  "waves.discovery.browseRecommendations": "Browse recommendations",
  "waves.discovery.label": "Wave discovery",
  "waves.discovery.expandSection": "Expand {section}",
  "waves.discovery.collapseSection": "Collapse {section}",
  "waves.publicDrop.title": "Drop #{number}",
  "waves.publicDrop.image": "{title} — image {number}",
  "waves.publicDrop.media": "Open attachment {number} ({type})",
  "waves.publicDrop.published": "Published {date} (UTC)",
  "waves.publicDrop.moreParts":
    "Connect your wallet to read the rest of this storm.",
  "waves.discovery.voteList": "Active voting waves",
  "waves.discovery.viewAll": "View all",
  "waves.discovery.viewVotes": "View all active votes",
  "waves.discovery.viewRecommendations": "View all recommendations",
  "waves.discovery.votingOpen": "Voting open",
  "waves.discovery.votingEnds": "Voting ends {date}",
  "waves.discovery.nextDecision": "Next result {date}",
  "waves.discovery.activeSubmissions.one": "{count} active submission",
  "waves.discovery.activeSubmissions.few": "{count} active submissions",
  "waves.discovery.activeSubmissions.other": "{count} active submissions",
  "waves.discovery.emptyVotes": "No active TDH votes right now.",
  "waves.discovery.emptyRecommendations": "No recommendations right now.",
  "waves.discovery.loadingRecommendations": "Loading recommendations…",
  "waves.discovery.loadingVotes": "Loading votes…",
  "waves.discovery.loadingAnnouncements": "Loading announcements…",
  "waves.discovery.recommendationsError": "Couldn’t load recommendations.",
  "waves.discovery.votesError": "Couldn’t load votes.",
  "memes.quickVote.loading":
    "Loading your next meme and your recent quick-vote amounts.",
  "waves.discovery.controls": "Discovery controls",
  "waves.discovery.scoreFormula": "Score formula",
  "waves.discovery.sort.label": "Wave discovery sort",
  "waves.discovery.sort.open": "Wave discovery sort: {sort}",
  "waves.discovery.sort.balanced": "Balanced",
  "waves.discovery.sort.quality": "Quality",
  "waves.discovery.sort.hot": "Hot",
  "waves.discovery.sort.rep": "REP",
  "waves.discovery.sort.newest": "Newest",
  "waves.discovery.sort.latestPosts": "Latest Posts",
  "waves.discovery.sort.status": "{sort} waves",
  "waves.discovery.filter.label": "Wave score threshold",
  "waves.discovery.filter.all": "All",
  "waves.discovery.filter.score": "Score 50+",
  "waves.discovery.filter.hot": "Hot 60+",
  "waves.discovery.filter.rep": "REP 60+",
  "waves.discovery.filter.empty": "No waves match these filters.",
  "waves.discovery.loading": "Loading waves…",
  "waves.discovery.error": "Couldn’t load waves.",
  "waves.discovery.retry": "Try again",
  "waves.discovery.loadMore": "Load more",
  "waves.discovery.voteDescription":
    "Explore ongoing TDH votes. Voting eligibility depends on each wave’s rules.",
  "waves.sidebar.openProfileFeed": "Profile Waves Feed",
  "waves.sidebar.profileFeedHeaderLabel": "Waves — Open Profile Waves Feed",
  "waves.sidebar.findWave": "Find a wave…",
  "waves.sidebar.createWave": "Create wave",
  "waves.sidebar.clearSearch": "Clear wave search",
  "waves.sidebar.closeSearch": "Close wave search",
  "waves.sidebar.searchResultCount": "Waves shown: {count}",
  "waves.sidebar.searchResults": "Search results · All waves",
  "waves.sidebar.searchHint": "Type at least 3 characters to search all waves.",
  "waves.sidebar.searchEmpty": "No waves found for “{query}”.",
  "waves.sidebar.collectionEmpty": "No waves in this collection yet.",
  "waves.sidebar.allWaves": "All Waves",
  "waves.sidebar.byCreator": "by {creator}",
} as const;
