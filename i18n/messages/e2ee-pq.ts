/**
 * en-US copy for post-quantum device approval in encrypted chats (D258(b)):
 * turning it on, a device waiting for approval, approving a new device, and
 * chat partners' new keys. Only the pages that show them need it, so it
 * stays out of the root dictionary; see `@/i18n/namespaces/e2ee-pq`.
 */
export const E2EE_PQ_MESSAGES = {
  "e2ee.pq.title": "Chat protection",
  "e2ee.pq.keyConflict":
    "The approval key listed for this device doesn’t match the one on it. This device can’t approve other devices. Check your device list on another device you trust.",
  "e2ee.pq.pill.on": "On",
  "e2ee.pq.pill.off": "Off",
  "e2ee.pq.pill.waiting": "Waiting for approval",
  "e2ee.pq.card.off":
    "Start with your recovery code and two signatures from your primary wallet. Another device or wallet must confirm the request after a 48-hour wait.",
  "e2ee.pq.card.on":
    "A new device joins your chats only when one of your devices, or your recovery code, approves it.",
  "e2ee.pq.cutoff":
    "From {date}, until you turn this on, none of your devices can be added to an encrypted chat: the devices you have now stay out of chats created from then on, and new devices can’t join any chat.",
  "e2ee.pq.cutoffPassed":
    "Since {date}, until you turn this on, none of your devices can be added to an encrypted chat: the devices you have stay out of chats created since then, and new devices can’t join any chat.",
  "e2ee.pq.action.turnOn": "Request protection",
  "e2ee.pq.reauthorizing": "Approving your devices ({done} of {total})",
  "e2ee.pq.signingWaits":
    "This browser can’t sign approvals in the background, so some wait for you. Each takes about 2 seconds, and the page pauses while it signs.",
  "e2ee.pq.action.signNow": "Sign now",
  "e2ee.pq.signing": "Signing approvals. This takes a few seconds.",
  "e2ee.pq.finish.thisDevice":
    "Finish setting up this device: enter this code on another of your devices.",
  "e2ee.pq.finish.other": "Finish setting up {label}: enter the code it shows.",
  "e2ee.pq.ownKey.title": "Check your post-quantum protection",
  "e2ee.pq.nudge.title": "Choose which devices can join your encrypted chats",
  "e2ee.pq.nudge.body":
    "Request chat protection so a wallet signature alone can’t add a device. You’ll need a different device or wallet to confirm after 48 hours.",
  "e2ee.pq.nudge.snoozeUntil": "Remind me on {date}",
  "e2ee.pq.enrol.title": "Request chat protection",
  "e2ee.pq.enrol.why.protect":
    "Even if someone can forge your wallet signature, that alone won’t let them add a device to your encrypted chats.",
  "e2ee.pq.enrol.why.approve":
    "Your primary wallet signs twice. A different device or wallet signs for the notice, then confirms the request at least 48 hours later. Nothing turns on automatically.",
  "e2ee.pq.enrol.why.backupOff":
    "It needs encrypted backup, so you set that up first and keep its recovery code.",
  "e2ee.pq.enrol.why.backupUnknown":
    "Couldn’t check your encrypted backup. Try again in a moment.",
  "e2ee.pq.enrol.code.title": "Enter your recovery code",
  "e2ee.pq.enrol.code.body":
    "Use the recovery code of your encrypted backup. It stays on this device.",
  "e2ee.pq.enrol.devices.title": "Confirm your devices",
  "e2ee.pq.enrol.devices.body":
    "Check only devices you recognize. This request won’t approve or remove any devices.",
  "e2ee.pq.enrol.devices.review": "Review updated list",
  "e2ee.pq.enrol.devices.confirm": "Sign request in wallet",
  "e2ee.pq.enrol.devices.tooMany": "Choose up to 10 devices for this request.",
  "e2ee.pq.enrol.sign.title": "Sign the request in your wallet",
  "e2ee.pq.enrol.sign.body":
    "First sign the proposed keys. Then sign the request for this device. Neither signature turns on protection.",
  "e2ee.pq.enrol.sign.slow":
    "Your wallet hasn’t answered yet. Check it, or cancel and try again.",
  "browserConnector.wallet.schema.pqFirstRequest":
    "Request chat protection for identity {profile}. This starts a review.",
  "browserConnector.wallet.schema.pqFirstAcknowledge":
    "Sign for the chat protection notice for identity {profile}. This starts the 48-hour wait.",
  "browserConnector.wallet.schema.pqFirstConfirm":
    "Confirm the request to turn on chat protection for identity {profile}.",
  "browserConnector.wallet.schema.pqFirstCancel":
    "Cancel the chat protection request for identity {profile}.",
  "e2ee.pq.first.beforeWallet":
    "You're approving the keys this device uses for encrypted chats. They're designed to protect your messages against future quantum computers. After this, a new device can join your chats only when one of your devices or your recovery code approves it. Only approve a device you recognize.",
  "e2ee.pq.first.history":
    "Your primary wallet must stay the same for 48 hours before you make a request. Your other device must have been registered for at least 48 hours. To use another wallet, we need to verify that the wallets linked to your identity stayed the same for at least 48 hours. Try again once that's true.",
  "e2ee.pq.first.contract":
    "A contract wallet can cancel a request, but it can't acknowledge or confirm one. If your primary wallet is a contract wallet, use another device.",
  "e2ee.pq.first.noProof":
    "You need another device or wallet you already used with this identity to confirm it's you. We can't turn on chat protection yet. Your existing chats stay as they are.",
  "e2ee.pq.first.waiting":
    "Check your other devices for a notice. After 48 hours, confirm this request from a different device or wallet you already used. If you didn't ask for this, cancel the request.",
  "e2ee.pq.first.noDelivery":
    "We couldn't deliver the security notice. Nothing has changed.",
  "e2ee.pq.first.primary":
    "Connect your primary wallet {wallet} to request protection.",
  "e2ee.pq.first.secondWallet":
    "You started this request on this device. You're reviewing it here with a different wallet. Only sign if you recognize the request.",
  "e2ee.pq.first.secondWalletChecked":
    "I started this request and want to review it with this wallet.",
  "e2ee.pq.first.secondWalletChanged":
    "This request changed. Refresh it and review the details again.",
  "e2ee.pq.first.startedHere":
    "You started this request on this device. Use the code shown here to check the code on your other device.",
  "e2ee.pq.first.startedElsewhere": "This request came from another device.",
  "e2ee.pq.first.added": "Added {date}",
  "e2ee.pq.first.unknownDevice":
    "The requesting device isn't in your device list.",
  "e2ee.pq.first.mismatch":
    "This isn't the request you started on this device. Cancel it.",
  "e2ee.pq.first.unverified":
    "This device can't verify where this request started. If you didn't start it, cancel it.",
  "e2ee.pq.first.declined":
    "You declined the signature in your wallet. Nothing changed. Refresh the request to try again.",
  "e2ee.pq.first.requestUsed":
    "This request has already been used. Check chat protection in Devices & security.",
  "e2ee.pq.first.title": "Chat protection request",
  "e2ee.pq.first.comparison": "Comparison code",
  "e2ee.pq.first.details": "Details",
  "e2ee.pq.first.requestLimit":
    "You can make one chat protection request every 24 hours and up to three in 30 days. Wait until both limits allow another request.",
  "e2ee.pq.first.primaryRecent":
    "We need 48 hours of verified history with the same primary wallet before you can request chat protection.",
  "e2ee.pq.first.primaryRequired":
    "Connect your primary wallet to request chat protection.",
  "e2ee.pq.first.requestPending":
    "A chat protection request is already open. If you didn't start it, cancel it.",
  "e2ee.pq.first.requestChanged":
    "This request changed. Refresh it and compare the codes again.",
  "e2ee.pq.first.tooLate":
    "This request expires too soon for the 48-hour wait. Cancel it or let it expire before making a new request.",
  "e2ee.pq.first.notReady":
    "You can confirm 48 hours after signing for the notice. Refresh the request after the wait.",
  "e2ee.pq.first.rateLimited":
    "Too many attempts. Wait a while before trying again.",
  "e2ee.pq.first.pending": "Waiting for a signed receipt",
  "e2ee.pq.first.received": "Notice received",
  "e2ee.pq.first.ready": "Ready for confirmation",
  "e2ee.pq.first.receiptHelp":
    "Sign for the notice only if you made this request. This starts the 48-hour wait. It doesn’t turn on protection.",
  "e2ee.pq.first.eligibility":
    "Use another device registered at least 48 hours before the request, or another wallet whose links to this identity stayed the same for at least 48 hours before the request. Signing in again with the same wallet doesn't count.",
  "e2ee.pq.first.receivedHelp":
    "The 48-hour wait starts when you sign for the notice. Use the same device or wallet to confirm after the wait. Protection stays off until you confirm.",
  "e2ee.pq.first.review":
    "Compare all 12 digits with the code on the device that started this request. If they differ, cancel the request.",
  "e2ee.pq.first.checked": "I made this request and both codes match.",
  "e2ee.pq.first.cancelled": "Request cancelled. Chat protection is still off.",
  "e2ee.pq.first.expired": "Request expired. Start a new request to try again.",
  "e2ee.pq.first.frozen":
    "This request is frozen. Review your wallets and backup before starting a new request.",
  "e2ee.pq.first.checking":
    "Checking whether chat protection is on. Refresh to check again.",
  "e2ee.pq.first.paused":
    "New approvals are paused. You can still cancel this request.",
  "e2ee.pq.first.failed":
    "Couldn’t verify the result. Refresh the request before trying again.",
  "e2ee.pq.first.refresh": "Refresh request",
  "e2ee.pq.first.ackDevice": "Sign for notice on this device",
  "e2ee.pq.first.ackWallet": "Sign for notice with this wallet",
  "e2ee.pq.first.confirmDevice": "Confirm on this device",
  "e2ee.pq.first.confirmWallet": "Confirm with this wallet",
  "e2ee.pq.first.cancelDevice": "Cancel request on this device",
  "e2ee.pq.first.cancelWallet": "Cancel request with this wallet",
  "e2ee.pq.first.identity": "Identity",
  "e2ee.pq.first.request": "Request ID",
  "e2ee.pq.first.device": "Requesting device",
  "e2ee.pq.first.wallet": "Primary wallet",
  "e2ee.pq.first.root": "Protection key fingerprint",
  "e2ee.pq.first.backup": "Backup ID",
  "e2ee.pq.first.receipt": "Receipt signed by",
  "e2ee.pq.first.created": "Requested",
  "e2ee.pq.first.expires": "Expires",
  "e2ee.pq.first.confirmAfter": "Earliest confirmation",
  "e2ee.pq.first.yourWallet": "Connected wallet",
  "e2ee.pq.first.yourDevice": "This device",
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
  "e2ee.pq.banner.replaced": "{name}’s post-quantum protection changed.",
  "e2ee.pq.banner.late":
    "{name} turned on post-quantum protection after the cutoff.",
  "e2ee.pq.banner.newKey":
    "This device is checking a change to {name}’s post-quantum protection.",
  "e2ee.pq.banner.lateSelf":
    "You turned on post-quantum protection on another device after the cutoff.",
  "e2ee.pq.banner.replacedSelf":
    "Your post-quantum protection changed on another device.",
  "e2ee.pq.banner.newWallet":
    "{name} turned on post-quantum protection with a wallet this device hasn’t seen for them.",
  "e2ee.pq.banner.newWalletSelf":
    "Post-quantum protection was turned on with a wallet this device doesn’t know as yours.",
  "e2ee.pq.banner.acceptHelp":
    "Ask {name} in person or in another app if they made this change to their post-quantum protection. Accept only if they did.",
  "e2ee.pq.banner.acceptHelpSelf": "Accept it only if you made that change.",
  "e2ee.pq.banner.accept": "Accept",
  "e2ee.pq.banner.keyActionFailed":
    "Couldn’t update post-quantum protection. Try again.",
  "e2ee.pq.banner.acceptAria":
    "Accept the change to {name}’s post-quantum protection",
  "e2ee.pq.banner.ignoreAria":
    "Ignore the change to {name}’s post-quantum protection",
  "e2ee.pq.banner.notEnrolled":
    "{name}’s new device can’t join this chat. Ask them to turn on post-quantum protection in Devices & security.",
  "e2ee.pq.banner.notEnrolledSelf":
    "Your new device can’t join this chat yet. Turn on post-quantum protection in Devices & security when it’s available.",
  "e2ee.pq.error.declined":
    "You declined the signature in your wallet. Nothing changed.",
  "e2ee.pq.error.walletCancelled":
    "You cancelled the wallet signature. Nothing changed, even if your wallet answers later.",
  "e2ee.pq.error.badResponse":
    "6529.io’s answer didn’t match what your wallet signed, so this device didn’t accept it.",
  "e2ee.pq.error.keyChanged":
    "Post-quantum protection changed again. Check the latest change before you accept it.",
  "e2ee.pq.error.walletFailed":
    "Your wallet couldn’t sign. Nothing changed. Check your wallet and try again.",
  "e2ee.pq.error.devicesChanged": "Your devices changed. Check the list again.",
  "e2ee.pq.error.backupChanged":
    "Your encrypted backup changed. Enter the current recovery code.",
  "e2ee.pq.error.alreadyOn": "Chat protection is already on for your identity.",
  "e2ee.pq.error.notReady":
    "This device isn’t ready yet. Wait a moment and try again.",
  "e2ee.pq.error.otherWallet":
    "Connect {wallet}, the wallet this device was set up with, then try again.",
  "e2ee.pq.error.refused": "6529.io refused the request. Try again.",
  "e2ee.pq.error.unavailableNow":
    "Turning this on isn't available right now. Try again later.",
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
