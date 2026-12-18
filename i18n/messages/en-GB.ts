import safeCollectingMessages from "@/i18n/messages/safeCollecting.en-GB.json";
import delegationTapGuideMessages from "@/i18n/messages/delegationTapGuide.en-GB.json";
import networkTdhConsolidationMessages from "@/i18n/messages/networkTdhConsolidation.en-GB.json";
import { EN_US_DROP_METADATA_MESSAGES } from "@/i18n/messages/drop-metadata";
import { EN_SUBMISSION_DISCOVERY_MESSAGES } from "@/i18n/messages/submission-discovery";
import { EN_DROP_REQUIREMENT_MESSAGES } from "@/i18n/messages/drop-requirements";
import artworkShareMessages from "@/i18n/messages/artworkShare.en-GB.json";
import explainedKitMessages from "@/i18n/messages/explainedKit.en-GB.json";
import explainedHubMessages from "@/i18n/messages/explainedHub.en-GB.json";
import explainedTdhOverviewMessages from "@/i18n/messages/explainedTdhOverview.en-GB.json";
import explainedTdhCheckMessages from "@/i18n/messages/explainedTdhCheck.en-GB.json";
import explainedTdhDayMessages from "@/i18n/messages/explainedTdhDay.en-GB.json";
import explainedTdhHowMessages from "@/i18n/messages/explainedTdhHow.en-GB.json";
import explainedTdhWalletsMessages from "@/i18n/messages/explainedTdhWallets.en-GB.json";
import explainedTdhDesignMessages from "@/i18n/messages/explainedTdhDesign.en-GB.json";
import explainedTdhProofsMessages from "@/i18n/messages/explainedTdhProofs.en-GB.json";
import profileCmsAgentMessages from "@/i18n/messages/profileCmsAgent.en-GB.json";
import studioTemplateDescriptions from "@/i18n/messages/studioTemplateDescriptions.en-GB.json";
import profileCmsStudioUploadMessages from "@/i18n/messages/profileCmsStudioUpload.en-GB.json";
import studioWalletImportMessages from "@/i18n/messages/studioWalletImport.en-GB.json";
import { EN_GB_NEW_VERSION_TOAST_MESSAGES } from "@/i18n/messages/new-version-toast";
import { EN_GB_QR_SCANNER_MESSAGES } from "@/i18n/messages/qr-scanner";
import { EN_GB_PAGINATION_MESSAGES } from "@/i18n/messages/pagination";
import { EN_GB_DATE_COUNTDOWN_MESSAGES } from "@/i18n/messages/date-countdown";
import { EN_US_THE_MEMES_COLLECTORS_MESSAGES as EN_GB_THE_MEMES_COLLECTORS_MESSAGES } from "@/i18n/messages/the-memes-collectors";
import { TRANSFER_MESSAGES } from "@/i18n/messages/transfer";
import { THE_MEMES_MINT_SUCCESS_MESSAGES } from "@/i18n/messages/the-memes-mint-success";
import { THE_MEMES_MINT_PROGRESS_MESSAGES } from "@/i18n/messages/the-memes-mint-progress";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import profileCmsStudioMessages from "@/i18n/messages/profileCmsStudio.en-GB.json";

export const EN_GB_MESSAGES = {
  "desktop.home.playArtwork": "Play artwork",
  "desktop.home.stopArtwork": "Stop artwork",
  "waves.drops.searchModal.result.emoji": "Emoji {shortcode}",
  "waves.historyGap.load": "Load more messages",
  "waves.historyGap.loaded": "More messages loaded",
  "waves.historyGap.loading": "Loading more messages…",
  "waves.historyGap.retry": "Could not load messages. Try again",

  "waves.myVotes.sort": "Sort by",
  "waves.myVotes.select": "Select",
  "waves.myVotes.yourVotesInCredit": "Your votes in {credit}",
  "waves.myVotes.maxRating": "{label} {value}",
  "waves.myVotes.doneSelecting": "Done",
  "waves.myVotes.sort.voteAmount": "Your vote amount",
  "waves.myVotes.sort.leaderboard": "Leaderboard position",
  "waves.myVotes.sort.lastVoted": "Last voted",
  ...safeCollectingMessages,
  ...delegationTapGuideMessages,
  ...networkTdhConsolidationMessages,
  "waves.sidebar.rightPanel.followers.label": "Joined",
  "waves.sidebar.rightPanel.followers.open": "View joined followers",
  "waves.sidebar.rightPanel.followers.loading": "Loading joined count…",
  "waves.sidebar.rightPanel.followers.unavailable": "Joined count unavailable.",
  "waves.sidebar.rightPanel.followers.count": "Joined followers: {count}.",
  "network.groupFilter.filter": "Filter",
  "network.groupFilter.all": "All filters",
  "network.groupFilter.level": "Level",
  "network.groupFilter.tdh": "TDH",
  "network.groupFilter.nic": "NIC",
  "network.groupFilter.rep": "Rep",
  "network.groupFilter.nfts": "Required NFTs",
  "network.groupFilter.collections": "Collection Access",
  "network.groupFilter.xtdhGrant": "xTDH Grant",
  ...EN_SUBMISSION_DISCOVERY_MESSAGES,
  ...EN_DROP_REQUIREMENT_MESSAGES,
  ...EN_US_DROP_METADATA_MESSAGES,
  "profile.subscriptions.noAllocation": "No subscription allocation",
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
  ...explainedKitMessages,
  ...explainedHubMessages,
  ...explainedTdhOverviewMessages,
  ...explainedTdhCheckMessages,
  ...explainedTdhDayMessages,
  ...explainedTdhHowMessages,
  ...explainedTdhWalletsMessages,
  ...explainedTdhDesignMessages,
  ...explainedTdhProofsMessages,
  ...profileCmsStudioMessages,
  ...profileCmsAgentMessages,
  ...studioTemplateDescriptions,
  ...profileCmsStudioUploadMessages,
  ...studioWalletImportMessages,
  "profileCms.builder.gallery.snapshot.required":
    "Request and review a wallet snapshot before saving or publishing this gallery.",
  "profileCms.builder.publish.savedNotCurrent":
    "This signed publication is saved but is not the active website. Review version history before changing the website.",
  "profileCms.builder.gallery.snapshot.warning.unmeasuredImages":
    "Some image sizes could not be verified. Those works keep their NFT details without an image in the publication. Refresh the snapshot to try again.",
  "profileCms.builder.json.pending":
    "Apply or discard your JSON changes before saving or publishing.",
  "profileCms.builder.json.reviewPending": "Review JSON changes",
  "profileCms.builder.json.discardPending": "Discard JSON changes",
  "profileCms.builder.history.actionFailed":
    "The website could not be updated. Refresh version history and try again.",
  "profileCms.builder.gallery.snapshot.warning.unresolvedWallets":
    "Some wallet entries could not be resolved and are not part of this snapshot.",
  "profileCms.builder.gallery.snapshot.warning.truncated":
    "The snapshot hit the asset limit, so some indexed works are not shown.",
  "profileCms.builder.api.serverValidationInvalid":
    "Server validation found blocking issues in this package.",
  "profileCms.builder.drafts.title": "Saved drafts",
  "profileCms.builder.drafts.refresh": "Refresh drafts",
  "profileCms.builder.drafts.loading": "Loading...",
  "profileCms.builder.drafts.failed": "Could not load saved drafts.",
  "profileCms.builder.drafts.empty": "No saved drafts yet.",
  "profileCms.builder.drafts.version": "Version {version}",
  "profileCms.builder.drafts.load": "Load",
  "profileCms.builder.drafts.status.draft": "Draft",
  "profileCms.builder.drafts.status.validating": "Validating",
  "profileCms.builder.drafts.status.published": "Published",
  "profileCms.builder.drafts.status.failed": "Failed",
  "profileCms.builder.drafts.status.archived": "Archived",
  "profileCms.builder.drafts.status.superseded": "Superseded",
  "profileCms.builder.drafts.loadFailed":
    "This draft could not be loaded into the editor.",
  "profileCms.builder.publish.title": "Publish",
  "profileCms.builder.publish.description":
    "Save, validate, upload to decentralized storage, sign with your wallet, then publish this package as your primary profile website.",
  "profileCms.builder.publish.publish": "Publish website",
  "profileCms.builder.publish.publishing": "Publishing...",
  "profileCms.builder.publish.retry": "Retry",
  "profileCms.builder.publish.reSign": "Sign again",
  "profileCms.builder.publish.walletRequired":
    "Connect the wallet linked to this profile to sign the publish.",
  "profileCms.builder.publish.safeNotice":
    "Smart-contract wallet detected. Your wallet must support this signature request. If it cannot, use another authorized wallet for this profile.",
  "profileCms.builder.publish.success":
    "Published. Your profile website is now live at:",
  "profileCms.builder.publish.step.validate": "Save and validate draft",
  "profileCms.builder.publish.step.upload": "Upload to storage",
  "profileCms.builder.publish.step.sign": "Sign with wallet",
  "profileCms.builder.publish.step.publish": "Make website live",
  "profileCms.builder.publish.error.validationInvalid":
    "Server validation found blocking issues. Fix them, then publish again.",
  "profileCms.builder.publish.error.saveFailed":
    "Could not save the draft before publishing.",
  "profileCms.builder.publish.error.validateFailed":
    "The server validation request failed.",
  "profileCms.builder.publish.error.uploadFailed":
    "Uploading the package to decentralized storage failed.",
  "profileCms.builder.publish.error.signatureRejected":
    "The signature request was cancelled in your wallet.",
  "profileCms.builder.publish.error.signatureFailed":
    "Wallet signing failed. Check your wallet and try again.",
  "profileCms.builder.publish.error.deadlineExpired":
    "The signature deadline expired before publishing. Sign again to continue.",
  "profileCms.builder.publish.error.publishConflict":
    "The published website changed during this attempt. Review version history before publishing again.",
  "profileCms.builder.publish.error.storagePending":
    "Permanent storage is still making your signed publication available. Wait a moment, then retry. Your signature and saved version will be reused.",
  "profileCms.builder.publish.signedPublication": "Signed publication",
  "profileCms.builder.publish.signedPublicationHash": "Manifest hash: {hash}",
  "profileCms.builder.publish.error.publishFailed":
    "Publishing failed. Please try again.",
  "profileCms.builder.history.title": "Version history",
  "profileCms.builder.history.refresh": "Refresh",
  "profileCms.builder.history.loading": "Loading...",
  "profileCms.builder.history.unavailable":
    "Connect as this profile owner to view published versions.",
  "profileCms.builder.history.failed": "Could not load version history.",
  "profileCms.builder.history.empty": "No saved versions yet.",
  "profileCms.builder.history.version": "Version {version}",
  "profileCms.builder.history.primary": "Primary",
  "profileCms.builder.history.rollback": "Make primary",
  "profileCms.builder.history.rollbackFailed": "Rollback failed.",
  "profileCms.builder.history.confirm.title": "Confirm rollback",
  "profileCms.builder.history.confirm.body":
    "Point your primary profile website back to version {version}? This replaces the currently published version.",
  "profileCms.builder.history.confirm.confirm": "Confirm",
  "profileCms.builder.history.confirm.working": "Rolling back...",
  "profileCms.builder.history.confirm.cancel": "Cancel",
  "profileCms.builder.history.unpublish": "Unpublish website",
  "profileCms.builder.history.unpublishConfirm":
    "Remove this website from the public profile? Its saved versions remain available to restore.",
  "profileCms.builder.recovery.title":
    "An unsaved draft is available on this device.",
  "profileCms.builder.recovery.restore": "Recover draft",
  "profileCms.builder.recovery.discard": "Discard recovery",
  "profileCms.builder.recovery.failed":
    "This browser could not save a recovery copy. Save a draft or download JSON before leaving.",
  "profileCms.builder.recovery.unsaved": "Unsaved changes",
  "profileCms.builder.recovery.saved": "All changes saved",
  "profileCms.builder.recovery.leave":
    "Leave the editor with unsaved changes or an operation in progress? A recovery copy is kept when browser storage is available.",
  "profileCms.builder.recovery.replace":
    "Replace the current editor contents? Save or download your changes first.",
  "profileCms.builder.editor.advanced":
    "This package contains a custom site. Use JSON or Agent to edit it while preserving every page and asset.",
  "profileCms.builder.history.changed":
    "The public website was updated. It may take a few seconds for visitors to see the change.",
  "profileCms.builder.publish.error.stale":
    "The draft or wallet changed. Start publishing again.",
  "navigation.primary.loading.home": "Loading home",
  "navigation.primary.loading.discovery": "Loading discovery",
  "navigation.primary.loading.network": "Loading network",
  "navigation.primary.loading.collections": "Loading collections",
  "navigation.primary.loading.notifications": "Loading notifications",
  "headerSearch.wave.byAuthor": "by {author}",
  "headerSearch.wave.serial": "Wave #{serial}",
  "headerSearch.wave.label": "Wave",
  "waves.subwaves.accessWarning.title": "Parent wave restrictions apply",
  "waves.subwaves.accessWarning.message":
    "Some members of this group cannot access the parent wave, so they will not be able to open this subwave. You can still use this group.",
  "waves.subwaves.accessWarning.continue": "Continue anyway",
  "waves.subwaves.accessWarning.back": "Go back",
  "waves.subwaves.accessWarning.checkFailed":
    "Couldn't check parent wave access. Please try again.",
  "network.groupInspection.bulkRep": "REP everyone matching criteria",
  "network.groupInspection.bulkNic": "NIC everyone matching criteria",
  "network.groupInspection.bulkActionsLabel": "Bulk rating actions",
  "network.groupInspection.add": "Add",
  "network.groupInspection.subtract": "Subtract",
  "network.groupInspection.grant": "Grant",
  "network.groupInspection.cancel": "Cancel",
  "network.groupInspection.repCategory": "Rep Category",
  "network.groupInspection.clearCategory": "Clear category",
  "network.groupInspection.repCategoryRequired": "Please enter rep category",
  "network.groupInspection.creditSummary":
    "You can grant up to {credit} {matter} to each of {count} members of the group.",
  "network.groupInspection.progress": "{matter} Progress",
  "network.groupInspection.keepOpen":
    "Keep this window open while we distribute credits across the group.",
  "network.groupInspection.bulkRepSuccess": "REP distributed.",
  "network.groupInspection.bulkNicSuccess": "NIC distributed.",
  "network.groupInspection.source": "Source: filters + optional manual list",
  "user.brain.sidebar.createdHeading": "Created Waves",
  "user.brain.sidebar.createdMobileHeading": "Created",
  "user.brain.sidebar.recentlyActiveHeading": "Recently Active In",
  "user.brain.sidebar.lastPost": "Last post {time}",
  "user.brain.sidebar.noPostsByProfile": "No posts by this profile",
  "user.brain.sidebar.totalWavePosts.one": "{count} total wave post",
  "user.brain.sidebar.totalWavePosts.other": "{count} total wave posts",
  "user.brain.sidebar.privateWave": "Private wave",
  "user.brain.sidebar.loadingWaveActivity": "Loading profile wave activity",
  "user.brain.sidebar.loadingMoreWaveActivity":
    "Loading more profile wave activity",
  "user.brain.sidebar.desktopScrollRegionLabel": "Brain waves",
  "user.brain.sidebar.mobileStripLabel": "Brain waves",
  "user.brain.sidebar.createdEmpty": "No accessible created waves.",
  "user.brain.sidebar.recentEmpty": "No recent wave posts.",
  "user.brain.sidebar.createdLoadError": "Created waves could not be loaded.",
  "user.brain.sidebar.recentLoadError":
    "Recent wave activity could not be loaded.",
  "user.brain.sidebar.loadMoreError": "More waves could not be loaded.",
  "user.brain.sidebar.retry": "Retry",
  "user.brain.sidebar.retryLoadMore": "Retry loading more",
  "user.brain.sidebar.loadMore": "Load more",
  "user.brain.sidebar.loadingMore": "Loading…",
  "user.brain.sidebar.allWavesLoaded": "All waves loaded.",
  "user.brain.sidebar.more": "More",
  "user.brain.sidebar.showLess": "Show less",
  "user.brain.sidebar.showMore": "Show more",
  "user.brain.sidebar.viewMoreCreatedWaves": "View more created waves",
  "user.brain.sidebar.createdModalTitle": "Created waves by {profile}",
  "user.brain.sidebar.loadedCreatedCount.one": "Showing {count} loaded wave",
  "user.brain.sidebar.loadedCreatedCount.other": "Showing {count} loaded waves",
  "user.brain.sidebar.createdCount.one": "{count} created wave",
  "user.brain.sidebar.createdCount.other": "{count} created waves",
  "user.brain.sidebar.closeCreatedWaves": "Close created waves",
  "linkPreview.twitter.kind.article": "Article",
  "linkPreview.twitter.kind.post": "Post",
  "linkPreview.twitter.article.provider": "Article on X",
  "linkPreview.twitter.article.read": "Read article: {title}",
  "waves.drop.actions.menuLabel": "Drop actions",
  "waves.drop.actions.reactionPickerLabel": "Add reaction to drop",
  "waves.drop.actions.showMore": "Show more",
  "waves.drop.actions.showLess": "Show less",
  "media.video.captions": "Captions",
  "media.video.download": "Download media",
  "media.video.downloading": "Downloading media",
  "media.saveOrShare": "Save or share",
  "media.saveOrShareNamed": "Save or share {name}",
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
  "waves.voteInsights.downloadError": "Couldn't download voters.",
  "waves.voteInsights.downloadErrorDescription": "Please try again.",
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
  "saveToDevice.share": "Share",
  "saveToDevice.shareNamed": "Share {name}",
  "saveToDevice.shareMedia": "Share media",
  "saveToDevice.downloadNamed": "Download {name}",
  "saveToDevice.savedToGallery": "Saved to your gallery.",
  "saveToDevice.savedToDownloads": "Saved to Downloads.",
  "saveToDevice.failed":
    "Couldn’t save to your phone. Try again, or use Share.",
  "saveToDevice.denied":
    "Couldn’t save without storage access. Allow it in your phone’s settings, then try again.",
  "saveToDevice.sharePage": "Share page",
  "saveToDevice.shareAllPages": "Share all pages",
  "saveToDevice.shareResolution": "Share {resolution} image",
  "saveToDevice.shareTokenImage": "Share token image",
  "saveToDevice.shareTokenImageOptions": "Share token image options",
  "saveToDevice.shareAllVoters": "Share all voters as CSV",
  "leaderboard.downloadPage": "Download Page",
  "leaderboard.downloadAllPages": "Download All Pages",
  "nextgen.token.downloadResolution": "Download {resolution} image",
  "nextgen.token.downloadImage": "Download token image",
  "nextgen.token.downloadImageOptions": "Download token image options",
  "nextgen.token.saveOrShareOptions": "Save or share options",
  "leaderboard.saveOrSharePage": "Save or share page",
  "leaderboard.saveOrShareAllPages": "Save or share all pages",
  "nextgen.token.saveOrShareResolution": "Save or share {resolution} image",
  "waves.voteInsights.saveOrShareAllVoters": "Save or share all voters as CSV",
  "media.video.exitFullscreen": "Exit full screen",
  "media.video.fullscreen": "Full screen",
  "media.video.mute": "Mute video",
  "media.video.pause": "Pause video",
  "media.video.play": "Play video",
  "media.video.player": "Video player",
  "media.video.playPreview": "Play video preview",
  "media.video.position": "{current} of {duration}",
  "media.video.seek": "Seek video",
  "media.video.unmute": "Unmute video",
  "media.video.unsupported": "Your browser does not support the video tag.",
  "attachment.safety.ariaLabel": "Scanned and validated attachment",
  "attachment.safety.badge": "Scanned and validated",
  "attachment.safety.heading": "Attachment safety",
  "attachment.safety.hideDetails": "Hide safety details",
  "attachment.safety.sha256": "SHA-256",
  "attachment.safety.size": "Size {size}",
  "attachment.safety.viewDetails": "View safety details",
  "linkPreview.collection.maximumEdition": "Maximum edition",
  "linkPreview.collection.minted": "Minted",
  "linkPreview.collection.mintingLive": "Minting Live",
  "linkPreview.file.externalSource": "External source",
  "linkPreview.file.fact.mime": "MIME",
  "linkPreview.file.fact.size": "Size",
  "linkPreview.file.kind.archive": "Archive",
  "linkPreview.file.kind.audio": "Audio",
  "linkPreview.file.kind.binary": "Binary",
  "linkPreview.file.kind.code": "Code",
  "linkPreview.file.kind.csv": "CSV",
  "linkPreview.file.kind.document": "Document",
  "linkPreview.file.kind.image": "Image",
  "linkPreview.file.kind.pdf": "PDF",
  "linkPreview.file.kind.presentation": "Presentation",
  "linkPreview.file.kind.spreadsheet": "Spreadsheet",
  "linkPreview.file.kind.text": "Text",
  "linkPreview.file.kind.unknown": "File",
  "linkPreview.file.kind.video": "Video",
  "linkPreview.file.openSource": "Open source",
  "linkPreview.file.size.unit.B": "B",
  "linkPreview.file.size.unit.GB": "GB",
  "linkPreview.file.size.unit.KB": "KB",
  "linkPreview.file.size.unit.MB": "MB",
  "linkPreview.file.size.value": "{value} {unit}",
  "linkPreview.github.fact.mime": "MIME",
  "linkPreview.github.fact.type": "Type",
  "linkPreview.github.fileKind": "{kind} file",
  "linkPreview.etherscan.provider": "Etherscan",
  "linkPreview.etherscan.previewLabel": "Etherscan {kind} preview on {network}",
  "linkPreview.etherscan.open": "Open on Etherscan",
  "linkPreview.etherscan.copy": "Copy {kind}",
  "linkPreview.etherscan.copied": "{kind} copied",
  "linkPreview.etherscan.copyFailed": "{kind} could not be copied",
  "linkPreview.etherscan.retry": "Retry",
  "linkPreview.etherscan.loading": "Loading Etherscan preview",
  "linkPreview.etherscan.partial": "Some live details are unavailable",
  "linkPreview.etherscan.liveUnavailable": "Live data unavailable",
  "linkPreview.etherscan.legacy":
    "Legacy network — live data is unavailable for this archived explorer.",
  "linkPreview.etherscan.status.success": "Successful",
  "linkPreview.etherscan.status.pending": "Pending",
  "linkPreview.etherscan.status.reverted": "Reverted",
  "linkPreview.etherscan.status.finalized": "Finalised",
  "linkPreview.etherscan.status.proposed": "Proposed",
  "linkPreview.etherscan.status.future": "Future block",
  "linkPreview.etherscan.status.unknown": "Status unavailable",
  "linkPreview.etherscan.action.nativeTransfer": "{value} ETH sent",
  "linkPreview.etherscan.action.tokenTransfer": "Token transfer",
  "linkPreview.etherscan.action.contractCreation": "Contract created",
  "linkPreview.etherscan.action.contractInteraction": "Contract interaction",
  "linkPreview.etherscan.action.transaction": "Ethereum transaction",
  "linkPreview.etherscan.action.compound":
    "Compound {action}: {amount} {token}",
  "linkPreview.etherscan.description.tool":
    "A read-only link to an Etherscan tool. 6529 does not submit its form.",
  "linkPreview.etherscan.description.unknown":
    "An Etherscan page. Open it to inspect the full route.",
  "profileCms.block.audioUnavailable": "Audio unavailable",
  "profileCms.block.collectionFallback": "Collection",
  "profileCms.block.galleryUnavailable": "Gallery unavailable",
  "profileCms.block.imageUnavailable": "Image unavailable",
  "profileCms.block.linkUnavailable": "Link unavailable",
  "profileCms.block.nftReferenceUnavailable": "NFT reference unavailable",
  "profileCms.block.openLink": "Open link",
  "profileCms.block.transactionFallback": "Transaction",
  "profileCms.block.unsupported": "Unsupported block",
  "profileCms.block.videoUnavailable": "Video unavailable",
  "profileCms.builder.agent.error.baseHashMismatch":
    "Patch target package hash does not match the current draft.",
  "profileCms.builder.agent.error.baseHashMissing":
    "Patch target package hash is required.",
  "profileCms.builder.agent.error.baseVersionMismatch":
    "Patch target base version is stale for the current draft.",
  "profileCms.builder.agent.error.blockDuplicateId":
    "Block id {id} already exists in this draft.",
  "profileCms.builder.agent.error.blockFieldUnsupported":
    "Block field {field} is not editable by agent patches.",
  "profileCms.builder.agent.error.blockStructuralMix":
    "Structural block operations cannot be combined with other block mutations in one patch.",
  "profileCms.builder.agent.error.codeLabel": "Code: {code}",
  "profileCms.builder.agent.error.jsonInvalid":
    "Patch JSON could not be parsed.",
  "profileCms.builder.agent.error.metadataFieldUnsupported":
    "Metadata field {field} is not editable by agent patches.",
  "profileCms.builder.agent.error.navigationMissing":
    "Builder draft does not contain an editable navigation item.",
  "profileCms.builder.agent.error.operationUnsupported":
    "Builder review does not support {op}.",
  "profileCms.builder.agent.error.pageMissing":
    "Builder draft does not contain an editable homepage.",
  "profileCms.builder.agent.error.pathUnsupported":
    "Builder review cannot apply path {path}.",
  "profileCms.builder.agent.error.schemaInvalid":
    "Patch JSON does not match the agent patch schema.",
  "profileCms.builder.agent.error.targetDraftMismatch":
    "Patch target draft id does not match the current draft.",
  "profileCms.builder.agent.error.validationRejected":
    "Local package validation rejected this change ({code}).",
  "profileCms.builder.agent.error.valueInvalid":
    "Patch value is not valid for this operation.",
  "profileCms.builder.agent.packet.authorCopy": "Author copy",
  "profileCms.builder.agent.packet.derivedMetadata": "Derived metadata",
  "profileCms.builder.agent.packet.facts": "Facts",
  "profileCms.builder.agent.packet.label.assets": "Assets",
  "profileCms.builder.agent.packet.label.baseVersion": "Base version",
  "profileCms.builder.agent.packet.label.blocks": "Blocks",
  "profileCms.builder.agent.packet.label.canonical": "Canonical",
  "profileCms.builder.agent.packet.label.draft": "Draft",
  "profileCms.builder.agent.packet.label.issues": "Issues",
  "profileCms.builder.agent.packet.label.navigation": "Navigation",
  "profileCms.builder.agent.packet.label.package": "Package",
  "profileCms.builder.agent.packet.label.packageHash": "Package hash",
  "profileCms.builder.agent.packet.label.page": "Page",
  "profileCms.builder.agent.packet.label.payloadHash": "Payload hash",
  "profileCms.builder.agent.packet.label.profile": "Profile",
  "profileCms.builder.agent.packet.label.route": "Route",
  "profileCms.builder.agent.packet.label.site": "Site",
  "profileCms.builder.agent.packet.label.status": "Status",
  "profileCms.builder.agent.packet.label.writable": "Writable",
  "profileCms.builder.agent.packet.safety": "Source rules",
  "profileCms.builder.agent.packet.validation": "Validation diagnostics",
  "profileCms.builder.agent.packet.value.no": "No",
  "profileCms.builder.agent.packet.value.yes": "Yes",
  "profileCms.builder.agent.patch.accepted":
    "Patch validates against the current draft.",
  "profileCms.builder.agent.patch.applied": "Patch applied to this draft.",
  "profileCms.builder.agent.patch.apply": "Apply to draft",
  "profileCms.builder.agent.patch.description":
    "Paste or upload an agent patch, review the diff, then apply it to this draft.",
  "profileCms.builder.agent.patch.diff": "Proposed diff",
  "profileCms.builder.agent.patch.fileTooLarge":
    "Patch file is too large. Paste a smaller JSON patch.",
  "profileCms.builder.agent.patch.label": "Agent patch JSON",
  "profileCms.builder.agent.patch.rejected":
    "Patch was rejected before it could change the draft.",
  "profileCms.builder.agent.patch.review": "Review patch",
  "profileCms.builder.agent.patch.title": "Patch review",
  "profileCms.builder.agent.patch.upload": "Upload patch",
  "profileCms.builder.agent.source.description":
    "Export draft context for local tools and review the packet boundaries.",
  "profileCms.builder.agent.source.title": "Source packet",
  "profileCms.builder.api.disabled":
    "Builder API writes are not enabled in this frontend environment.",
  "profileCms.builder.api.draftSaved": "Draft saved.",
  "profileCms.builder.api.failed": "Builder API action failed.",
  "profileCms.builder.api.missingDraftId":
    "Save a draft before requesting publish.",
  "profileCms.builder.api.missingProfileId":
    "This route could not resolve a profile id for the builder API.",
  "profileCms.builder.api.profileNotAuthorized":
    "Connect as this profile before using backend builder actions.",
  "profileCms.builder.api.publishRequiresSignedStorage":
    "Publishing needs the signed decentralized storage flow and is not enabled in this MVP.",
  "profileCms.builder.api.serverValidationCompleted":
    "Server validation completed.",
  "profileCms.builder.block.body": "Body",
  "profileCms.builder.block.buttonLabel": "Button label",
  "profileCms.builder.block.buttonLink": "Button link",
  "profileCms.builder.block.buttonUrl": "Button URL",
  "profileCms.builder.block.callout": "Callout",
  "profileCms.builder.block.calloutTitle": "Callout title",
  "profileCms.builder.block.caption": "Caption",
  "profileCms.builder.block.citation": "Citation",
  "profileCms.builder.block.heading": "Heading",
  "profileCms.builder.block.headingText": "Heading text",
  "profileCms.builder.block.image": "Image",
  "profileCms.builder.block.imageAlt": "Image alt text",
  "profileCms.builder.block.imageUri": "Image URI",
  "profileCms.builder.block.quote": "Quote",
  "profileCms.builder.block.quoteText": "Quote text",
  "profileCms.builder.block.remove": "Remove",
  "profileCms.builder.block.richText": "Rich text",
  "profileCms.builder.block.roomImageUri": "Room artwork URI",
  "profileCms.builder.block.roomStyle": "Room style",
  "profileCms.builder.block.roomStyle.darkRoom": "Dark room",
  "profileCms.builder.block.roomStyle.salon": "Salon",
  "profileCms.builder.block.roomStyle.wall": "Simple wall",
  "profileCms.builder.block.roomStyle.whiteCube": "White cube",
  "profileCms.builder.block.roomTitle": "Room work title",
  "profileCms.builder.block.roomViewer": "3D room",
  "profileCms.builder.block.tone": "Tone",
  "profileCms.builder.blocks.title": "Blocks",
  "profileCms.builder.cta.publish": "Publish",
  "profileCms.builder.cta.saveDraft": "Save draft",
  "profileCms.builder.cta.serverValidate": "Server validate",
  "profileCms.builder.field.navigationLabel": "Primary nav label",
  "profileCms.builder.field.pageDescription": "Page description",
  "profileCms.builder.field.pageTitle": "Page title",
  "profileCms.builder.field.siteDescription": "Site description",
  "profileCms.builder.field.siteTitle": "Site title",
  "profileCms.builder.field.socialImageAsset": "Social image asset id",
  "profileCms.builder.field.themeAccent": "Theme accent",
  "profileCms.builder.gallery.assets.empty": "No works were found.",
  "profileCms.builder.gallery.assets.feature": "Feature work",
  "profileCms.builder.gallery.assets.hide": "Hide",
  "profileCms.builder.gallery.assets.mediaPartial": "Media pending",
  "profileCms.builder.gallery.assets.mediaReady": "Media ready",
  "profileCms.builder.gallery.assets.moveDown": "Move down",
  "profileCms.builder.gallery.assets.moveUp": "Move up",
  "profileCms.builder.gallery.assets.owner": "Owner: {owner}",
  "profileCms.builder.gallery.assets.title": "Works",
  "profileCms.builder.gallery.assets.unfeature": "Unfeature work",
  "profileCms.builder.gallery.assets.unhide": "Unhide",
  "profileCms.builder.gallery.collections.count": "{count} visible works",
  "profileCms.builder.gallery.collections.feature": "Feature collection",
  "profileCms.builder.gallery.collections.title": "Featured collections",
  "profileCms.builder.gallery.collections.unfeature": "Unfeature collection",
  "profileCms.builder.gallery.review.description":
    "Review the frozen wallet snapshot before saving the generated gallery package.",
  "profileCms.builder.gallery.review.empty":
    "Request a wallet snapshot to review assets, collections, media status, and generated preview.",
  "profileCms.builder.gallery.review.title": "Snapshot review",
  "profileCms.builder.gallery.settings": "Gallery settings",
  "profileCms.builder.gallery.snapshot.api": "Backend snapshot",
  "profileCms.builder.gallery.snapshot.signInRequired":
    "Sign in to request a wallet snapshot.",
  "profileCms.builder.gallery.snapshot.sessionExpired":
    "Your session could not be verified. Sign in again to request a wallet snapshot.",
  "profileCms.builder.gallery.snapshot.failed":
    "Gallery snapshot could not be created.",
  "profileCms.builder.gallery.snapshot.fixture": "Fixture snapshot",
  "profileCms.builder.gallery.snapshot.loading": "Requesting...",
  "profileCms.builder.gallery.snapshot.loadingDetail":
    "Collecting holdings and media candidates for review.",
  "profileCms.builder.gallery.snapshot.request": "Request snapshot",
  "profileCms.builder.gallery.snapshot.warning.fixtureBackendDisabled":
    "Fixture snapshot used until the gallery backend snapshot endpoint is enabled.",
  "profileCms.builder.gallery.snapshot.warning.partialMedia":
    "Some media may be pending or unavailable in the reviewed snapshot.",
  "profileCms.builder.gallery.summary.hidden": "Hidden works",
  "profileCms.builder.gallery.summary.partial": "Partial media",
  "profileCms.builder.gallery.summary.visible": "Visible works",
  "profileCms.builder.gallery.summary.wallets": "Wallets",
  "profileCms.builder.gallery.wallets.emptyError":
    "Enter at least one ETH address or ENS name.",
  "profileCms.builder.gallery.wallets.help":
    "Paste one or more ETH addresses or ENS names, separated by commas, spaces, or new lines.",
  "profileCms.builder.gallery.wallets.invalidError":
    "These wallet entries need attention: {entries}",
  "profileCms.builder.gallery.wallets.label": "Wallets or ENS names",
  "profileCms.builder.gallery.wallets.title": "Wallet sources",
  "profileCms.builder.json.downloadPackage": "Download package JSON",
  "profileCms.builder.json.downloadSchemaBundle": "Download schemas",
  "profileCms.builder.json.downloadSourcePacket": "Download source packet",
  "profileCms.builder.json.import": "Import JSON",
  "profileCms.builder.json.importFailed": "Package JSON could not be imported.",
  "profileCms.builder.json.label": "Package candidate",
  "profileCms.builder.json.title": "Package JSON",
  "profileCms.builder.pageDescription":
    "Build and preview a profile-native CMS site package.",
  "profileCms.builder.pageSettings": "Homepage settings",
  "profileCms.builder.pageTitle": "Profile CMS builder",
  "profileCms.builder.publishState.draftId": "Draft id",
  "profileCms.builder.publishState.noDraft": "No saved draft",
  "profileCms.builder.publishState.packageHash": "Package hash",
  "profileCms.builder.publishState.payloadHash": "Payload hash",
  "profileCms.builder.publishState.pending":
    "Save a draft to keep an editable version. Publish when you are ready to make this website public.",
  "profileCms.builder.publishState.title": "Draft and publish state",
  "profileCms.builder.siteSettings": "Site settings",
  "profileCms.builder.tab.agent": "Agent",
  "profileCms.builder.tab.editor": "Editor",
  "profileCms.builder.tab.json": "JSON",
  "profileCms.builder.tab.preview": "Preview",
  "profileCms.builder.templates.gallery": "Gallery",
  "profileCms.builder.templates.homepage": "Basic homepage",
  "profileCms.builder.templates.room": "3D room",
  "profileCms.builder.templates.status.comingSoon": "Coming soon",
  "profileCms.builder.templates.title": "Site template",
  "profileCms.builder.templates.walletGallery": "Wallet gallery",
  "profileCms.builder.validation.focusField": "Focus field",
  "profileCms.builder.validation.invalid": "Package candidate needs changes.",
  "profileCms.builder.validation.issueDetail":
    "Review this field before saving or publishing.",
  "profileCms.builder.validation.noIssues": "No validation issues.",
  "profileCms.builder.validation.severity.error": "Error",
  "profileCms.builder.validation.severity.warning": "Warning",
  "profileCms.builder.validation.title": "Validation",
  "profileCms.builder.validation.valid": "Package candidate is valid.",
  "profileCms.builder.workspaceLabel": "CMS builder workspace",
  "profileCms.error.description": "This profile website could not be rendered.",
  "profileCms.error.retry": "Try again",
  "profileCms.error.title": "Website unavailable",
  "profileCms.header.openWebsite": "Open {handle} website",
  "profileCms.header.website": "Website",
  "profileCms.interactive.budgetWarning":
    "This 3D asset is above the declared performance budget, so loading may be slow.",
  "profileCms.interactive.canvasLabel": "Interactive 3D preview",
  "profileCms.interactive.deepZoom.description":
    "This V1 renderer keeps deep zoom static until the interactive viewer is enabled.",
  "profileCms.interactive.deepZoom.title": "Deep zoom preview",
  "profileCms.interactive.embed.description":
    "This embed is not marked for sandboxed rendering.",
  "profileCms.interactive.embed.iframeTitle": "Embedded profile website media",
  "profileCms.interactive.embed.title": "Embedded media preview",
  "profileCms.interactive.enterRoom": "Enter room",
  "profileCms.interactive.exitFullscreen": "Exit full screen",
  "profileCms.interactive.fullscreen": "Full screen",
  "profileCms.interactive.loadError":
    "The 3D preview could not be loaded. Use the 2D links below.",
  "profileCms.interactive.loadObject": "Load 3D object",
  "profileCms.interactive.loading": "Loading {progress}%",
  "profileCms.interactive.mobileFallback":
    "This mobile view uses the static poster and 2D links for a lighter, more reliable experience.",
  "profileCms.interactive.object.description":
    "Load the GLB or glTF viewer when you are ready to inspect the model.",
  "profileCms.interactive.object.title": "3D object preview",
  "profileCms.interactive.openFallback": "Open 2D fallback",
  "profileCms.interactive.openSourceMedia": "Open source media",
  "profileCms.interactive.room.description":
    "Enter a simple exhibition room. Every artwork still links to its canonical 2D detail page.",
  "profileCms.interactive.room.title": "Room preview",
  "profileCms.interactive.roomWorksLabel": "Room artworks",
  "profileCms.media.captionTrackLabel": "Description",
  "profileCms.media.noCaptions":
    "No captions were provided for this media asset.",
  "profileCms.nav.label": "{siteTitle} navigation",
  "profileCms.reference.chain": "Chain {chainId}",
  "profileCms.reference.tokenTitle": "Token #{tokenId}",
  "profileCms.state.empty.description":
    "This profile website is published, but this page is not available.",
  "profileCms.state.empty.title": "Website page not found",
  "profileCms.state.eyebrow": "Profile website",
  "profileCms.state.loading.title": "Loading website",
  "profileCms.state.routeUnavailable.title": "Website route unavailable",
  "profileCms.walletGallery.blockNumber": "Block",
  "profileCms.walletGallery.capturedAt": "Captured",
  "profileCms.walletGallery.summary.many": "{count} wallets",
  "profileCms.walletGallery.summary.one": "{count} wallet",
  "profileCms.walletGallery.title": "Wallet gallery",
  "drop.media.alt": "Drop media",
  "drop.media.processing": "Processing image",
  "drop.media.loading": "Loading image",
  "drop.media.unavailable": "Image unavailable",
  "drop.media.loadFailed": "Couldn’t load image.",
  "drop.media.videoLoadFailed": "Couldn’t load video.",
  "drop.media.retry": "Retry",
  "drop.media.openPreview": "Open image preview",
  "drop.media.openMedia": "Open drop media",
  "drop.media.saveDialogTitle": "Save image",
  "drop.media.processingFailed": "Image processing failed.",
  "drop.media.processingTimedOut": "Image processing timed out.",
  "media.interactive.frameTitle": "Interactive HTML media",
  "media.interactive.loading": "Loading interactive media",
  "media.interactive.fullscreen": "Full screen",
  "quickDm.regionAriaLabel": "Quick direct messages",
  "quickDm.openButtonAriaLabel": "Open quick direct messages",
  "quickDm.openButtonUnreadAriaLabel":
    "Open quick direct messages, {count} unread messages",
  "quickDm.openButtonTitle": "Direct messages",
  "quickDm.placeholderTitle": "Select a Conversation",
  "quickDm.placeholderBody":
    "Choose a direct message conversation from the sidebar to view messages and continue the discussion.",
  "quickDm.listTitle": "Messages",
  "quickDm.chatTitleFallback": "Messages",
  "quickDm.closeAriaLabel": "Close quick direct messages",
  "quickDm.backAriaLabel": "Back to direct message list",
  "quickDm.openAll": "Open all messages",
  "quickDm.openAllAriaLabel": "Open all direct messages",
  "quickDm.showAll": "Show all",
  "quickDm.openConversation": "Open conversation",
  "quickDm.openConversationAriaLabel": "Open conversation with {name}",
  "quickDm.unreadCountAriaLabel": "{count} unread messages",
  "quickDm.unreadPreview": "New messages",
  "quickDm.noMessagesYet": "No messages yet",
  "quickDm.emptyTitle": "No direct messages yet",
  "quickDm.loadingStatus": "Loading direct messages",
  "quickDm.chatLoadError": "Unable to load this conversation.",
  ...EN_GB_QR_SCANNER_MESSAGES,
  ...EN_GB_NEW_VERSION_TOAST_MESSAGES,
  "waves.chat.fileUploadAreaAriaLabel": "Wave chat file upload area",
  "waves.chat.guidelinesDialog.title": "Wave guidelines",
  "waves.chat.guidelinesDialog.description":
    "Review this wave's guidelines before sending your first message.",
  "waves.chat.guidelinesDialog.guidelinesLabel": "Guidelines",
  "waves.chat.guidelinesDialog.actionHint":
    "Agree sends your message. Decline keeps it as a draft.",
  "waves.chat.guidelinesDialog.agree": "Agree",
  "waves.chat.guidelinesDialog.decline": "Decline",
  "waves.chat.guidelinesDialog.loadErrorTitle":
    "Couldn't load the wave guidelines.",
  "waves.chat.guidelinesDialog.loadErrorDescription":
    "Please try again before sending your message.",
  "waves.loadingStatus": "Loading waves",
  "waves.threadLoadError": "This thread could not be loaded.",
  "waves.gifPicker.open": "Add GIF",
  "waves.gifPicker.dialogTitle": "GIF search",
  "waves.gifPicker.searchPlaceholder": "Search GIFs",
  "waves.gifPicker.noResults": "No GIFs found.",
  "waves.gifPicker.poweredBy": "Powered by {brandName}",
  "waves.gifPicker.poweredByPrefix": "Powered by",
  "waves.gifPicker.status.checking": "Checking GIF search...",
  "waves.gifPicker.status.ready": "GIF search is ready.",
  "waves.gifPicker.unavailable.title": "GIF search is temporarily unavailable.",
  "waves.gifPicker.unavailable.hint": "You can upload a GIF file instead.",
  "waves.poll.actions.viewResults": "View results",
  "waves.poll.actions.vote": "Vote",
  "waves.poll.actions.changeVote": "Change vote",
  "waves.poll.status.voted": "Voted",
  "waves.poll.status.updated": "Updated",
  "waves.composer.placeholder.createDrop": "Create a drop",
  "waves.composer.placeholder.writeChatMessage": "Write a message",
  "waves.composer.placeholder.dropReply": "Drop a reply",
  "waves.composer.placeholder.postReply": "Post a reply",
  "waves.composer.placeholder.quoteDrop": "Quote a drop",
  "waves.composer.placeholder.postQuote": "Post a quote",
  "waves.poll.composer.title": "Create poll",
  "waves.poll.composer.questionPlaceholder": "Ask a poll question",
  "waves.poll.composer.questionRequired": "Add a poll question.",
  "waves.poll.composer.mode.groupLabel": "Poll response type",
  "waves.poll.composer.mode.single": "Single",
  "waves.poll.composer.mode.multiple": "Multiple",
  "waves.poll.composer.mode.singleDescription": "Voters can select one option.",
  "waves.poll.composer.mode.multipleDescription":
    "Voters can select more than one option.",
  "waves.poll.composer.optionLabel": "Poll option {number}",
  "waves.poll.composer.optionPlaceholder": "Option {number}",
  "waves.poll.composer.removeOption": "Remove option {number}",
  "waves.poll.composer.add": "Add poll",
  "waves.poll.composer.addOption": "Add option",
  "waves.poll.composer.remove": "Remove poll",
  "waves.poll.composer.closingTime": "Closing time",
  "waves.poll.composer.onlyDroppersCanRespond":
    "Only people who can chat can respond",
  "waves.poll.composer.anonymous": "Anonymous poll",
  "waves.poll.composer.validation.minimumOptions":
    "Enter at least {count} options.",
  "waves.poll.composer.validation.optionLength":
    "Options can be up to {max} characters.",
  "waves.poll.composer.validation.uniqueOptions":
    "Poll options must be unique.",
  "waves.poll.composer.validation.futureClosingTime":
    "Choose a future closing time.",
  "common.close": "Close",
  "waves.create.dialog.subwaveOfTitle": 'Create subwave of "{parentWaveName}"',
  "waves.create.overview.subwaveName": "Subwave Name",
  "waves.create.overview.subwavePicture": "Subwave Profile Picture",
  "waves.create.overview.subwaveType": "Subwave Type",
  "waves.create.overview.type": "Wave Type",
  "waves.create.overview.subwaveTypeRequired":
    "Please choose a subwave type to continue.",
  "waves.create.overview.typeRequired":
    "Please choose a wave type to continue.",
  "waves.create.outcomes.showOutcomes": "Show outcomes menu section",
  "waves.create.outcomes.showOutcomesDescription":
    "Shows the Outcomes tab and reward details on leaderboard and winner cards. Rewards still apply when hidden.",
  "waves.create.rules.title": "Guidelines",
  "waves.create.rules.guidelinesFieldLabel": "Chat guidelines",
  "waves.create.rules.guidelinesDescription":
    "These guidelines will be shown to user when they send their first chat message",
  "waves.create.rules.guidelinesPlaceholder": "Add chat guidelines...",
  "waves.create.rules.acceptanceTitle": "Rules that require acceptance",
  "waves.create.rules.acceptanceDescription":
    "Participants must accept these rules and sign with their wallet before submitting.",
  "waves.create.rules.acceptancePlaceholder":
    "Enter rules participants must accept before submitting...",
  "waves.create.rules.acceptanceHelper":
    "Leave empty if no rules require signing.",
  "waves.create.rules.acceptanceCharacterCount": "Characters: {count}",
  "waves.create.review.title": "Overview",
  "waves.create.review.description":
    "Review your wave before creating it. Use Previous or the completed steps to make changes.",
  "waves.create.review.submit": "Confirm and create",
  "waves.create.review.uploadsPending": "Wait for image uploads to finish.",
  "waves.create.review.setup": "Setup",
  "waves.create.review.name": "Name",
  "waves.create.review.parent": "Parent wave",
  "waves.create.review.picture": "Wave profile picture",
  "waves.create.review.manual": "Manual",
  "waves.create.review.outcomeType": "Outcome type",
  "waves.create.review.reward": "Reward",
  "waves.create.review.category": "Category",
  "waves.create.review.total": "Total",
  "waves.create.review.winner": "Winner {position}",
  "waves.create.review.perApprovedDrop": "Per approved drop",
  "waves.create.review.outcome": "Outcome {number}",
  "waves.create.dialog.subwaveTitle": "Create subwave",
  "waves.create.dialog.waveTitle": "Create Wave",
  "waves.create.dialog.discardTitle": "Discard your changes?",
  "waves.create.dialog.discardMessage":
    "Unsaved changes will be lost. Existing saved drafts will remain.",
  "waves.create.dialog.discardConfirm": "Discard changes",
  "waves.create.dialog.keepEditing": "Keep editing",
  "waves.create.actions.cancel": "Cancel",
  "waves.create.actions.backToCriteria": "Back to criteria",
  "waves.create.actions.complete": "Complete",
  "waves.create.actions.next": "Next",
  "waves.create.actions.previous": "Previous",
  "waves.create.actions.save": "Save",
  "waves.create.advanced.title": "Advanced settings",
  "waves.create.advanced.customized": "Customised",
  "waves.create.advanced.needsAttention": "Needs attention",
  "waves.create.advanced.errorSummary":
    "Review the highlighted settings before continuing.",
  "waves.create.overview.title": "Create Wave",
  "waves.create.overview.picture": "Wave profile picture",
  "waves.create.overview.advancedTitle": "Appearance and labels",
  "waves.create.overview.displaySettings": "Display settings",
  "waves.create.groups.title": "Access",
  "waves.create.groups.description":
    "Choose who can access, participate in, and manage this wave.",
  "waves.create.groups.viewGroupName": "Who can access this wave",
  "waves.create.groups.accessHelper":
    "By default, everyone with access can participate. Only you can administer the wave.",
  "waves.create.groups.customizePermissions": "Customise other permissions",
  "waves.create.groups.adminGroupName": "Admins",
  "waves.create.groups.currentGroup": "Before editing",
  "waves.create.groups.currentGroupWithName": "Current group: {name}",
  "waves.create.groups.dialog.addTitle": "Add group",
  "waves.create.groups.dialog.changeTitle": "Change group",
  "waves.create.groups.dialog.addDescription":
    "Create a new group or choose an existing group.",
  "waves.create.groups.dialog.changeDescription":
    "Create a new group or choose a different existing group.",
  "waves.create.groups.identities": "Identities",
  "waves.create.groups.hideCriteriaAndMembers": "Hide criteria and members",
  "waves.create.groups.hideCriteriaAndMembersTooltip":
    "The criteria and member list are visible to members of this group, but hidden from everyone else.",
  "waves.create.groups.hideCriteriaAndMembersInfoLabel":
    "About criteria and member visibility",
  "waves.create.groups.editAccess.title": "Edit {groupLabel} access",
  "waves.create.groups.editAccess.triggerLabel": "Edit {groupLabel} access",
  "waves.create.groups.editAccess.chatLabel": "Chat",
  "waves.create.groups.editAccess.description":
    "The current criteria are prefilled. Saving creates a new group and changes only {groupLabel} access.",
  "waves.create.groups.editAccess.validationDescription":
    "Everyone with chat or admin access must also be able to view the wave.",
  "waves.create.groups.editAccess.loading": "Loading current criteria…",
  "waves.create.groups.editAccess.loadErrorTitle":
    "Couldn't load the current criteria.",
  "waves.create.groups.editAccess.loadErrorDescription":
    "Nothing has been changed. Try loading the group again.",
  "waves.create.groups.editAccess.retry": "Try again",
  "waves.create.groups.editAccess.makePublic": "Make wave public",
  "waves.create.groups.editAccess.makePublicDescription":
    "Remove the Visibility restriction so everyone can access this wave.",
  "waves.create.groups.editAccess.useVisibility": "Use visibility criteria",
  "waves.create.groups.editAccess.useVisibilityDescription":
    "Set {groupLabel} access to the same criteria as Visibility.",
  "waves.create.groups.editAccess.useVisibilityPublicDescription":
    "Visibility is public. Set {groupLabel} access to public too.",
  "waves.create.groups.editAccess.makePublicConfirmTitle": "Make wave public?",
  "waves.create.groups.editAccess.makePublicConfirmMessage":
    "Everyone will be able to find and view this wave. Only Visibility access will change.",
  "waves.create.groups.editAccess.useVisibilityConfirmTitle":
    "Use visibility criteria?",
  "waves.create.groups.editAccess.useVisibilityConfirmMessage":
    "{groupLabel} access will use the same group as Visibility. Only this access setting will change.",
  "waves.create.groups.editAccess.useVisibilityPublicConfirmMessage":
    "Visibility is public, so {groupLabel} access will become public too. Only this access setting will change.",
  "waves.create.groups.editAccess.confirmMakePublic": "Make public",
  "waves.create.groups.editAccess.confirmUseVisibility":
    "Use visibility criteria",
  "waves.create.groups.actions.editCriteria": "Edit criteria",
  "waves.create.groups.actions.edit": "Edit",
  "waves.create.groups.actions.matchWaveAccess": "Match wave access",
  "waves.create.groups.draft.saveChanges": "Save changes",
  "waves.create.groups.draft.afterEditing": "After editing",
  "waves.create.groups.rules.configured": "Configured",
  "waves.create.groups.inlineIdentities.modeLabel": "Identity treatment",
  "waves.create.groups.inlineIdentities.included.label": "Included",
  "waves.create.groups.inlineIdentities.included.searchLabel":
    "Find an identity to include",
  "waves.create.groups.inlineIdentities.included.searchPlaceholder":
    "Search identities to include...",
  "waves.create.groups.inlineIdentities.included.emptyHelper":
    "No identities are explicitly included.",
  "waves.create.groups.inlineIdentities.excluded.label": "Excluded",
  "waves.create.groups.inlineIdentities.excluded.searchLabel":
    "Find an identity to exclude",
  "waves.create.groups.inlineIdentities.excluded.searchPlaceholder":
    "Search identities to exclude...",
  "waves.create.groups.inlineIdentities.excluded.emptyHelper":
    "No identities are explicitly excluded.",
  "waves.create.groups.inlineIdentities.includeMe": "Include me",
  "waves.create.groups.inlineIdentities.sources.emma.title": "EMMA",
  "waves.create.groups.inlineIdentities.sources.emma.description":
    "Add every wallet from one of your EMMA allowlists.",
  "waves.create.groups.inlineIdentities.sources.emma.searchLabel":
    "Search allowlists",
  "waves.create.groups.inlineIdentities.sources.emma.searchLoading":
    "Loading allowlists...",
  "waves.create.groups.inlineIdentities.sources.emma.searchEmpty":
    "No allowlists found",
  "waves.create.groups.inlineIdentities.sources.emma.empty":
    "No allowlist added.",
  "waves.create.groups.inlineIdentities.sources.emma.loading":
    "Adding allowlist identities...",
  "waves.create.groups.inlineIdentities.sources.emma.load": "Load allowlist",
  "waves.create.groups.inlineIdentities.sources.emma.error":
    "Couldn't load this allowlist. Try again.",
  "waves.create.groups.inlineIdentities.sources.emma.authenticationRequired":
    "Connect your wallet to load this allowlist.",
  "waves.create.groups.inlineIdentities.sources.emma.remove":
    "Remove EMMA allowlist",
  "waves.create.groups.inlineIdentities.sources.csv.title": "CSV file",
  "waves.create.groups.inlineIdentities.sources.csv.description":
    "Import Ethereum wallets from a CSV file.",
  "waves.create.groups.inlineIdentities.sources.csv.dropLabel":
    "Drop a CSV file here, or choose a file",
  "waves.create.groups.inlineIdentities.sources.csv.includeInputLabel":
    "Choose a CSV file of identities to include",
  "waves.create.groups.inlineIdentities.sources.csv.excludeInputLabel":
    "Choose a CSV file of identities to exclude",
  "waves.create.groups.inlineIdentities.sources.csv.invalidFile":
    "Choose a CSV file.",
  "waves.create.groups.inlineIdentities.sources.csv.readError":
    "Couldn't read this file. Try another CSV file.",
  "waves.create.groups.inlineIdentities.sources.csv.noWallets":
    "No valid Ethereum wallet addresses were found.",
  "waves.create.groups.inlineIdentities.sources.csv.empty":
    "No CSV file added.",
  "waves.create.groups.inlineIdentities.sources.csv.remove": "Remove CSV file",
  "waves.create.groups.inlineIdentities.sources.count.one":
    "{count} identity added",
  "waves.create.groups.inlineIdentities.sources.count.other":
    "{count} identities added",
  "waves.create.groups.inlineIdentities.sources.total.included.one":
    "{count} unique identity included",
  "waves.create.groups.inlineIdentities.sources.total.included.other":
    "{count} unique identities included",
  "waves.create.groups.inlineIdentities.sources.total.excluded.one":
    "{count} unique identity excluded",
  "waves.create.groups.inlineIdentities.sources.total.excluded.other":
    "{count} unique identities excluded",
  "waves.create.groups.inlineIdentities.sources.includeLimit":
    "A group can include at most {limit} identities.",
  "waves.create.groups.inlineIdentities.sources.excludeLimit":
    "A group can exclude at most {limit} identities.",
  "waves.create.groups.inlineIdentities.sources.retry": "Try again",
  "waves.create.groups.members.currentCount.one": "{count} user",
  "waves.create.groups.members.currentCount.other": "{count} users",
  "waves.create.groups.members.countLoading": "Checking current audience…",
  "waves.create.groups.members.countUnavailable":
    "Current audience unavailable",
  "waves.create.groups.members.view": "View members",
  "waves.create.groups.members.previewDraft": "Preview matches",
  "waves.create.groups.members.dynamicDescription":
    "This is a live preview based on current profile, reputation, and ownership data. Membership can change over time.",
  "waves.create.groups.members.criteriaSummary": "Why these identities qualify",
  "waves.create.groups.members.criteriaUnavailable":
    "Group criteria aren't available, but you can still inspect the current members below.",
  "waves.create.groups.members.searchLabel": "Find an identity",
  "waves.create.groups.members.searchPlaceholder": "Search by handle or wallet",
  "waves.create.groups.members.clearSearch": "Clear identity search",
  "waves.create.groups.members.loadingStatus": "Loading current members",
  "waves.create.groups.members.empty":
    "No identities currently match this group.",
  "waves.create.groups.members.searchEmpty": "No matching identities found.",
  "waves.create.groups.members.errorTitle": "Couldn't load current members.",
  "waves.create.groups.members.errorDescription":
    "Check your connection and try again.",
  "waves.create.groups.members.retry": "Try again",
  "waves.create.groups.members.listLabel": "Current group members",
  "waves.create.groups.members.openProfile":
    "Open {identity}'s profile in a new tab",
  "waves.create.groups.members.criteria.metric.tdh": "TDH",
  "waves.create.groups.members.criteria.metric.xtdh": "xTDH",
  "waves.create.groups.members.criteria.metric.tdhAndXtdh": "TDH + xTDH",
  "waves.create.groups.members.criteria.metric.rep": "REP",
  "waves.create.groups.members.criteria.metric.nic": "NIC",
  "waves.create.groups.members.criteria.metric.level": "Level",
  "waves.create.groups.members.criteria.range.atMost": "{metric} at most {max}",
  "waves.create.groups.members.criteria.range.atLeast":
    "{metric} at least {min}",
  "waves.create.groups.members.criteria.range.between":
    "{metric} between {min} and {max}",
  "waves.create.groups.members.criteria.identityRange.atMost":
    "{metric} {direction} {identity} at most {max}",
  "waves.create.groups.members.criteria.identityRange.atLeast":
    "{metric} {direction} {identity} at least {min}",
  "waves.create.groups.members.criteria.identityRange.between":
    "{metric} {direction} {identity} between {min} and {max}",
  "waves.create.groups.members.criteria.identity":
    "{metric} {direction} {identity}",
  "waves.create.groups.members.criteria.categoryRange.atMost":
    "{metric} in {category} at most {max}",
  "waves.create.groups.members.criteria.categoryRange.atLeast":
    "{metric} in {category} at least {min}",
  "waves.create.groups.members.criteria.categoryRange.between":
    "{metric} in {category} between {min} and {max}",
  "waves.create.groups.members.criteria.category": "{metric} in {category}",
  "waves.create.groups.members.criteria.categoryIdentityRange.atMost":
    "{metric} in {category} {direction} {identity} at most {max}",
  "waves.create.groups.members.criteria.categoryIdentityRange.atLeast":
    "{metric} in {category} {direction} {identity} at least {min}",
  "waves.create.groups.members.criteria.categoryIdentityRange.between":
    "{metric} in {category} {direction} {identity} between {min} and {max}",
  "waves.create.groups.members.criteria.categoryIdentity":
    "{metric} in {category} {direction} {identity}",
  "waves.create.groups.members.criteria.from": "from",
  "waves.create.groups.members.criteria.to": "to",
  "waves.create.groups.members.criteria.included.one":
    "{count} explicitly included user",
  "waves.create.groups.members.criteria.included.other":
    "{count} explicitly included users",
  "waves.create.groups.members.criteria.excluded.one":
    "{count} explicitly excluded user",
  "waves.create.groups.members.criteria.excluded.other":
    "{count} explicitly excluded users",
  "waves.create.groups.members.criteria.grant": "xTDH grant {grantId}",
  "waves.create.groups.members.criteria.grant.collection":
    "xTDH grant for {collectionName}",
  "waves.create.groups.members.criteria.grant.selected": "Selected xTDH grant",
  "waves.create.groups.xtdhGrant.change": "Change grant",
  "waves.create.groups.xtdhGrant.cancelChange": "Cancel change",
  "waves.create.groups.xtdhGrant.remove": "Remove grant",
  "waves.create.groups.validation.checking": "Checking group access…",
  "waves.create.groups.validation.unavailableTitle":
    "Couldn't verify group access.",
  "waves.create.groups.validation.unavailable":
    "Group access could not be verified. Try again before continuing.",
  "waves.create.groups.validation.outsideView":
    'The "{groupName}" group includes people who are not in "{viewGroupName}".',
  "waves.create.groups.validation.invalidTitle":
    "Some access groups need attention.",
  "waves.create.groups.validation.invalidDescription":
    "Every Drop, Vote, Chat, and Admins group member must also belong to the Visibility group.",
  "waves.create.dates.title": "Schedule",
  "waves.create.dates.description":
    "Review when this wave opens, voting begins, and winners are announced.",
  "waves.create.dates.approve.noEndSummary": "Starts {start}. No end date.",
  "waves.create.dates.approve.endSummary": "Starts {start}. Ends {end}.",
  "waves.create.dates.approve.endInfoLabel": "About wave end",
  "waves.create.dates.approve.advancedSummary": "Wave end",
  "waves.create.dates.rank.ongoingSummary":
    "Submissions start {submission}. Voting starts {voting}. Ranking stays open.",
  "waves.create.dates.rank.scheduledSummary":
    "Submissions start {submission}. Voting starts {voting}. First winners: {announcement}.",
  "waves.create.dates.rank.advancedSummary": "Winner schedule",
  "waves.create.drops.requirementsTitle": "Submission requirements",
  "waves.create.rules.advancedSummary": "Wave guidelines and acceptance",
  "waves.create.rules.chatAdvancedSummary": "Wave guidelines",
  "waves.create.rules.guidelinesSettingsLabel": "Guidelines",
  "waves.create.rules.guidelinesSettingsEditLabel": "Edit guidelines",
  "waves.create.rules.guidelinesSettingsAdded": "Added",
  "waves.create.rules.guidelinesSettingsNone": "None",
  "waves.create.rules.guidelinesAuthError":
    "Couldn't authenticate. Reconnect your wallet and try again.",
  "waves.create.rules.guidelinesSaveError":
    "Couldn't save these guidelines. Please try again.",
  "waves.create.rules.guidelinesSaveErrorTitle":
    "Couldn't save these guidelines.",
  "waves.create.rules.guidelinesSaveErrorDescription": "Please try again.",
  "waves.create.voting.rankAdvancedSummary": "Vote limits and behaviour",
  "waves.create.voting.approveAdvancedSummary":
    "Vote limits, behaviour, and timing",
  "waves.create.outcomes.rankAdvancedSummary": "Outcome visibility",
  "waves.create.outcomes.approveAdvancedSummary": "Winner limits",
  "waves.create.drops.maxSimultaneousSubmissions.label":
    "Max simultaneous submissions",
  "waves.create.drops.maxSimultaneousSubmissions.description":
    "Maximum number of simultaneous submissions per participant. Optional. Unlimited if left blank.",
  "waves.proposalCard.contextLabel": "Proposal",
  "waves.proposalCard.summaryLabel": "Summary",
  "waves.proposalCard.showDetails": "Show details ({count})",
  "waves.proposalCard.hideDetails": "Hide details",
  "waves.proposalCard.readFull": "Read full",
  "waves.proposalCard.readFullNamed": "Read full: {title}",
  "waves.proposalCard.untitledProposal": "Untitled proposal",
  "waves.proposalCard.previewAlt": "Media preview for {title}",
  "waves.proposalCard.part.one": "{count} part",
  "waves.proposalCard.part.other": "{count} parts",
  "waves.proposalCard.media.one": "{count} media item",
  "waves.proposalCard.media.other": "{count} media items",
  "waves.proposalCard.attachment.one": "{count} attachment",
  "waves.proposalCard.attachment.other": "{count} attachments",
  "waves.proposalCard.appearanceLabel": "Proposal card appearance",
  "waves.proposalCard.mode.standard.label": "Full proposal",
  "waves.proposalCard.mode.standard.description":
    "Show original content directly in the feed.",
  "waves.proposalCard.mode.custom.label": "Summary card",
  "waves.proposalCard.mode.custom.description":
    "Show a title, shortened text, and an optional image.",
  "waves.proposalCard.excerptLabel": "Text preview limit",
  "waves.proposalCard.excerptInputAriaLabel":
    "Maximum proposal preview characters",
  "waves.proposalCard.characters": "characters",
  "waves.proposalCard.excerptRangeError":
    "Enter a whole number from {min} to {max}.",
  "waves.proposalCard.mediaLabel": "Image on summary card",
  "waves.proposalCard.settings.editLabel": "Edit proposal card settings",
  "waves.proposalCard.settings.layoutLabel": "Proposal layout",
  "waves.proposalCard.settings.rowLabel": "Proposal cards",
  "waves.proposalCard.settings.toastAuthFailed":
    "Couldn't authenticate. Reconnect your wallet and try again.",
  "waves.proposalCard.settings.toastSaveFailedTitle":
    "Couldn't save these proposal card settings.",
  "waves.proposalCard.settings.toastRetry": "Please try again.",
  "waves.proposalCard.tabLabelsLabel": "Tab labels",
  "waves.proposalCard.tabLabelsDescription": "Names shown on this wave's tabs.",
  "waves.proposalCard.approvalsTabLabel": "Approvals tab label",
  "waves.proposalCard.approvedTabLabel": "Approved tab label",
  "waves.proposalCard.tabLabels.errorTooLong":
    "Labels must be {max} characters or fewer.",
  "waves.proposalCard.tabLabels.errorDuplicate":
    "Use two different tab labels.",
  "waves.proposalCard.tabLabels.errorReserved":
    "Labels cannot match existing tabs.",
  ...EN_GB_PAGINATION_MESSAGES,
  ...EN_GB_DATE_COUNTDOWN_MESSAGES,
  "memes.quickVote.leftThisRound": "{count} left this round",
  "memes.quickVote.unrated": "{count} unrated",
  "memes.quickVote.summary": "{leftThisRound}, {unrated}",
  "memes.quickVote.inMemesWave": "{leftThisRound}, {unrated} in the memes wave",
  "memes.waveFooter.quickVote.label": "Quick vote",
  "memes.waveFooter.quickVote.open": "Open quick vote",
  "memes.waveFooter.uncastPower.ariaLabel":
    "Uncast Power, {power} {votingLabel} left, {leftThisRound}, {unrated}",
  "memes.waveFooter.uncastPower.compactLeft": "{count} left",
  "memes.waveFooter.uncastPower.title": "Uncast Power",
  "memes.waveFooter.uncastPower.visibleValue": "{power} {votingLabel}",
  "memes.waveFooter.uncastPower.votes": "Votes",
  "memes.waveFooter.uncastPower.votesVisible": "votes",
  "waves.mobile.profileFeed.title": "Profile Waves Feed",
  "waves.mobile.profileFeed.subtitle": "Featured drops from profile waves",
  "waves.header.postLabel.inProgress": "Posting",
  "waves.profileFeed.title": "Latest From Profile Waves",
  "waves.profileFeed.description":
    "See what the community is sharing in Profile Waves.",
  "waves.profileFeed.errorTitle": "Couldn’t load profile posts",
  "waves.profileFeed.errorDescription": "Refresh this view to try again.",
  "waves.profileFeed.emptyTitle": "No profile posts yet",
  "waves.profileFeed.emptyDescription":
    "New posts from members’ Profile Waves will appear here.",
  "waves.leaderboard.podium.place.first": "1st",
  "waves.leaderboard.podium.place.second": "2nd",
  "waves.leaderboard.podium.place.third": "3rd",
  "waves.leaderboard.podium.open.first": "Open 1st {name}",
  "waves.leaderboard.podium.open.second": "Open 2nd {name}",
  "waves.leaderboard.podium.open.third": "Open 3rd {name}",
  "waves.leaderboard.podium.avatar": "{name} avatar",
  "waves.leaderboard.podium.selfNominated": "self-nominated",
  "waves.leaderboard.podium.nominatedBy": "nominated by {nominator}",
  "waves.leaderboard.podium.outcome": "Outcome",
  "waves.leaderboard.podium.empty.title": "No Winners to Display",
  "waves.leaderboard.podium.empty.description":
    "This wave ended without any submissions",
  "waves.voteDetails.title": "Votes",
  "waves.voteDetails.trigger.one": "View voters and vote log for {count} voter",
  "waves.voteDetails.trigger.other":
    "View voters and vote log for {count} voters",
  "waves.leaderboard.timeline.toggle": "Toggle results timeline",
  "waves.leaderboard.timeline.decisionTimeline": "Results timeline",
  "waves.leaderboard.timeline.announcementHistory": "Announcement history",
  "waves.leaderboard.timeline.paused": "Paused",
  "waves.leaderboard.timeline.nextDecisionAfter": "Next result after {date}",
  "waves.leaderboard.timeline.noDecisionScheduled": "No result scheduled",
  "waves.leaderboard.timeline.noUpcomingEvents": "No upcoming events",
  "waves.leaderboard.phase.nextWinnersIn": "Next winners announced in",
  "waves.leaderboard.phase.countdown": "{hours}h {minutes}m",
  "waves.leaderboard.phase.countdownWithDays": "{days}d {hours}h {minutes}m",
  "waves.leaderboard.timeline.nextWinner": "Next winner",
  "waves.leaderboard.timeline.nextWinnerIn": "Next winner in {countdown}",
  "waves.leaderboard.timeline.unit.day.one": "{count} day",
  "waves.leaderboard.timeline.unit.day.other": "{count} days",
  "waves.leaderboard.timeline.unit.hour.one": "{count} hour",
  "waves.leaderboard.timeline.unit.hour.other": "{count} hours",
  "waves.leaderboard.timeline.unit.minute.one": "{count} minute",
  "waves.leaderboard.timeline.unit.minute.other": "{count} minutes",
  "waves.leaderboard.timeline.unit.second.one": "{count} second",
  "waves.leaderboard.timeline.unit.second.other": "{count} seconds",
  "waves.leaderboard.timeline.status.next": "Next",
  "waves.leaderboard.timeline.status.done": "Done",
  "waves.leaderboard.timeline.status.completed": "Completed",
  "theMemes.documentTitle": "The Memes | Collections",
  "theMemes.description.collections": "Collections",
  "theMemes.detail.live.artwork.mintDateLabel": "Mint date:",
  "theMemes.mint.openWebMint": "Mint on 6529.io",
  "theMemes.mint.connect.connectedProfile": "Connected Profile",
  "theMemes.mint.connect.profileStats": "TDH: {tdh} - Level: {level}",
  "theMemes.mint.connect.mintForMe": "Mint for me",
  "theMemes.mint.connect.mintForFren": "Mint for fren",
  ...EN_GB_THE_MEMES_COLLECTORS_MESSAGES,
  "theMemes.filters.triggerAriaLabel": "{filter}: {value}",
  "theMemes.filters.year.label": "Year",
  "theMemes.filters.year.all": "All Years",
  "theMemes.filters.year.option": "Year {year}",
  "theMemes.filters.season.label": "Season",
  "theMemes.filters.season.all": "All Seasons",
  "theMemes.filters.season.allForYear": "All Year {year}",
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
  "profilePreferences.notifications.heading": "Notifications",
  "profilePreferences.notifications.ALL.label": "All",
  "notifications.filter.ariaLabel": "Filter notifications: {selection}",
  "notifications.filter.selected": "{count} selected",
  "notifications.filter.sheetTitle": "Filter notifications",
  "notifications.status.unread": "Unread",
  "notifications.preview.expand": "Show full drop",
  "notifications.filter.option.mentions": "Mentions",
  "notifications.filter.option.replies": "Replies",
  "notifications.filter.option.identity": "Identity",
  "notifications.filter.option.reactions": "Reactions",
  "notifications.filter.option.invites": "Invites",
  "notifications.filter.option.subscriptions": "Subscriptions",
  ...TRANSFER_MESSAGES,
  ...THE_MEMES_MINT_SUCCESS_MESSAGES,
  ...THE_MEMES_MINT_PROGRESS_MESSAGES,
  "e2ee.message.taskChecked": "Checked task",
  "e2ee.message.taskUnchecked": "Unchecked task",
  "e2ee.message.imageLink": "Image link",
  "e2ee.message.imageLinkFrom": "Image from {host}",
  "e2ee.message.markdownTable": "Message table",
} satisfies Partial<Record<MessageKey, string>>;
