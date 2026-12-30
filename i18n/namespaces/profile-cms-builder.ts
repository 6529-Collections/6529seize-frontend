import profileCmsIssues from "@/i18n/messages/profileCmsIssues.en-US.json";
import { registerSourceMessages } from "@/i18n/messageRegistry";
import profileCmsAgentMessages from "@/i18n/messages/profileCmsAgent.en-US.json";
import studioTemplateDescriptions from "@/i18n/messages/studioTemplateDescriptions.en-US.json";
import profileCmsStudioUploadMessages from "@/i18n/messages/profileCmsStudioUpload.en-US.json";
import studioWalletImportMessages from "@/i18n/messages/studioWalletImport.en-US.json";

export const PROFILE_CMS_BUILDER_MESSAGES = registerSourceMessages({
  ...profileCmsIssues,
  ...profileCmsAgentMessages,
  ...studioTemplateDescriptions,
  ...profileCmsStudioUploadMessages,
  ...studioWalletImportMessages,
  "profileCms.builder.pageTitle": "Profile CMS builder",
  "profileCms.builder.pageDescription":
    "Build and preview a profile-native CMS site package.",
  "profileCms.builder.workspaceLabel": "CMS builder workspace",
  "profileCms.builder.tab.editor": "Editor",
  "profileCms.builder.tab.preview": "Preview",
  "profileCms.builder.tab.json": "JSON",
  "profileCms.builder.tab.agent": "Agent",
  "profileCms.builder.cta.saveDraft": "Save draft",
  "profileCms.builder.cta.serverValidate": "Server validate",
  "profileCms.builder.cta.publish": "Publish",
  "profileCms.builder.templates.title": "Site template",
  "profileCms.builder.templates.homepage": "Basic homepage",
  "profileCms.builder.templates.walletGallery": "Wallet gallery",
  "profileCms.builder.templates.gallery": "Gallery",
  "profileCms.builder.templates.room": "3D room",
  "profileCms.builder.templates.status.comingSoon": "Coming soon",
  "profileCms.builder.gallery.settings": "Gallery settings",
  "profileCms.builder.gallery.wallets.title": "Wallet sources",
  "profileCms.builder.gallery.wallets.label": "Wallets or ENS names",
  "profileCms.builder.gallery.wallets.help":
    "Paste one or more ETH addresses or ENS names, separated by commas, spaces, or new lines.",
  "profileCms.builder.gallery.wallets.emptyError":
    "Enter at least one ETH address or ENS name.",
  "profileCms.builder.gallery.wallets.invalidError":
    "These wallet entries need attention: {entries}",
  "profileCms.builder.gallery.snapshot.request": "Request snapshot",
  "profileCms.builder.gallery.snapshot.loading": "Requesting...",
  "profileCms.builder.gallery.snapshot.loadingDetail":
    "Collecting holdings and media candidates for review.",
  "profileCms.builder.gallery.snapshot.signInRequired":
    "Sign in to request a wallet snapshot.",
  "profileCms.builder.gallery.snapshot.sessionExpired":
    "Your session could not be verified. Sign in again to request a wallet snapshot.",
  "profileCms.builder.gallery.snapshot.failed":
    "Gallery snapshot could not be created.",
  "profileCms.builder.gallery.snapshot.fixture": "Fixture snapshot",
  "profileCms.builder.gallery.snapshot.api": "Backend snapshot",
  "profileCms.builder.gallery.snapshot.warning.fixtureBackendDisabled":
    "Fixture snapshot used until the gallery backend snapshot endpoint is enabled.",
  "profileCms.builder.gallery.snapshot.warning.partialMedia":
    "Some media may be pending or unavailable in the reviewed snapshot.",
  "profileCms.builder.gallery.review.title": "Snapshot review",
  "profileCms.builder.gallery.review.description":
    "Review the frozen wallet snapshot before saving the generated gallery package.",
  "profileCms.builder.gallery.review.empty":
    "Request a wallet snapshot to review assets, collections, media status, and generated preview.",
  "profileCms.builder.gallery.summary.wallets": "Wallets",
  "profileCms.builder.gallery.summary.visible": "Visible works",
  "profileCms.builder.gallery.summary.hidden": "Hidden works",
  "profileCms.builder.gallery.summary.partial": "Partial media",
  "profileCms.builder.gallery.collections.title": "Featured collections",
  "profileCms.builder.gallery.collections.count": "{count} visible works",
  "profileCms.builder.gallery.collections.feature": "Feature collection",
  "profileCms.builder.gallery.collections.unfeature": "Unfeature collection",
  "profileCms.builder.gallery.assets.title": "Works",
  "profileCms.builder.gallery.assets.empty": "No works were found.",
  "profileCms.builder.gallery.assets.mediaReady": "Media ready",
  "profileCms.builder.gallery.assets.mediaPartial": "Media pending",
  "profileCms.builder.gallery.assets.owner": "Owner: {owner}",
  "profileCms.builder.gallery.assets.hide": "Hide",
  "profileCms.builder.gallery.assets.unhide": "Unhide",
  "profileCms.builder.gallery.assets.feature": "Feature work",
  "profileCms.builder.gallery.assets.unfeature": "Unfeature work",
  "profileCms.builder.gallery.assets.moveUp": "Move up",
  "profileCms.builder.gallery.assets.moveDown": "Move down",
  "profileCms.builder.siteSettings": "Site settings",
  "profileCms.builder.pageSettings": "Homepage settings",
  "profileCms.builder.field.siteTitle": "Site title",
  "profileCms.builder.field.siteDescription": "Site description",
  "profileCms.builder.field.themeAccent": "Theme accent",
  "profileCms.builder.field.pageTitle": "Page title",
  "profileCms.builder.field.pageDescription": "Page description",
  "profileCms.builder.field.socialImageAsset": "Social image asset id",
  "profileCms.builder.field.navigationLabel": "Primary nav label",
  "profileCms.builder.blocks.title": "Blocks",
  "profileCms.builder.block.heading": "Heading",
  "profileCms.builder.block.richText": "Rich text",
  "profileCms.builder.block.buttonLink": "Button link",
  "profileCms.builder.block.image": "Image",
  "profileCms.builder.block.callout": "Callout",
  "profileCms.builder.block.quote": "Quote",
  "profileCms.builder.block.roomViewer": "3D room",
  "profileCms.builder.block.remove": "Remove",
  "profileCms.builder.block.headingText": "Heading text",
  "profileCms.builder.block.body": "Body",
  "profileCms.builder.block.buttonLabel": "Button label",
  "profileCms.builder.block.buttonUrl": "Button URL",
  "profileCms.builder.block.imageUri": "Image URI",
  "profileCms.builder.block.imageAlt": "Image alt text",
  "profileCms.builder.block.caption": "Caption",
  "profileCms.builder.block.tone": "Tone",
  "profileCms.builder.block.calloutTitle": "Callout title",
  "profileCms.builder.block.quoteText": "Quote text",
  "profileCms.builder.block.citation": "Citation",
  "profileCms.builder.block.roomStyle": "Room style",
  "profileCms.builder.block.roomStyle.wall": "Simple wall",
  "profileCms.builder.block.roomStyle.salon": "Salon",
  "profileCms.builder.block.roomStyle.whiteCube": "White cube",
  "profileCms.builder.block.roomStyle.darkRoom": "Dark room",
  "profileCms.builder.block.roomTitle": "Room work title",
  "profileCms.builder.block.roomImageUri": "Room artwork URI",
  "profileCms.builder.json.title": "Package JSON",
  "profileCms.builder.json.label": "Package candidate",
  "profileCms.builder.json.import": "Import JSON",
  "profileCms.builder.json.importFailed": "Package JSON could not be imported.",
  "profileCms.builder.json.downloadPackage": "Download package JSON",
  "profileCms.builder.json.downloadSourcePacket": "Download source packet",
  "profileCms.builder.json.downloadSchemaBundle": "Download schemas",
  "profileCms.builder.agent.source.title": "Source packet",
  "profileCms.builder.agent.source.description":
    "Export draft context for local tools and review the packet boundaries.",
  "profileCms.builder.agent.packet.facts": "Facts",
  "profileCms.builder.agent.packet.authorCopy": "Author copy",
  "profileCms.builder.agent.packet.derivedMetadata": "Derived metadata",
  "profileCms.builder.agent.packet.validation": "Validation diagnostics",
  "profileCms.builder.agent.packet.safety": "Source rules",
  "profileCms.builder.agent.packet.label.profile": "Profile",
  "profileCms.builder.agent.packet.label.package": "Package",
  "profileCms.builder.agent.packet.label.draft": "Draft",
  "profileCms.builder.agent.packet.label.route": "Route",
  "profileCms.builder.agent.packet.label.site": "Site",
  "profileCms.builder.agent.packet.label.page": "Page",
  "profileCms.builder.agent.packet.label.navigation": "Navigation",
  "profileCms.builder.agent.packet.label.blocks": "Blocks",
  "profileCms.builder.agent.packet.label.canonical": "Canonical",
  "profileCms.builder.agent.packet.label.packageHash": "Package hash",
  "profileCms.builder.agent.packet.label.payloadHash": "Payload hash",
  "profileCms.builder.agent.packet.label.assets": "Assets",
  "profileCms.builder.agent.packet.label.status": "Status",
  "profileCms.builder.agent.packet.label.issues": "Issues",
  "profileCms.builder.agent.packet.label.baseVersion": "Base version",
  "profileCms.builder.agent.packet.label.writable": "Writable",
  "profileCms.builder.agent.packet.value.yes": "Yes",
  "profileCms.builder.agent.packet.value.no": "No",
  "profileCms.builder.agent.patch.title": "Patch review",
  "profileCms.builder.agent.patch.description":
    "Paste or upload an agent patch, review the diff, then apply it to this draft.",
  "profileCms.builder.agent.patch.upload": "Upload patch",
  "profileCms.builder.agent.patch.fileTooLarge":
    "Patch file is too large. Paste a smaller JSON patch.",
  "profileCms.builder.agent.patch.review": "Review patch",
  "profileCms.builder.agent.patch.apply": "Apply to draft",
  "profileCms.builder.agent.patch.label": "Agent patch JSON",
  "profileCms.builder.agent.patch.accepted":
    "Patch validates against the current draft.",
  "profileCms.builder.agent.patch.rejected":
    "Patch was rejected before it could change the draft.",
  "profileCms.builder.agent.patch.applied": "Patch applied to this draft.",
  "profileCms.builder.agent.patch.diff": "Proposed diff",
  "profileCms.builder.agent.error.codeLabel": "Code: {code}",
  "profileCms.builder.agent.error.jsonInvalid":
    "Patch JSON could not be parsed.",
  "profileCms.builder.agent.error.schemaInvalid":
    "Patch JSON does not match the agent patch schema.",
  "profileCms.builder.agent.error.targetDraftMismatch":
    "Patch target draft id does not match the current draft.",
  "profileCms.builder.agent.error.baseVersionMismatch":
    "Patch target base version is stale for the current draft.",
  "profileCms.builder.agent.error.baseHashMissing":
    "Patch target package hash is required.",
  "profileCms.builder.agent.error.baseHashMismatch":
    "Patch target package hash does not match the current draft.",
  "profileCms.builder.agent.error.operationUnsupported":
    "Builder review does not support {op}.",
  "profileCms.builder.agent.error.pageMissing":
    "Builder draft does not contain an editable homepage.",
  "profileCms.builder.agent.error.valueInvalid":
    "Patch value is not valid for this operation.",
  "profileCms.builder.agent.error.pathUnsupported":
    "Builder review cannot apply path {path}.",
  "profileCms.builder.agent.error.metadataFieldUnsupported":
    "Metadata field {field} is not editable by agent patches.",
  "profileCms.builder.agent.error.blockFieldUnsupported":
    "Block field {field} is not editable by agent patches.",
  "profileCms.builder.agent.error.blockDuplicateId":
    "Block id {id} already exists in this draft.",
  "profileCms.builder.agent.error.blockStructuralMix":
    "Structural block operations cannot be combined with other block mutations in one patch.",
  "profileCms.builder.agent.error.navigationMissing":
    "Builder draft does not contain an editable navigation item.",
  "profileCms.builder.agent.error.validationRejected":
    "Local package validation rejected this change ({code}).",
  "profileCms.builder.validation.title": "Validation",
  "profileCms.builder.validation.valid": "Package candidate is valid.",
  "profileCms.builder.validation.invalid": "Package candidate needs changes.",
  "profileCms.builder.validation.noIssues": "No validation issues.",
  "profileCms.builder.validation.focusField": "Focus field",
  "profileCms.builder.validation.severity.error": "Error",
  "profileCms.builder.validation.severity.warning": "Warning",
  "profileCms.builder.validation.issueDetail":
    "Review this field before saving or publishing.",
  "profileCms.builder.publishState.title": "Draft and publish state",
  "profileCms.builder.publishState.draftId": "Draft id",
  "profileCms.builder.publishState.noDraft": "No saved draft",
  "profileCms.builder.publishState.packageHash": "Package hash",
  "profileCms.builder.publishState.payloadHash": "Payload hash",
  "profileCms.builder.publishState.pending":
    "Save a draft to keep an editable version. Publish when you are ready to make this website public.",
  "profileCms.builder.api.disabled":
    "Builder API writes are not enabled in this frontend environment.",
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
  "profileCms.builder.api.draftSaved": "Draft saved.",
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
  "profileCms.builder.publish.savedNotCurrent":
    "This signed publication is saved but is not the active website. Review version history before changing the website.",
  "profileCms.builder.gallery.snapshot.warning.unmeasuredImages":
    "Some image sizes could not be verified. Those works keep their NFT details without an image in the publication. Refresh the snapshot to try again.",
  "profileCms.builder.gallery.snapshot.required":
    "Request and review a wallet snapshot before saving or publishing this gallery.",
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
    "The signature request was canceled in your wallet.",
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
  "profileCms.builder.history.actionFailed":
    "The website could not be updated. Refresh version history and try again.",
  "profileCms.builder.json.pending":
    "Apply or discard your JSON changes before saving or publishing.",
  "profileCms.builder.json.reviewPending": "Review JSON changes",
  "profileCms.builder.json.discardPending": "Discard JSON changes",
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
  "profileCms.builder.templateName.personal": "Personal",
  "profileCms.builder.templateName.artist": "Artist",
  "profileCms.builder.templateName.collector": "Collector",
  "profileCms.builder.templateName.meme": "Meme",
  "profileCms.builder.templateName.organization": "Organization",
  "profileCms.builder.templateName.fund": "Fund / DAO",
  "profileCms.builder.issue.navigationTarget":
    "Navigation item '{value}' needs a page_id, url, or children.",
  "profileCms.builder.issue.fixtureSignature":
    "Fixture signatures are not valid for production publish.",
  "profileCms.builder.issue.fixtureStorage":
    "Fixture storage receipts are not valid for production publish.",
  "profileCms.builder.issue.canonicalStorage":
    "S3 may accelerate delivery, but it cannot be canonical storage.",
  "profileCms.builder.issue.decentralizedStorage":
    "Production publish requires IPFS or Arweave storage.",
  "profileCms.builder.issue.payloadHash":
    "Payload hash does not match the canonical payload.",
  "profileCms.builder.issue.packageHash":
    "Package hash does not match the canonical package hash input.",
  "profileCms.builder.issue.routeCount":
    "Build manifest route_count does not match the route manifest.",
  "profileCms.builder.issue.assetCount":
    "Build manifest asset_count does not match the asset manifest.",
  "profileCms.builder.issue.unknownUrlField":
    "URL-like block field '{value}' is not part of V1's safe URL contract.",
  "profileCms.builder.issue.mediaFallback":
    "Heavy media blocks need a poster_asset_id or fallback_asset_id.",
  "profileCms.builder.issue.reservedRoute":
    "Route root '/{value}' is reserved by the application.",
  "profileCms.builder.issue.requiredSignature":
    "At least one signature is required.",
  "profileCms.builder.issue.unknownBlock":
    "Unknown block type. V1 CMS packages fail closed.",
  "profileCms.builder.issue.invalidHash": "Invalid",
  "profileCms.builder.issue.itemsArray":
    "Artwork items and record rows must be arrays.",
  "profileCms.builder.issue.itemObject":
    "An artwork item or record row must be an object.",
  "profileCms.builder.issue.galleryPlacement":
    "Each artwork item needs its own placement in the gallery's asset_ids.",
  "profileCms.builder.issue.stringFields":
    "Artwork labels, record text and contact fields must be strings.",
  "profileCms.builder.issue.contactBoolean":
    "The contact form setting must be a boolean.",
  "profileCms.builder.issue.mockupStyle":
    "The project mockup style must be planner or catalogue.",
  "profileCms.builder.issue.sectionLink":
    "The section link must identify a block on its destination page.",
  "profileCms.builder.issue.duplicatePath":
    "Route path '{value}' appears more than once.",
  "profileCms.builder.issue.requiredPageId":
    "Page routes must include page_id.",
  "profileCms.builder.issue.missingRoutePage":
    "Route references missing page '{value}'.",
  "profileCms.builder.issue.unexpectedTarget":
    "Page routes cannot include target.",
  "profileCms.builder.issue.requiredTarget":
    "{value} routes must include target.",
  "profileCms.builder.issue.unexpectedPageId":
    "{value} routes cannot include page_id.",
  "profileCms.builder.issue.primaryRoute":
    "Profile CMS package must include '{value}'.",
  "profileCms.builder.issue.baseRoute":
    "Site base path '{value}' has no route.",
  "profileCms.builder.issue.searchAsset":
    "Search manifest asset '{value}' does not exist.",
  "profileCms.builder.issue.siteNavigation":
    "Site navigation '{value}' does not exist.",
  "profileCms.builder.issue.pageRoute": "Page path '{value}' has no route.",
  "profileCms.builder.issue.pageSource":
    "Page references missing source packet '{value}'.",
  "profileCms.builder.issue.pageReference":
    "The page reference must identify an existing page.",
  "profileCms.builder.issue.assetReference":
    "The asset reference must identify an existing asset.",
});
