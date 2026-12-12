/**
 * en-US copy for post-quantum device approval in encrypted chats (D258(b)):
 * turning it on, a device waiting for approval, approving a new device, and
 * chat partners' new keys. Only the pages that show them need it, so it
 * stays out of the root dictionary; see `@/i18n/namespaces/e2ee-pq`.
 */
export const E2EE_PQ_MESSAGES = {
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
  "e2ee.pq.enrol.devices.tooMany":
    "Keep at most 10 devices. Uncheck the ones you don’t use; they’re revoked.",
  "e2ee.pq.enrol.sign.title": "Sign in your wallet",
  "e2ee.pq.enrol.sign.body":
    "Your wallet asks for one signature to turn on post-quantum protection.",
  "e2ee.pq.enrol.sign.slow":
    "Your wallet hasn’t answered yet. Check it, or cancel and try again.",
  "e2ee.pq.enrol.progress.title": "Re-authorizing your devices",
  "e2ee.pq.enrol.progress.body":
    "Each device takes about 2 seconds. You can close this; the rest finishes in the background.",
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
  "e2ee.pq.pending.title":
    "A new device wants to join your chats: {label}, {platform}, {time}",
  "e2ee.pq.pending.row": "Waiting for approval",
  "e2ee.pq.approve.labelFor": "Code shown on {label}",
  "e2ee.pq.approve.submit": "Approve",
  "e2ee.pq.approve.approving": "Approving. This takes a few seconds.",
  "e2ee.pq.approve.done": "Approved {label}.",
  "e2ee.pq.approve.elsewhere":
    "This device can’t approve new devices. Approve it from another of your devices, or with your recovery code on the new device.",
  "e2ee.pq.revoke.notApproved":
    "This device can’t revoke an approved device until it is approved itself.",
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
  "e2ee.pq.banner.newWallet":
    "{name} turned on post-quantum protection with a wallet this device hasn’t seen for them.",
  "e2ee.pq.banner.newWalletSelf":
    "Post-quantum protection was turned on with a wallet this device doesn’t know as yours.",
  "e2ee.pq.banner.acceptHelp": "Accept it only if you have checked with them.",
  "e2ee.pq.banner.acceptHelpSelf": "Accept it only if you made that change.",
  "e2ee.pq.banner.accept": "Accept",
  "e2ee.pq.banner.keyActionFailed":
    "Couldn’t update the security key. Try again.",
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
  "e2ee.pq.error.backupChanged":
    "Your encrypted backup changed. Enter the current recovery code.",
  "e2ee.pq.error.alreadyOn":
    "Post-quantum protection is already on for your profile.",
  "e2ee.pq.error.notReady":
    "This device isn’t ready yet. Wait a moment and try again.",
  "e2ee.pq.error.otherWallet":
    "Connect {wallet}, the wallet this device was set up with, then try again.",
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
