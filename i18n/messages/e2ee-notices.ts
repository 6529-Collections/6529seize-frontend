/** Chat notices and their accessible actions load with the chat view. */
export const E2EE_NOTICE_MESSAGES = {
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
  "e2ee.notice.securityKeysEnrolled":
    "{name} turned on post-quantum protection",
  "e2ee.notice.securityKeysEnrolledYou":
    "You turned on post-quantum protection",
  "e2ee.notice.securityKeysReplaced":
    "{name}’s post-quantum protection changed. Ask {name} in person or in another app if they set it up again. Accept only if they did.",
  "e2ee.notice.securityKeysReplacedYou":
    "Your post-quantum protection changed. Accept only if you set it up again on another device.",
  "e2ee.notice.verify": "Verify",
  "e2ee.notice.verifyLabel": "Verify this chat’s safety code",
  "e2ee.notice.renamed": "{actor} renamed the chat to “{name}”",
  "e2ee.notice.renamedNoName": "{actor} renamed the chat",
  "e2ee.notice.adminsChanged": "{actor} changed the admins",
  "e2ee.notice.safetyCodeChanged": "The safety code changed",
} as const;
