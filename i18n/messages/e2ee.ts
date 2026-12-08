/**
 * End-to-end encrypted DMs and groups (D109). Source copy (en-US); other
 * locales fall back to these strings until translated. The engine returns
 * codes only; every user-visible string lives here.
 */
export const E2EE_MESSAGES = {
  "e2ee.message.taskChecked": "Checked task",
  "e2ee.message.taskUnchecked": "Unchecked task",
  "e2ee.message.imageLink": "Image link",
  "e2ee.message.imageLinkFrom": "Image from {host}",
  "e2ee.message.markdownTable": "Message table",
  "e2ee.dm.history.label": "Chat history",
  "e2ee.dm.history.hint":
    "Previous chats with this person stay here. Unread counts include all active histories. Messages and search belong to the selected history.",
  "e2ee.dm.history.current": "Current chat · {date} · {count} unread",
  "e2ee.dm.history.saved": "Saved chat {number} · {date} · {count} unread",
  "e2ee.dm.history.openCurrent": "Open current chat",
  "e2ee.dm.history.continue": "Continue encrypted chat",
  "e2ee.connectionSetup.title": "Set up device",
  "e2ee.connectionSetup.scan":
    "Scan this code with the QR scanner in the 6529 mobile app.",
  "e2ee.connectionSetup.openInstruction":
    "Open the setup link in 6529 Desktop.",
  "e2ee.connectionSetup.restore":
    "Restore an encrypted backup to read earlier chats on this device.",
  "e2ee.connectionSetup.action": "Set up signed posts and encrypted DMs",
  "e2ee.connectionSetup.description":
    "Approve with your wallet here, then open the link in the receiving app. It gets its own keys for signed posts and encrypted DMs.",
  "e2ee.connectionSetup.compatibility":
    "On iPhone, encrypted messages need iOS 16.4 or later; signed posts need iOS 17 or later.",
  "e2ee.connectionSetup.approve": "Approve receiving device (one signature)",
  "e2ee.connectionSetup.qr": "Private device setup QR code",
  "e2ee.connectionSetup.open": "Open in 6529 Desktop",
  "e2ee.connectionSetup.keepPrivate":
    "Use this only on a device you own. It signs you in and enables signed posts and encrypted DMs. It expires shortly and works once.",
  "e2ee.connectionSetup.back": "Back to connection sharing",
  "e2ee.connectionSetup.failed":
    "Signed in, but device setup could not finish. Open a new setup link to try again.",
  "e2ee.connectionSetup.pending":
    "Signed in. Encrypted DMs are still being set up on this device.",

  "e2ee.notification.newMessage": "New encrypted message",
  "e2ee.notification.open": "Open encrypted chat",
  "e2ee.notification.setup": "Set up Encrypted DMs",
  "e2ee.notification.senderAction": "sent you an encrypted message",
  "e2ee.badge.encrypted": "End-to-end encrypted",
  "e2ee.badge.encryptedShort": "Encrypted",
  "e2ee.title": "Encrypted messages",
  "e2ee.section.encrypted": "Encrypted",
  "e2ee.section.plaintext": "Direct messages",
  "e2ee.action.newChat": "New encrypted chat",
  "e2ee.action.devices": "Devices & security",
  "e2ee.action.retry": "Try again",
  "e2ee.gate.session.title": "Sign in again to continue",
  "e2ee.gate.session.body":
    "Your sign-in is no longer valid. Sign in again to continue setting up encrypted messages. Your chats stay on this device.",
  "e2ee.gate.session.action": "Sign in again",
  "e2ee.gate.session.failed": "Sign-in did not finish. Please try again.",
  "e2ee.action.cancel": "Cancel",
  "e2ee.action.close": "Close",
  "e2ee.action.dismiss": "Dismiss",
  "e2ee.loading": "Loading encrypted messages…",
  "e2ee.you": "You",
  "e2ee.youObject": "you",
  "e2ee.profile.view": "View {name}'s profile",
  "e2ee.profile.viewUnknown": "View profile",
  "e2ee.profile.level": "Level {level}",
  "e2ee.someone": "Someone",
  "e2ee.emoji.title": "Choose an emoji",
  "e2ee.emoji.insert": "Add emoji",
  "e2ee.emoji.react": "More reactions",
  "e2ee.emoji.loading": "Loading emoji picker…",
  "e2ee.emoji.unavailable":
    "Emoji picker is unavailable. Close it and try again.",
  "e2ee.emoji.customUnavailable":
    "Custom emojis couldn’t load. Standard emojis are still available.",
  "e2ee.unknownMember": "Unknown member",

  "e2ee.gate.proxy.title": "Not available while acting as a proxy",
  "e2ee.gate.proxy.body":
    "Encrypted messages belong to your own profile. Switch back to your profile to use them.",
  "e2ee.gate.unsupported.title": "This browser can’t use encrypted messages",
  "e2ee.gate.unsupported.body":
    "Encrypted messages need WebAssembly, IndexedDB and Web Crypto. Try an up-to-date browser or the 6529 app.",
  "e2ee.gate.error.title": "Encrypted messages couldn’t start",
  "e2ee.gate.error.body":
    "Something went wrong while loading encrypted messages on this device.",
  "e2ee.gate.error.code": "Error code: {code}",
  "e2ee.gate.elsewhere.title": "Encrypted messages are open in another tab.",
  "e2ee.gate.elsewhere.body":
    "They run in one tab at a time so your chats stay in sync. Use them here and the other tab will pause.",
  "e2ee.gate.elsewhere.action": "Use here",
  "e2ee.desktopNotice.title": "6529",
  "e2ee.desktopNotice.body": "New encrypted message",
  "e2ee.signOut.title": "Sign out",
  "e2ee.signOut.titleAll": "Sign out of all profiles",
  "e2ee.signOut.body":
    "Your encrypted chats and this browser’s encryption keys stay saved here, ready for your next sign-in, unless you remove them.",
  "e2ee.signOut.remove.label": "Remove encrypted messages from this browser",
  "e2ee.signOut.remove.help":
    "Deletes the encrypted chats, attachment keys, unsent messages and encryption keys saved here for this profile. You stay a member of your chats, but this browser must be set up again for encrypted messages and then counts as a new device. Your history is lost unless backup is on.",
  "e2ee.signOut.remove.helpBackedUp":
    "Deletes the encrypted chats, attachment keys, unsent messages and encryption keys saved here for this profile. You stay a member of your chats, but this browser must be set up again for encrypted messages and then counts as a new device. Your encrypted backup is up to date, so you can then restore this history with your recovery code.",
  "e2ee.signOut.remove.helpAll":
    "Recommended on a shared computer. Deletes the encrypted chats, attachment keys, unsent messages and encryption keys saved here for every profile. You stay a member of your chats, but this browser must be set up again for encrypted messages and then counts as a new device for each profile. Your history is lost unless backup is on.",
  "e2ee.signOut.confirm": "Sign out",
  "e2ee.signOut.backupFailed":
    "Couldn’t update your encrypted backup, so your encrypted messages were kept in this browser. To remove them anyway, select the option again and sign out. Your newest messages may then be lost.",
  "e2ee.signOut.removeFailed":
    "Couldn’t remove encrypted messages from this browser. Close any other 6529 tabs and try again. You’re still signed in.",
  "e2ee.enroll.identity": "You’ll sign as {name} with {wallet}.",
  "e2ee.enroll.identityUnknown":
    "You’ll sign with the wallet connected to this profile.",
  "e2ee.enroll.manage":
    "You can revoke these permissions in Preferences → Devices & security.",
  "e2ee.gate.noWallet":
    "Connect the wallet for this profile to use encrypted messages.",

  "e2ee.enroll.intro":
    "Encrypted chats can be read only by the people in them.",
  "e2ee.enroll.point.signature":
    "One wallet signature lets this device send and read encrypted messages for 180 days.",
  "e2ee.enroll.point.noFunds":
    "The signature can’t move funds or change your profile, and it costs no gas.",
  "e2ee.enroll.point.privacy":
    "6529 cannot read your encrypted messages. It only delivers them.",
  "e2ee.enroll.point.noBackup":
    "Your history is stored on your devices. If you lose all of them or clear this browser’s data, you lose it, unless you turn on encrypted backup in Preferences → Devices & security.",
  "e2ee.enroll.point.noBackupApp":
    "Your history is stored on your devices. If you lose all of them or clear the app data on the last device that holds your history, you lose it unless you turn on encrypted backup in Preferences → Devices & security.",
  "e2ee.enroll.safari":
    "Safari can delete this site’s data if you don’t open 6529 for 7 days. Visit regularly, or use another browser or the 6529 app, to keep your history.",
  "e2ee.enroll.button": "Enable encryption (one\u00a0signature)",
  "e2ee.enroll.oneSignatureBoth":
    "One wallet signature enables both permissions for 180 days.",
  "e2ee.enroll.signBoth": "Sign to enable both",
  "e2ee.enroll.signPosts": "Sign to enable Signed Posts",
  "e2ee.enroll.signDms": "Sign to enable Encrypted DMs",
  "e2ee.enroll.signingSection": "Signed Posts",
  "e2ee.enroll.encryptionSection": "Encrypted DMs",
  "e2ee.enroll.signingCombined":
    "This device signs your posts, edits, deletes, and reactions so others can verify they came from you.",
  "e2ee.enroll.encryptionCombined":
    "This device can send and read encrypted messages.",
  "e2ee.enroll.signingApp":
    "Your wallet signs once. This device then signs your posts, edits, deletes and reactions for 180 days, so anyone can verify they came from you.",
  "e2ee.enroll.combinedPartial":
    "Signed posts are on. Encrypted DMs could not finish setup. You can try enabling them separately.",
  "e2ee.enroll.combinedFinishing":
    "Signed posts are on. Encrypted DMs are still finishing setup in this browser and will turn on by themselves.",
  "e2ee.enroll.combinedFinishingDialog":
    "Signed posts are on. Encrypted DMs are still finishing setup in this browser and will turn on by themselves. You can close this window.",
  "e2ee.enroll.combinedUnavailable":
    "Combined setup could not complete. You can try again or set up one permission at a time.",
  "e2ee.enroll.unavailable":
    "Open Encrypted messages to check whether this device can be set up.",
  "e2ee.enroll.waiting": "Waiting for your wallet signature…",
  "e2ee.enroll.finishing": "Finishing encrypted message setup…",
  "e2ee.enroll.rejected": "Signature cancelled.",
  "e2ee.enroll.failed": "Couldn’t turn on encrypted messages. Try again.",
  "e2ee.enroll.revocationUnverified":
    "This device is listed as revoked, but the revocation couldn’t be confirmed here. It has stopped sending and receiving encrypted messages, and everything saved on it is kept. To use them here again, remove them from this browser below, then turn them on again; that deletes the history saved here, which only an encrypted backup can restore.",
  "e2ee.enroll.removeLocal": "Remove encrypted messages from this browser",
  "e2ee.enroll.removeLocalTitle":
    "Remove encrypted messages from this browser?",
  "e2ee.enroll.removeLocalBody":
    "This deletes the encrypted chats, attachment keys, unsent messages and encryption keys saved in this browser. An encrypted backup can restore the history it contains. You can then turn encrypted messages on again as a new device.",
  "e2ee.enroll.removeLocalConfirm": "Remove",
  "e2ee.enroll.removeLocalFailed":
    "Couldn’t remove encrypted messages from this browser. Try again.",
  "e2ee.upgrade.title": "Upgrade encrypted messages",
  "e2ee.upgrade.intro":
    "Encrypted messages are moving to stronger encryption. Confirm once in your wallet to continue; your messages stay on this device.",
  "e2ee.upgrade.kept.one":
    "Your {count} existing conversation stays readable. Open it to continue it with the new encryption.",
  "e2ee.upgrade.kept.other":
    "Your {count} existing conversations stay readable. Open one to continue it with the new encryption.",
  "e2ee.upgrade.sign": "Sign to upgrade Encrypted DMs",
  "e2ee.upgrade.failed": "Couldn’t upgrade encrypted messages. Try again.",

  "e2ee.deviceLimit.title": "Too many devices",
  "e2ee.deviceLimit.body":
    "Your profile already has the maximum of {max} devices for encrypted messages. On a device you already use, open Preferences → Devices & security and revoke one you no longer need, then turn on this device.",
  "e2ee.deviceLimit.listTitle": "Devices on your profile",
  "e2ee.deviceLimit.signature":
    "Turning on this device is one wallet signature. It moves no funds and costs nothing.",
  "e2ee.deviceLimit.retry": "Turn on this device",

  "e2ee.renew.body":
    "This device’s access to encrypted messages ends on {date}. After that it can’t send or read them until you renew. Renewing is one wallet signature; it moves no funds and costs nothing.",
  "e2ee.renew.inboxButton": "Renew encrypted DMs",
  "e2ee.renew.inboxCombined":
    "Signed posts and encrypted DMs expire on {date}.",
  "e2ee.renew.dismiss": "Dismiss renewal reminder",
  "e2ee.renew.proofBody": "Signed posts expire on {date}.",
  "e2ee.renew.proofButton": "Renew signed posts",
  "e2ee.renew.preview":
    "Preview of the signed posts and encrypted DMs renewal reminder.",
  "e2ee.renew.button": "Renew (one signature)",
  "e2ee.renew.rejected":
    "You cancelled the signature. This device keeps access until {date}.",
  "e2ee.renew.failed": "Couldn’t renew access. Try again.",

  "e2ee.devices.thisDevice": "This device",
  "e2ee.devices.platform.web": "Browser",
  "e2ee.devices.platform.desktop": "6529 Desktop",
  "e2ee.devices.platform.phone": "6529 app",
  "e2ee.devices.created": "Added {date}",
  "e2ee.devices.activeNow": "Active now",
  "e2ee.devices.lastActive": "Last active {date}",
  "e2ee.devices.lastActiveNever": "Not active yet",
  "e2ee.devices.expires": "Expires {date}",
  "e2ee.devices.expired": "Expired {date}",
  "e2ee.devices.revokedOn": "Revoked {date}",
  "e2ee.devices.verified": "Verified",
  "e2ee.devices.unverified": "Not verified",
  "e2ee.devices.verifiedHint":
    "Its wallet signature was checked on this device.",
  "e2ee.devices.unverifiedHint":
    "Its wallet signature couldn’t be checked on this device.",
  "e2ee.devices.needsApproval": "Not added on this device",
  "e2ee.devices.needsApprovalHint":
    "Signed by wallet {wallet}, which this device hasn’t added for you. This device won’t add it to your encrypted chats until you add it. Add it only if you recognize it.",
  "e2ee.devices.needsApprovalHintNoWallet":
    "This device won’t add it to your encrypted chats until you add it. Add it only if you recognize it.",
  "e2ee.devices.revoke": "Revoke",
  "e2ee.devices.revokeAria": "Revoke {label}",
  "e2ee.devices.revokeConfirmTitle": "Revoke {label}?",
  "e2ee.devices.revokeConfirmBody":
    "It will stop receiving encrypted messages and be removed from all your encrypted chats.",
  "e2ee.devices.revokeThisTitle": "Revoke this browser?",
  "e2ee.devices.revokeThisConfirmBody":
    "{label} is the browser you’re using now.",
  "e2ee.devices.revokeThisPosts":
    "Posts from here won’t be signed until you turn signed posts back on.",
  "e2ee.devices.revokeThisDms":
    "This browser stops receiving encrypted DMs, and the encrypted chats saved here are deleted.",
  "e2ee.devices.revokeThisBackupOn":
    "Only messages included in your last backup can be restored.",
  "e2ee.devices.revokeThisBackupOff":
    "Backup is off. The encrypted chats in this browser can’t be restored after this.",
  "e2ee.devices.revokeThisBackupUnknown":
    "This browser may not be backed up. If it isn’t, the encrypted chats saved here can’t be restored after this.",
  "e2ee.devices.revokeThisSetUpBackup": "Set up backup first",
  "e2ee.devices.revokeThisCheckBackup": "Check backup first",
  "e2ee.devices.revokeThisConfirm": "Revoke this browser",
  "e2ee.devices.revokeConfirm": "Revoke device",
  "e2ee.devices.revokeFailed": "Couldn’t revoke the device. Try again.",
  "e2ee.devices.empty": "No devices yet.",
  "e2ee.devices.revokedSection": "Revoked devices",
  "e2ee.devices.rename.label": "Device name",
  "e2ee.devices.rename.save": "Save name",
  "e2ee.devices.rename.saved": "Device name saved.",
  "e2ee.devices.rename.failed": "Couldn’t save the name. Try again.",
  "e2ee.devices.newDevice":
    "New device added {date}: {label} ({platform}). It can read your encrypted messages. If this wasn’t you, revoke it.",
  "e2ee.devices.newDeviceRevoke": "Revoke {label}",
  "e2ee.devices.open": "Devices & security",

  "e2ee.list.subtitle": "End-to-end encrypted chats on this device.",
  "e2ee.list.loading": "Loading encrypted chats…",
  "e2ee.list.waiting": "Waiting for encrypted chats to sync to this device…",
  "e2ee.list.delayed": "Encrypted chats are taking longer to sync",
  "e2ee.list.error": "Couldn’t load encrypted chats.",
  "e2ee.list.awaitingInvitation.title":
    "No encrypted chats available on this device yet",
  "e2ee.list.awaitingInvitation.body":
    "Existing chats can appear after a trusted device in the chat adds this one.",
  "e2ee.list.awaitingInvitation.action": "Check device setup",
  "e2ee.list.checkAgain": "Check again",
  "e2ee.list.empty.title": "No encrypted chats yet",
  "e2ee.list.empty.body":
    "Start an encrypted chat with one person or a group. Only the people in the chat can read it.",
  "e2ee.list.preview.attachment": "Attachment",
  "e2ee.list.preview.deleted": "Message deleted",
  "e2ee.list.preview.undecryptable": "Couldn’t decrypt",
  "e2ee.list.preview.none": "No messages yet",
  "e2ee.list.preview.from": "{name}: {text}",
  "e2ee.list.unread.one": "{count} unread message",
  "e2ee.list.unread.other": "{count} unread messages",
  "e2ee.list.mentions.one": "{count} mention",
  "e2ee.list.mentions.other": "{count} mentions",
  "e2ee.list.status.invalid": "Paused",
  "e2ee.list.muted": "Muted",
  "e2ee.list.pinned": "Pinned",
  "e2ee.list.pinnedChat": "{title}, pinned",
  "e2ee.list.pinChat": "Pin {title} to top",
  "e2ee.list.pinDragInstructions":
    "Press Space to pick up this chat. Use the arrow keys to move it, Space to drop, or Escape to cancel.",
  "e2ee.list.pinDragStarted": "Picked up pinned chat.",
  "e2ee.list.pinDragPosition": "Position {position}.",
  "e2ee.list.pinDragCancelled": "Reordering canceled.",
  "e2ee.list.pinOrderSaved": "Pinned chat order saved.",
  "e2ee.list.pinOrderError": "Couldn’t save the pinned chat order. Try again.",
  "e2ee.list.status.left": "You left",
  "e2ee.list.status.removed": "Removed",
  "e2ee.list.status.restored": "From backup",
  "e2ee.list.status.superseded": "Read-only",
  "e2ee.list.entry": "Encrypted messages",
  "e2ee.list.entryHint": "End-to-end encrypted chats",
  "e2ee.list.viewAll": "All encrypted chats",
  "e2ee.list.label": "Encrypted chats",

  "e2ee.new.title": "New encrypted chat",
  "e2ee.new.description":
    "Choose who to chat with. Only the people in the chat can read it.",
  "e2ee.new.searchLabel": "Search people",
  "e2ee.new.selected": "People in this chat",
  "e2ee.new.noneSelected": "No one selected yet.",
  "e2ee.new.remove": "Remove {name}",
  "e2ee.new.self": "You’re already in this chat.",
  "e2ee.new.kindLegend": "Chat type",
  "e2ee.new.kind.dm": "Direct message",
  "e2ee.new.kind.dmHint": "You and one other person.",
  "e2ee.new.kind.group": "Group",
  "e2ee.new.kind.groupHint":
    "Several people. Admins can add and remove people.",
  "e2ee.new.nameLabel": "Group name (optional)",
  "e2ee.new.nameHint": "Only people in the group can see the name.",
  "e2ee.new.eligibility.checking": "Checking…",
  "e2ee.new.eligibility.OK": "Can receive encrypted messages",
  "e2ee.new.eligibility.POLICY": "Doesn’t accept messages from you",
  "e2ee.new.eligibility.POLICY.peopleIFollowOnly":
    "Only accepts messages from people they follow",
  "e2ee.new.eligibility.POLICY.groupMembersOnly":
    "Only accepts messages from members of a group they chose",
  "e2ee.new.eligibility.BLOCKED": "You blocked them. Unblock to message.",
  "e2ee.new.eligibility.NO_DEVICES": "Hasn’t turned on encrypted messages yet",
  "e2ee.new.eligibility.error": "Couldn’t check. Try again.",
  "e2ee.new.notEligibleSummary":
    "Remove the people who can’t receive encrypted messages to continue.",
  "e2ee.new.dmNeedsOne":
    "A direct message is with exactly one other person. Choose Group for more.",
  "e2ee.new.create": "Start encrypted chat",
  "e2ee.new.start": "Start chat",
  "e2ee.new.moreOptions": "More options",
  "e2ee.new.forceGroup": "Create a group I can add people to later",
  "e2ee.new.matches.one": "Existing group with these people",
  "e2ee.new.matches.many": "Existing groups with these people",
  "e2ee.new.matches.choose": "Choose a group to open.",
  "e2ee.new.matches.changed":
    "The selected group no longer matches. Choose a group to open.",
  "e2ee.new.newGroup": "Start a new group",
  "e2ee.new.viewGroups": "View existing groups",
  "e2ee.new.useUnencrypted": "Use unencrypted chat instead",
  "e2ee.new.useUnencryptedDm": "Use unencrypted DM instead",
  "e2ee.new.useEncrypted": "Use encrypted chat",
  "e2ee.new.continueUnencrypted": "Continue unencrypted",
  "e2ee.new.legacyClosed":
    "Unencrypted messaging has ended. Everyone in the chat needs to turn on encrypted messages.",
  "e2ee.new.creating": "Starting…",
  "e2ee.new.createFailed": "Couldn’t start the encrypted chat. Try again.",
  "e2ee.new.existingDm": "You already have an encrypted chat with {name}.",
  "e2ee.new.openExisting": "Open chat",
  "e2ee.new.fromDm":
    "Starting from a direct message. Earlier messages aren’t copied; the encrypted chat starts empty.",

  "e2ee.conversation.loading": "Loading chat…",
  "e2ee.conversation.notFound.title": "Chat not found on this device",
  "e2ee.conversation.notFound.body":
    "This encrypted chat isn’t on this device. Devices only receive chats they were added to.",
  "e2ee.conversation.back": "Back to encrypted messages",
  "e2ee.conversation.backToMessages": "Back to messages",
  "e2ee.conversation.info": "Chat info",
  "e2ee.conversation.search.open": "Search this chat",
  "e2ee.conversation.search.label": "Search messages on this device",
  "e2ee.conversation.search.close": "Close search",
  "e2ee.conversation.search.results.one": "{count} result",
  "e2ee.conversation.search.results.other": "{count} results",
  "e2ee.conversation.search.noResults": "No messages found.",
  "e2ee.conversation.search.localNote": "Search runs only on this device.",
  "e2ee.conversation.search.failed": "Search failed. Try again.",
  "e2ee.conversation.empty": "No messages yet. Say hello.",
  "e2ee.conversation.intro.encrypted":
    "Messages in this chat are end-to-end encrypted. Only the people in it can read them.",
  "e2ee.conversation.intro.deviceHistory":
    "This device shows messages from when it joined the chat. Restore your encrypted backup to bring earlier messages here.",
  "e2ee.conversation.day.today": "Today",
  "e2ee.conversation.day.yesterday": "Yesterday",
  "e2ee.conversation.older": "Load older messages",
  "e2ee.conversation.noOlder": "No older messages on this device.",
  "e2ee.conversation.search.previous": "Previous results",
  "e2ee.conversation.search.next": "Next results",
  "e2ee.conversation.newer": "Load newer messages",
  "e2ee.conversation.historyFailed": "Messages could not be loaded. Try again.",
  "e2ee.conversation.historyLoading": "Loading messages…",
  "e2ee.conversation.historyLoaded": "Messages loaded.",
  "e2ee.conversation.jumpToLatest": "New messages",
  "e2ee.conversation.skipToComposer": "Skip to message composer",
  "e2ee.conversation.timelineLabel": "Messages",
  "e2ee.conversation.newMessage": "New message from {name}",
  "e2ee.conversation.titleMore": "{names} and {count} more",
  "e2ee.conversation.members.one": "{count} member",
  "e2ee.conversation.members.other": "{count} members",

  "e2ee.banner.delayed":
    "Group changes are delayed. Messages will send once the change goes through.",
  "e2ee.banner.sendDelayed":
    "Messages aren’t sending right now. We’ll keep retrying, and you can keep writing.",
  "e2ee.banner.splitView":
    "Security check needed: this device may not see the same chat as everyone else. Compare safety codes before sharing anything sensitive.",
  "e2ee.banner.splitViewAction": "Compare safety codes",
  "e2ee.banner.invalid": "This chat is paused because of an invalid change.",
  "e2ee.banner.untrustedNewWallet":
    "{name} has a device signed by a new wallet {wallet}.",
  "e2ee.banner.untrustedNewWalletSelf":
    "You have a device signed by a new wallet {wallet}.",
  "e2ee.banner.untrustedUnverified":
    "{name} has a device signed by wallet {wallet}, and this device couldn’t check that signature.",
  "e2ee.banner.untrustedUnverifiedSelf":
    "You have a device signed by wallet {wallet}, and this device couldn’t check that signature.",
  "e2ee.banner.untrustedHelp":
    "It can’t read this chat unless you add it. Add it only if you know whose wallet this is.",
  "e2ee.banner.addDevice": "Add device",
  "e2ee.banner.addDeviceAria": "Add device signed by wallet {wallet}",
  "e2ee.banner.ignoreDevice": "Ignore",
  "e2ee.banner.ignoreDeviceAria": "Ignore device signed by wallet {wallet}",
  "e2ee.banner.deviceActionFailed": "Couldn’t update the device. Try again.",
  "e2ee.banner.restart": "Start a new encrypted chat with the same people",
  "e2ee.banner.restartFailed": "Couldn’t start a new chat. Try again.",
  "e2ee.banner.left": "You left this chat.",
  "e2ee.banner.removed": "You were removed from this chat.",
  "e2ee.banner.restored":
    "Restored from your backup. New messages appear here once someone in this chat adds this device.",

  "e2ee.superseded.body":
    "This conversation moved to stronger encryption. Its messages stay readable here, but you can’t send new ones.",
  "e2ee.superseded.announce":
    "This conversation moved to stronger encryption and is now read-only.",
  "e2ee.superseded.continueDm": "Continue the conversation",
  "e2ee.superseded.restartGroup": "Start again with the same members",
  "e2ee.superseded.openSuccessor": "Open the new conversation",
  "e2ee.superseded.noDevices.dm":
    "{name} will be reachable once they open 6529.io and confirm the upgrade.",
  "e2ee.superseded.noDevices.group":
    "The other members will be reachable once they open 6529.io and confirm the upgrade.",
  "e2ee.superseded.skipped":
    "The new conversation started without {names}. Add them from Chat info once they open 6529.io and confirm the upgrade.",
  "e2ee.superseded.skipToAction": "Skip to the end of this conversation",
  "e2ee.superseded.notice":
    "This conversation moved to stronger encryption. Earlier messages are kept in the previous conversation.",
  "e2ee.superseded.noticeLink": "View earlier messages",
  "e2ee.unsent.label": "Not sent: this chat was upgraded",
  "e2ee.unsent.resend": "Resend in the upgraded chat",
  "e2ee.unsent.delete": "Delete",
  "e2ee.unsent.deleteLabel": "Delete unsent message",
  "e2ee.unsent.resent": "Sent in the upgraded chat.",
  "e2ee.unsent.deleted": "Unsent message deleted.",
  "e2ee.unsent.resendFailed": "Couldn’t resend. Try again.",
  "e2ee.unsent.deleteConfirmTitle": "Delete this unsent message?",
  "e2ee.unsent.deleteConfirmBody":
    "It was never sent. Its text will be removed from this device.",
  "e2ee.unsent.deleteFailed": "Couldn’t delete. Try again.",

  "e2ee.message.undecryptable": "Couldn’t decrypt this message",
  "e2ee.message.undecryptableHint":
    "It couldn’t be read on this device. Ask {name} to send it again if you need it.",
  "e2ee.message.undecryptableSender": "A member",
  "e2ee.message.deleted": "Message deleted",
  "e2ee.message.edited": "edited",
  "e2ee.message.pending": "Sending…",
  "e2ee.message.pendingSlow": "Waiting for connection. Will keep trying.",
  "e2ee.message.unverified": "Signature not verified",
  "e2ee.message.replyTo": "Reply to {name}",
  "e2ee.message.replyUnavailable": "Original message unavailable",
  "e2ee.message.signatureVerified": "Sender’s device signature verified",
  "e2ee.message.actions": "Message actions",
  "e2ee.message.reactions": "Reactions",
  "e2ee.message.reactWith": "React with {reaction}",
  "e2ee.message.reactionSummary": "{reaction}: {count}. Reacted by {names}",
  "e2ee.message.reply": "Reply",
  "e2ee.message.edit": "Edit",
  "e2ee.message.delete": "Delete",
  "e2ee.message.report": "Report illegal or severe harm",
  "e2ee.message.mute": "Mute on this device",
  "e2ee.message.unmute": "Unmute on this device",
  "e2ee.message.block": "Block {name}",
  "e2ee.message.messageSettings": "Choose who can message you",
  "e2ee.message.deleteConfirmTitle": "Delete this message?",
  "e2ee.message.deleteConfirmBody":
    "It will show as “Message deleted” for everyone in the chat.",
  "e2ee.message.deleteConfirm": "Delete message",
  "e2ee.message.actionFailed": "Couldn’t complete that. Try again.",
  "e2ee.message.attachment.download": "Download {name}",
  "e2ee.message.attachment.loading": "Loading attachment…",
  "e2ee.message.attachment.failed": "Couldn’t load {name}",
  "e2ee.message.attachment.imageAlt": "Image: {name}",
  "e2ee.message.attachment.unnamed": "file",
  "e2ee.message.attachment.tooLarge": "Too large to preview",

  "e2ee.notice.created": "{actor} started this encrypted chat",
  "e2ee.notice.joined": "{targets} joined",
  "e2ee.notice.added": "{actor} added {targets}",
  "e2ee.notice.left": "{actor} left",
  "e2ee.notice.removed": "{actor} removed {targets}",
  "e2ee.notice.removedNoActor": "{targets} is no longer in the chat",
  "e2ee.notice.deviceAdded": "{name} added a device",
  "e2ee.notice.deviceAddedWallet":
    "{name} added a device signed by wallet {wallet}",
  "e2ee.notice.deviceAddedUnverified":
    "{name} added a device signed by wallet {wallet}, which isn’t verified for {owner} on this device",
  "e2ee.notice.deviceAddedUnverifiedNoWallet":
    "{name} added a device that isn’t verified for {owner} on this device",
  "e2ee.notice.deviceRemoved": "{name} removed a device",
  "e2ee.notice.deviceAddedNamed.one": "{name} added a new device: {devices}",
  "e2ee.notice.deviceAddedNamed.other":
    "{name} added {count} new devices: {devices}",
  "e2ee.notice.deviceAddedNamedWallet.one":
    "{name} added a new device: {devices}. Wallet {wallet} signed it",
  "e2ee.notice.deviceAddedNamedWallet.other":
    "{name} added {count} new devices: {devices}. Wallet {wallet} signed them",
  "e2ee.notice.deviceAddedNamedUnverified.one":
    "{name} added a new device: {devices}. Wallet {wallet} signed it, and that wallet isn’t verified for {owner} on this device",
  "e2ee.notice.deviceAddedNamedUnverified.other":
    "{name} added {count} new devices: {devices}. Wallet {wallet} signed them, and that wallet isn’t verified for {owner} on this device",
  "e2ee.notice.deviceAddedNamedUnverifiedFor.one":
    "{name} added a new device for {owner}: {devices}. Wallet {wallet} signed it, and that wallet isn’t verified for {owner} on this device",
  "e2ee.notice.deviceAddedNamedUnverifiedFor.other":
    "{name} added {count} new devices for {owner}: {devices}. Wallet {wallet} signed them, and that wallet isn’t verified for {owner} on this device",
  "e2ee.notice.deviceAddedNamedUnverifiedForNoWallet.one":
    "{name} added a new device for {owner}: {devices}. It isn’t verified for {owner} on this device",
  "e2ee.notice.deviceAddedNamedUnverifiedForNoWallet.other":
    "{name} added {count} new devices for {owner}: {devices}. They aren’t verified for {owner} on this device",
  "e2ee.notice.deviceAddedNamedUnverifiedNoWallet.one":
    "{name} added a new device: {devices}. It isn’t verified for {owner} on this device",
  "e2ee.notice.deviceAddedNamedUnverifiedNoWallet.other":
    "{name} added {count} new devices: {devices}. They aren’t verified for {owner} on this device",
  "e2ee.notice.deviceRemovedNamed.one": "{name} removed a device: {devices}",
  "e2ee.notice.deviceRemovedNamed.other":
    "{name} removed {count} devices: {devices}",
  "e2ee.notice.unnamedDevice": "unnamed device",
  "e2ee.notice.deviceName": "“{name}”",
  "e2ee.notice.moreDevices.one": "{count} more device",
  "e2ee.notice.moreDevices.other": "{count} more devices",
  "e2ee.notice.verify": "Verify",
  "e2ee.notice.verifyLabel": "Verify this chat’s safety code",
  "e2ee.notice.renamed": "{actor} renamed the chat to “{name}”",
  "e2ee.notice.renamedNoName": "{actor} renamed the chat",
  "e2ee.notice.adminsChanged": "{actor} changed the admins",
  "e2ee.notice.safetyCodeChanged": "The safety code changed",

  "e2ee.composer.label": "Encrypted message",
  "e2ee.composer.placeholder": "Write an encrypted message",
  "e2ee.composer.send": "Send",
  "e2ee.composer.attach": "Attach files",
  "e2ee.composer.attachShort": "Attach",
  "e2ee.composer.gifPrivacy":
    "GIF searches and previews connect to GIPHY and are not end-to-end encrypted. The GIF you send is encrypted as an attachment.",
  "e2ee.composer.gifDownloading": "Downloading GIF…",
  "e2ee.composer.cancelGif": "Cancel GIF download",
  "e2ee.composer.gifFailed":
    "Couldn’t download the GIF. Try again or attach a GIF file.",
  "e2ee.composer.gifTooLarge":
    "This GIF is larger than 25 MB. Choose a smaller GIF.",
  "e2ee.composer.dropArea": "Encrypted chat file upload area",
  "e2ee.composer.removeAttachment": "Remove {name}",
  "e2ee.composer.attachments": "Attachments",
  "e2ee.composer.tooManyFiles": "You can attach up to {max} files.",
  "e2ee.composer.fileTooLarge": "{name} is larger than {max} MB.",
  "e2ee.composer.replyingTo": "Replying to {name}",
  "e2ee.composer.cancelReply": "Cancel reply",
  "e2ee.composer.editing": "Editing message",
  "e2ee.composer.cancelEdit": "Cancel edit",
  "e2ee.composer.saveEdit": "Save",
  "e2ee.composer.tooLong": "Messages can be up to {max} characters.",
  "e2ee.composer.blocked":
    "Sending is paused until the group change goes through.",
  "e2ee.composer.unavailable": "You can’t send messages in this chat.",
  "e2ee.poll.create": "Create poll",
  "e2ee.poll.post": "Post poll",
  "e2ee.poll.question": "Question",
  "e2ee.poll.title": "Poll",
  "e2ee.poll.open": "Open",
  "e2ee.poll.vote": "Vote",
  "e2ee.poll.updateVote": "Update vote",
  "e2ee.poll.clearSelection": "Clear selection",
  "e2ee.poll.voteQueued": "Vote queued",
  "e2ee.poll.end": "End poll",
  "e2ee.poll.endConfirm":
    "Everyone can still see the results. Voting will close.",
  "e2ee.poll.closed": "Poll ended",
  "e2ee.composer.sendFailed": "Couldn’t send. Try again.",
  "e2ee.composer.uploading.one": "Encrypting and sending {count} file…",
  "e2ee.composer.uploading.other": "Encrypting and sending {count} files…",
  "e2ee.composer.pastedImages.one": "{count} pasted image attached",
  "e2ee.composer.pastedImages.other": "{count} pasted images attached",
  "e2ee.composer.dropped.body": "This message couldn’t be sent.",
  "e2ee.composer.dropped.quote": "“{text}”",
  "e2ee.composer.dropped.restore": "Edit and resend",
  "e2ee.composer.hint": "Enter to send, Shift+Enter for a new line",
  "e2ee.composer.mentions.label": "Mention someone",

  "e2ee.info.title": "Chat info",
  "e2ee.info.close": "Close chat info",
  "e2ee.info.members": "Members",
  "e2ee.info.admin": "Admin",
  "e2ee.info.devices.one": "{count} device",
  "e2ee.info.devices.other": "{count} devices",
  "e2ee.info.memberDevices": "Devices of {name}",
  "e2ee.info.deviceLine": "{device} · {status} · signed by wallet {wallet}",
  "e2ee.info.deviceLineNoWallet": "{device} · {status}",
  "e2ee.info.deviceNotPinned": "Not verified for {name} on this device",
  "e2ee.info.addPeople": "Add people",
  "e2ee.info.addSearch": "Search people to add",
  "e2ee.info.addSubmit": "Add to chat",
  "e2ee.info.addFailed": "Couldn’t add people. Try again.",
  "e2ee.info.addSkipped": "Some people couldn’t be added:",
  "e2ee.info.addSkippedItem": "{name}: {reason}",
  "e2ee.info.remove": "Remove",
  "e2ee.info.removeAria": "Remove {name} from the chat",
  "e2ee.info.removeConfirmTitle": "Remove {name}?",
  "e2ee.info.removeConfirmBody":
    "They won’t receive new messages in this chat.",
  "e2ee.info.makeAdmin": "Make admin",
  "e2ee.info.removeAdmin": "Remove admin",
  "e2ee.info.makeAdminAria": "Make {name} an admin",
  "e2ee.info.removeAdminAria": "Remove {name} as admin",
  "e2ee.info.rename": "Rename",
  "e2ee.info.renameLabel": "Group name",
  "e2ee.info.renameSave": "Save name",
  "e2ee.info.leave": "Leave chat",
  "e2ee.info.leaveConfirmTitle": "Leave this chat?",
  "e2ee.info.leaveConfirmBody":
    "You’ll stop receiving messages. You can rejoin only if someone adds you again.",
  "e2ee.info.safetyCode": "Safety code",
  "e2ee.info.safetyCodeAria": "Safety code: {code}",
  "e2ee.info.safetyCodeHelp":
    "Compare this code with the other members in person or in another app you trust. If everyone sees the same code, everyone sees the same people and devices in this chat. Check the wallet shown with each device to know whose it is.",
  "e2ee.info.mute": "Mute on this device",
  "e2ee.info.pin": "Pin to top",
  "e2ee.info.unpin": "Unpin chat",
  "e2ee.info.pinSyncHelp": "Pins sync privately to your other trusted devices.",
  "e2ee.info.pinLocalHelp":
    "Pins stay on this device until encrypted sync is available.",
  "e2ee.info.pinFailed": "Couldn’t update the pin. Try again.",
  "e2ee.info.unmute": "Unmute on this device",
  "e2ee.info.muteHelp":
    "Muted chats don’t show unread counts or notify you here.",
  "e2ee.info.notifications": "Notifications",
  "e2ee.info.report": "Report",
  "e2ee.info.reportHelp":
    "Reports are only for illegal or severe harm. Open the message’s menu and choose Report: only that message goes to 6529’s trust and safety team, with proof of who sent it. For anything else, block or mute instead.",
  "e2ee.info.encryption.title": "About this encryption",
  "e2ee.info.encryption.mls":
    "Built on Messaging Layer Security (MLS), the IETF standard for end-to-end encrypted group chats.",
  "e2ee.info.encryption.postQuantum":
    "Keys are agreed with hybrid post-quantum key exchange, designed to keep messages private even if quantum computers can one day break today’s classical encryption.",
  "e2ee.info.encryption.devices":
    "Each of your devices holds its own keys. A new device sees messages sent after it joins. Restore your encrypted backup to bring earlier messages to it.",
  "e2ee.info.actionFailed": "Couldn’t complete that. Try again.",
  "e2ee.info.kind.dm": "Direct message",
  "e2ee.info.kind.group": "Group",
  "e2ee.info.encryptedNote":
    "Messages in this chat are end-to-end encrypted. 6529 delivers them but can’t read them.",

  "e2ee.report.title": "Report illegal or severe harm",
  "e2ee.report.description":
    "Only this message is shared, with proof that its sender sent it. It goes to 6529’s trust and safety team. Nothing else in the conversation is revealed.",
  "e2ee.report.preview.heading": "What this report sends",
  "e2ee.report.preview.message": "The message",
  "e2ee.report.preview.edited": "The message as edited, the version you see",
  "e2ee.report.preview.original": "The original, before it was edited",
  "e2ee.report.preview.noText": "No text",
  "e2ee.report.preview.attachments": "Attachments: {names}",
  "e2ee.report.preview.unavailable":
    "This message can’t be reported from this device.",
  "e2ee.report.includeOriginal": "Also send the original message",
  "e2ee.report.includeOriginalHint":
    "This message was edited, and its attachments belong to the original. Include the original if it or its attachments showed the harm.",
  "e2ee.report.categoryLegend": "What does this message contain?",
  "e2ee.report.category.CHILD_SEXUAL_ABUSE_MATERIAL":
    "Child sexual abuse material",
  "e2ee.report.category.CREDIBLE_THREAT_OF_VIOLENCE":
    "A credible threat of violence",
  "e2ee.report.category.NON_CONSENSUAL_INTIMATE_IMAGERY":
    "Intimate images shared without consent",
  "e2ee.report.category.DOXXING": "Doxxing or exposed personal data",
  "e2ee.report.chooseCategory": "Choose what the message contains.",
  "e2ee.report.otherTools":
    "For anything else, block the sender, mute the chat or choose who can message you from the message menu.",
  "e2ee.report.submit": "Send report",
  "e2ee.report.success": "Report sent to 6529’s trust and safety team.",
  "e2ee.report.failed": "Couldn’t send the report. Try again.",

  "e2ee.block.title": "Block {name}?",
  "e2ee.block.description":
    "They won’t be able to start new chats with you or add you to encrypted chats. Chats you’re already in together stay until you leave them. You can unblock them in Preferences.",
  "e2ee.block.confirm": "Block",
  "e2ee.block.done": "{name} is blocked.",
  "e2ee.block.failed": "Couldn’t block. Try again.",

  "e2ee.composer.attachmentsUnavailable":
    "Attachments aren’t available in encrypted chats yet.",

  "e2ee.plaintext.label": "Not end-to-end encrypted",
  "e2ee.plaintext.start": "Start an encrypted chat with the same people",
  "e2ee.plaintext.startShort": "Start encrypted chat",
  "e2ee.plaintext.iconAction":
    "Not end-to-end encrypted. Start an encrypted chat with the same people",
  "e2ee.plaintext.failed": "Couldn’t load the people in this chat. Try again.",
  "e2ee.backup.code.copied": "Recovery code copied.",

  "e2ee.imported.badge": "Imported, not verified",
  "e2ee.imported.detail":
    "Moved from an unencrypted DM. The author and time come from 6529’s server copy and can’t be verified.",
  "e2ee.imported.mediaMissing.one": "{count} image or file wasn’t moved.",
  "e2ee.imported.mediaMissing.other": "{count} images or files weren’t moved.",
  "e2ee.imported.reactions": "Reactions on the original: {reactions}",
  "e2ee.imported.movedBy": "Moved by {name}",
  "e2ee.imported.unknownAuthor": "Unknown",

  // Unencrypted DMs are deleted from 6529's servers on a fixed date (D146).
  "e2ee.legacy.banner.label": "Not end-to-end encrypted.",
  "e2ee.legacy.banner.deletion":
    "6529 deletes this history from its servers on {date} unless legally required to keep it.",
  "e2ee.legacy.banner.closed":
    "This unencrypted chat is closed. Its history was deleted from 6529’s servers on {date}, except anything we’re legally required to keep.",
  "e2ee.legacy.region": "Unencrypted chat notice",
  "e2ee.legacy.action.export": "Export history",
  "e2ee.legacy.action.openEncrypted": "Open encrypted chat",
  "e2ee.legacy.readOnly":
    "This chat is read-only. Your new messages go to the encrypted chat.",

  "e2ee.legacy.export.title": "Export this chat",
  "e2ee.legacy.export.description":
    "Download the messages you can see here, with who sent them and when. The file is made in your browser and stays on your device.",
  "e2ee.legacy.export.media":
    "Images and files are listed as links. The links stop working on {date}, so save anything you want to keep before then.",
  "e2ee.legacy.export.start": "Prepare export",
  "e2ee.legacy.export.progress.one": "Read {count} message…",
  "e2ee.legacy.export.progress.other": "Read {count} messages…",
  "e2ee.legacy.export.ready.one": "{count} message ready.",
  "e2ee.legacy.export.ready.other": "{count} messages ready.",
  "e2ee.legacy.export.html": "Download readable page (HTML)",
  "e2ee.legacy.export.json": "Download data (JSON)",
  "e2ee.legacy.export.failed":
    "Couldn’t read the whole chat. Check your connection and try again.",
  "e2ee.legacy.export.retry": "Try again",

  "e2ee.legacy.create.unencrypted": "Send unencrypted instead",
  "e2ee.legacy.create.warning":
    "An unencrypted DM isn’t end-to-end encrypted, and 6529 deletes it from its servers on {date}, unless we’re legally required to keep it.",
  "e2ee.legacy.action.move": "Move history",
  "e2ee.legacy.import.title": "Move history to the encrypted chat",
  "e2ee.legacy.import.intro":
    "This copies the messages you can see here into your encrypted chat with the same people, oldest first, with their images and files when they can be moved.",
  "e2ee.legacy.import.label":
    "Each copied message shows who wrote it and when, marked “Imported, not verified”. 6529 held these messages unencrypted, so the encrypted chat can’t prove who wrote them.",
  "e2ee.legacy.import.audience":
    "Only the people and devices in the encrypted chat now will see them. 6529’s unencrypted copy is still deleted on {date}, unless we’re legally required to keep it.",
  "e2ee.legacy.import.keepOpen":
    "Keep this page open while it runs. You can stop and continue later; nothing is copied twice.",
  "e2ee.legacy.import.start": "Start moving",
  "e2ee.legacy.import.continue": "Continue",
  "e2ee.legacy.import.stop": "Stop",
  "e2ee.legacy.import.progressLabel": "Moving history",
  "e2ee.legacy.import.progress": "{done} of {total} moved",
  "e2ee.legacy.import.media":
    "Images and files moved: {moved}. Too large to move: {tooLarge}. Not moved: {notMoved}.",
  "e2ee.legacy.import.done":
    "Done. {sent} moved, {skipped} were already in the encrypted chat.",
  "e2ee.legacy.import.failedSome.one":
    "{count} message couldn’t be moved. Continue to try it again.",
  "e2ee.legacy.import.failedSome.other":
    "{count} messages couldn’t be moved. Continue to try them again.",
  "e2ee.legacy.import.paused":
    "Paused: today’s limit for encrypted uploads is reached. Continue tomorrow to move the rest with their images.",
  "e2ee.legacy.import.pausedStorage":
    "Paused: your space for encrypted images and files is full. Continue later, or move the rest without images and files.",
  "e2ee.legacy.import.continueWithoutMedia": "Continue without images",
  "e2ee.legacy.import.cancelled":
    "Stopped. Continue any time; what was moved stays.",
  "e2ee.legacy.import.error":
    "Couldn’t read this chat. Check your connection and try again.",

  "e2ee.legacy.file.title": "6529 DM: {name}",
  "e2ee.legacy.file.notice":
    "Copied from an unencrypted 6529.io DM by {handle} on {date}. 6529 deletes its server copies on {deletionDate}, except anything it is legally required to keep. This copy is not encrypted and not authenticated: anyone with the file can read it, and it does not prove who wrote what.",
  "e2ee.legacy.file.participants": "People",
  "e2ee.legacy.file.exportedAt": "Exported {date}",
  "e2ee.legacy.file.replyTo": "reply",
  "e2ee.legacy.file.edited": "edited",
  "e2ee.legacy.file.media": "Files",
  "e2ee.legacy.file.unknownAuthor": "Unknown",
  "e2ee.deviceStatus.proofLine": "Signed Posts: {status}",
  "e2ee.deviceStatus.encryptionLine": "Encrypted DMs: {status}",
  "e2ee.deviceStatus.enableBoth": "Turn on signed posts and encrypted DMs",
  "e2ee.deviceStatus.enableProof": "Turn on signed posts",
  "e2ee.deviceStatus.enableEncryption": "Turn on encrypted DMs",
  "e2ee.devices.permission": "Encrypted DMs",
  "e2ee.devices.combinedPermissions":
    "Signed Posts and Encrypted DMs (shared grant)",
  "e2ee.devices.revokeCombinedTitle":
    "Revoke access to signed posts and encrypted DMs for {label}?",
  "e2ee.devices.revokeEncryptionTitle":
    "Revoke access to encrypted DMs for {label}?",
  "e2ee.devices.revokeHistory":
    "That device stops receiving encrypted messages. It deletes its saved chat history once it confirms the revocation came from a device of yours it trusts; otherwise the history stays on it until it’s removed there. An encrypted backup can restore the history it contains.",
  "e2ee.deviceStatus.summary":
    "This device: signed posts {proof}; encrypted DMs {encryption}.",
  "e2ee.deviceStatus.expiring": " · expires {time}",
  "e2ee.deviceStatus.expired": "expired",
  "e2ee.deviceStatus.on": "on",
  "e2ee.deviceStatus.off": "off",
  "e2ee.deviceStatus.checking": "checking",
  "e2ee.deviceStatus.unknown": "could not verify",
  "e2ee.deviceStatus.unavailable": "unavailable",
  "e2ee.deviceStatus.elsewhere": "open in another tab",
  "e2ee.deviceStatus.attention": "needs attention",

  // Post-quantum device approval (D258(b)): turning it on, a device waiting
  // for approval, approving a new device, and chat partners' new keys.
  "e2ee.pq.title": "Post-quantum protection",
  "e2ee.pq.pill.on": "On",
  "e2ee.pq.pill.off": "Off",
  "e2ee.pq.pill.waiting": "Waiting for approval",
  "e2ee.pq.card.off":
    "It protects your encrypted chats against future attacks on wallet keys. Turning it on takes your recovery code and one wallet signature.",
  "e2ee.pq.card.on":
    "A new device joins your chats only when one of your devices, or your recovery code, approves it.",
  "e2ee.pq.cutoff":
    "From {date}, until you turn this on, none of your devices can be added to an encrypted chat: the devices you have now stay out of chats created from then on, and new devices can’t join any chat.",
  "e2ee.pq.cutoffPassed":
    "Since {date}, until you turn this on, none of your devices can be added to an encrypted chat: the devices you have stay out of chats created since then, and new devices can’t join any chat.",
  "e2ee.pq.action.turnOn": "Turn on",
  "e2ee.pq.reauthorizing": "Re-authorizing your devices ({done} of {total})",
  "e2ee.pq.signingWaits":
    "This browser can’t sign approvals in the background, so some wait for you. Each takes about 2 seconds, and the page pauses while it signs.",
  "e2ee.pq.action.signNow": "Sign now",
  "e2ee.pq.signing": "Signing approvals. This takes a few seconds.",
  "e2ee.pq.finish.thisDevice":
    "Finish setting up this device: enter this code on another of your devices.",
  "e2ee.pq.finish.other": "Finish setting up {label}: enter the code it shows.",
  "e2ee.pq.ownKey.title": "Check your new security key",
  "e2ee.pq.nudge.title":
    "Protect your chats against future attacks on wallet keys",
  "e2ee.pq.nudge.body":
    "Turn on post-quantum protection. After that, a new device joins your chats only when one of your devices, or your recovery code, approves it.",
  "e2ee.pq.nudge.snoozeUntil": "Remind me on {date}",
  "e2ee.pq.enrol.title": "Turn on post-quantum protection",
  "e2ee.pq.enrol.why.protect":
    "Post-quantum keys protect your encrypted chats against future attacks on wallet keys.",
  "e2ee.pq.enrol.why.approve":
    "After this, a new device joins your chats only when one of your devices, or your recovery code, approves it.",
  "e2ee.pq.enrol.why.backupOff":
    "It needs encrypted backup, so you set that up first and keep its recovery code.",
  "e2ee.pq.enrol.why.backupUnknown":
    "Couldn’t check your encrypted backup. Try again in a moment.",
  "e2ee.pq.enrol.code.title": "Enter your recovery code",
  "e2ee.pq.enrol.code.body":
    "Use the recovery code of your encrypted backup. It stays on this device.",
  "e2ee.pq.enrol.devices.title": "Confirm your devices",
  "e2ee.pq.enrol.devices.body":
    "Keep a device checked only if it’s yours. Unchecked devices are revoked when you finish.",
  "e2ee.pq.enrol.devices.revoking.one":
    "{count} device is revoked when you finish.",
  "e2ee.pq.enrol.devices.revoking.other":
    "{count} devices are revoked when you finish.",
  "e2ee.pq.enrol.devices.confirm": "These are all mine",
  "e2ee.pq.enrol.sign.title": "Sign in your wallet",
  "e2ee.pq.enrol.sign.body":
    "Your wallet asks for one signature to turn on post-quantum protection.",
  "e2ee.pq.enrol.sign.slow":
    "Your wallet hasn’t answered yet. Check it, or cancel and try again.",
  "e2ee.pq.enrol.progress.title": "Re-authorizing your devices",
  "e2ee.pq.enrol.progress.body":
    "Each device takes about 2 seconds. You can close this window; it continues in the background.",
  "e2ee.pq.enrol.done.title": "Post-quantum protection is on",
  "e2ee.pq.enrol.done.body":
    "A new device now joins your chats only when one of your devices, or your recovery code, approves it.",
  "e2ee.pq.enrol.done.keepCode":
    "Keep your recovery code. It approves a new device when you have no other device.",
  "e2ee.pq.enrol.done.revoked.one": "Revoked {count} device.",
  "e2ee.pq.enrol.done.revoked.other": "Revoked {count} devices.",
  "e2ee.pq.enrol.done.partial":
    "Not every step finished. Your devices finish re-authorizing in the background. Check Devices & security for any device you unchecked.",
  "e2ee.pq.enrol.done.refused.one":
    "6529.io refused the approval of {count} device. It joins your chats once one of your devices approves its code.",
  "e2ee.pq.enrol.done.refused.other":
    "6529.io refused the approval of {count} devices. Each joins your chats once one of your devices approves its code.",
  "e2ee.pq.enrol.done.selfRefused":
    "6529.io refused this device’s own approval, so it can’t approve your other devices yet. Approve it with your recovery code.",
  "e2ee.pq.enrol.done.action": "Done",
  "e2ee.pq.waiting.title": "Approve this device",
  "e2ee.pq.waiting.body":
    "This device joins your encrypted chats once one of your other devices approves it.",
  "e2ee.pq.waiting.instruction":
    "Open 6529.io on a device you already have and enter this code.",
  "e2ee.pq.waiting.codeLabel": "Approval code",
  "e2ee.pq.waiting.preparing": "Preparing this device’s code…",
  "e2ee.pq.waiting.prepareWaits":
    "This browser can’t prepare the code in the background. It takes a moment, and the page pauses while it does.",
  "e2ee.pq.waiting.prepare": "Prepare the code",
  "e2ee.pq.waiting.useRecovery": "Use your recovery code instead",
  "e2ee.pq.waiting.recoveryHint":
    "Use the recovery code you had when you turned on post-quantum protection.",
  "e2ee.pq.waiting.approve": "Approve this device",
  "e2ee.pq.waiting.approving":
    "Approving this device. This takes a few seconds.",
  "e2ee.pq.waiting.approved": "This device is approved.",
  "e2ee.pq.pending.title":
    "A new device wants to join your chats: {label}, {platform}, {time}",
  "e2ee.pq.pending.row": "Waiting for approval",
  "e2ee.pq.approve.label": "Code shown on the new device",
  "e2ee.pq.approve.labelFor": "Code shown on {label}",
  "e2ee.pq.approve.submit": "Approve",
  "e2ee.pq.approve.approving": "Approving. This takes a few seconds.",
  "e2ee.pq.approve.done": "Approved {label}.",
  "e2ee.pq.approve.elsewhere":
    "This device can’t approve new devices. Approve it from another of your devices, or with your recovery code on the new device.",
  "e2ee.pq.revoke.notApproved":
    "This device can’t revoke an approved device until it is approved itself.",
  "e2ee.pq.banner.unapproved":
    "Waiting for {name} to approve their new device on one of their other devices.",
  "e2ee.pq.banner.unapprovedSelf":
    "Waiting for you to approve your new device on one of your other devices.",
  "e2ee.pq.banner.replaced": "{name}’s security key changed.",
  "e2ee.pq.banner.late":
    "{name} turned on post-quantum protection after the cutoff.",
  "e2ee.pq.banner.newKey": "{name} has a new security key.",
  "e2ee.pq.banner.lateSelf":
    "You turned on post-quantum protection on another device after the cutoff.",
  "e2ee.pq.banner.replacedSelf": "Your security key changed on another device.",
  "e2ee.pq.banner.acceptHelp": "Accept it only if you have checked with them.",
  "e2ee.pq.banner.acceptHelpSelf": "Accept it only if you made that change.",
  "e2ee.pq.banner.accept": "Accept",
  "e2ee.pq.banner.acceptAria": "Accept the new security key of {name}",
  "e2ee.pq.banner.ignoreAria": "Ignore the new security key of {name}",
  "e2ee.pq.banner.notEnrolled":
    "{name} hasn’t turned on post-quantum protection, so their new device can’t join this chat.",
  "e2ee.pq.banner.notEnrolledSelf":
    "You haven’t turned on post-quantum protection, so your new device can’t join this chat.",
  "e2ee.pq.error.declined":
    "You declined the signature in your wallet. Nothing changed.",
  "e2ee.pq.error.walletCancelled":
    "You cancelled the wallet signature. Nothing changed, even if your wallet answers later.",
  "e2ee.pq.error.badResponse":
    "6529.io’s answer didn’t match what your wallet signed, so this device didn’t accept it.",
  "e2ee.pq.error.keyChanged":
    "This security key changed again. Check the new one before you accept it.",
  "e2ee.pq.error.walletFailed":
    "Your wallet couldn’t sign. Nothing changed. Check your wallet and try again.",
  "e2ee.pq.error.devicesChanged": "Your devices changed. Check the list again.",
  "e2ee.pq.error.alreadyOn":
    "Post-quantum protection is already on for your profile.",
  "e2ee.pq.error.notReady":
    "This device isn’t ready yet. Wait a moment and try again.",
  "e2ee.pq.error.refused": "6529.io refused the request. Try again.",
  "e2ee.pq.error.unavailable":
    "Post-quantum protection isn’t available right now.",
  "e2ee.pq.error.generic":
    "Couldn’t finish. Check your connection and try again.",
  "e2ee.pq.error.noMatch":
    "None of your new devices shows that code. Check it and try again.",
  "e2ee.pq.error.codeFormat":
    "Enter the 12-character code shown on the new device.",
  "e2ee.pq.error.wrongRecoveryCode":
    "That isn’t the recovery code you turned on post-quantum protection with. If you replaced your code since, use the earlier one.",
} as const;
