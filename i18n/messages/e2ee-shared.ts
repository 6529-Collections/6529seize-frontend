/** Encrypted message copy that code on every page uses. */
export const E2EE_SHARED_MESSAGES = {
  "e2ee.action.cancel": "Cancel",
  "e2ee.action.close": "Close",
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
  "e2ee.upgrade.title": "Upgrade encrypted messages",

  "e2ee.deviceLimit.title": "Too many devices",
  "e2ee.new.eligibility.POLICY": "Doesn’t accept messages from you",
  "e2ee.new.eligibility.POLICY.peopleIFollowOnly":
    "Only accepts messages from people they follow",
  "e2ee.new.eligibility.POLICY.groupMembersOnly":
    "Only accepts messages from members of a group they chose",
  "e2ee.new.eligibility.BLOCKED": "You blocked them. Unblock to message.",
  "e2ee.new.eligibility.NO_DEVICES": "Hasn’t turned on encrypted messages yet",
  "e2ee.superseded.announce":
    "This conversation moved to stronger encryption and is now read-only.",
  "e2ee.composer.unavailable": "You can’t send messages in this chat.",

  "e2ee.composer.attachmentsUnavailable":
    "Attachments aren’t available in encrypted chats yet.",
  "e2ee.backupLine.label": "Encrypted backup: {status}",
  "e2ee.backupLine.elsewhere": "not restored here",
  "e2ee.backupLine.notApplicable": "N/A",
  "e2ee.deviceStatus.proofLine": "Signed Posts: {status}",
  "e2ee.deviceStatus.encryptionLine": "Encrypted DMs: {status}",
  "e2ee.deviceStatus.enableBoth": "Turn on signed posts and encrypted DMs",
  "e2ee.deviceStatus.enableProof": "Turn on signed posts",
  "e2ee.deviceStatus.enableEncryption": "Turn on encrypted DMs",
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
} as const;
