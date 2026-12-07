# Sign In to 6529 Desktop

Parent: [Desktop index](README.md)

## Overview

6529 Desktop cannot use browser extensions such as MetaMask or Rabby
directly. When you choose **Connect wallet** in the app, the **Connect a
wallet** dialog offers two ways in:

- **Use a browser wallet**: the app opens a sign-in page in your default
  web browser. Connect your wallet there and sign the sign-in message, which
  costs nothing, then return to 6529 Desktop. The app waits two minutes.
- **Scan with a phone wallet**: WalletConnect. Scan the QR code with the
  wallet app on your phone.

6529 Desktop does not offer the seed wallets of 6529 Desktop Classic.

## Wallet in Another Browser

The browser sign-in opens in your default browser. 6529 Desktop 0.1.0-rc.6
and later can give you its link for another browser, such as Chrome,
Firefox or Brave, where your wallet extension is:

1. Choose **Use a browser wallet**. While the dialog says
   **Finish signing in in your browser**, it shows **Copy link for another
   browser** above **Cancel**.
2. Choose **Copy link for another browser**. The dialog says **Link
   copied** under the choices. If the app could not use the clipboard, it
   says so and asks you to copy the address from the browser that opened.
3. Paste the link into the browser with your wallet and sign in there.

The link is the same page the default browser opened. It works only for
the sign-in that is waiting, once, and only until the two minutes end.
Copying it does not restart the wait. **Cancel** stops waiting; start again
for a new link.

In earlier versions, copy the address from the browser that opened instead:
it is the same link.

## Saved Sign-ins

6529 Desktop keeps your sign-ins in your operating system's credential
store. If it cannot open them at start, it says **Your saved identities
could not be opened**: you can browse signed out, or choose **Restart to
restore identities** and allow access to the system keychain. If it cannot
save them, it says **Could not save your identities** and offers **Retry**.
Versions before 0.1.0-rc.6 say "profiles" in these notices.

## Localization fallback debt

| Field                     | Current exception                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Route or component        | `DesktopConnectDialog`, `DesktopProfileStorageGate`                                                                              |
| Untranslated surface      | `desktopConnect.*` and `desktop.profiles.*` copy                                                                                 |
| Current fallback behavior | The copy exists only in the `en-US` source dictionary; other locales fall back to `en-US`                                        |
| User impact               | 6529 Desktop users with another locale see the sign-in dialog and saved sign-in notices in English                               |
| Owner or follow-up        | Frontend localization maintainers, in the progressive i18n workstream                                                            |
| Expected remediation path | Add `en-GB`, `fr-FR`, `es-ES` and `de-DE` entries for these keys in the progressive i18n workstream; until then `en-US` is shown |

## Related Areas

- [Sign with your browser wallet](feature-browser-wallet-signing.md)
- [6529 Desktop download page](../desktop-download-page.md)
