# Frontend I18n Fallback Debt

Status verified against current source on 2026-08-11.

These records remain active because the corresponding surfaces still use the
source locale, `DEFAULT_LOCALE`, hardcoded English copy, or source-locale
fallback dictionaries.

| Record                                                              | Current source evidence                                                                                                       |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [About contents/navigation](about-contents-navigation.md)           | The About route, contents dropdown, Tech reports, and wallet-auth page still resolve with `DEFAULT_LOCALE`                    |
| [About The Memes](about-memes.md)                                   | `AboutMemes` still resolves `about.memes.*` through `DEFAULT_LOCALE`                                                          |
| [About Cookie Policy](about-cookie-policy.md) | Table labels, the RUM rows and the RUM sampling and consent paragraph use `about.cookiePolicy.*` messages with `en-US` fallback; the rest of the page is hard-coded English |
| [About minting](about-minting.md)                                   | `AboutMinting` still uses `DEFAULT_LOCALE`, with canonical body copy remaining in source-locale English                       |
| [Artist artwork alerts](artist-artwork-alerts.md) | Profile menu states, feedback, notification rows and filter copy fall back to `en-US` outside the source locale |
| [Content moderation](content-moderation.md)                         | Moderation actions, tombstones, preferences, queue, and composer feedback currently fall back to the reviewed `en-US` messages |
| [Public contract review](public-contract-review.md)                 | The shell, feedback composer, ledger, and immutable editorial snapshots currently use the source-locale fallback              |
| [TDH explained and verified](tdh-explained-and-verified.md) | The TDH sub-pages render with `DEFAULT_LOCALE`; the six new `network.tdh.*` namespaces have `en-US` source text only |
| [Network reference pages](network-reference-pages.md)               | Prenodes and xTDH remain English in source; Definitions and Historic Boosts messages fall back to `en-US` outside the source  |
| [Listings and Offers](listings-and-offers.md)                       | Card price messages fall back to `en-US`; API explanatory notes currently have no localized identifiers                      |
| [Museum Open Museum and source contribution](museum-open-source.md) | Museum source/contribution and transition interface messages currently resolve through the reviewed `en-US` fallback          |
| [Museum data architecture](museum-data-architecture.md)             | The data-architecture reading room and profile interface currently resolve through the reviewed `en-US` fallback              |
| [Share and connect controls](share-connect-controls.md)             | Page-sharing, social-action, device-connection, and account-menu messages currently fall back to `en-US` outside the source locale |
| [Sidebar navigation](sidebar-navigation.md)                         | `useSidebarSections` still resolves shared navigation through `DEFAULT_LOCALE` and retains residual hardcoded labels          |
| [Desktop notifications inbox](notifications-inbox.md) | The desktop inbox's `notifications.inbox.*` controls, states, and summaries use `en-US` fallback outside the source locale |
| [Wallet and profile setup controls](wallet-profile-setup-controls.md) | App-wallet dialogs, profile-setup gates, and app-sidebar feedback remain source-locale English                               |
| [Wave competition badges](wave-competition-badges.md)               | The source locale contains `waves.competitionBadges.*`; supported locale dictionaries still rely on fallback for this surface |
| [Wave navigation](wave-navigation.md) | About and Configuration use locale dictionaries with source-locale fallback; other desktop section labels retain existing English copy |
| [Wave rules](wave-rules.md)                                         | Wave rule creation/rendering still includes direct English strings and non-localized formatting                               |
| [Wave submission access](wave-submission-access.md) | Submission-access details and organizer audience summaries use browser-locale messages with `en-US` fallback |
| [Wave compact phase status](wave-compact-phase-status.md) | Submission/voting statuses use browser-locale messages with `en-US` fallback and localized dates/countdowns |
| [Public wave sign-in](public-wave-sign-in.md) | New sign-in copy falls back to `en-US`; existing composer restriction messages remain English |
| [EMMA entry and help](emma-entry-help.md) | EMMA entry, help, and plans header use source-locale copy with complete English fallback |
| [Direct-message admission](direct-message-admission.md) | The Preferences group option, its controls, and new-DM refusal notices exist only in `en-US` and fall back to it in other locales |
| [Legacy-browser update notice](legacy-browser-notice.md) | The pre-hydration update notice uses `DEFAULT_LOCALE`, matching the server-rendered document language |
| [Decisions rename: English-only copy](decisions-rename-english-copy.md) | Wave-rules result rows and Memes voting FAQ phases still render hard-coded English |
| [6529 Apps page](apps-page.md) | `AppsPage` and its download components resolve their `apps.*` copy, which exists only in `en-US`, with `DEFAULT_LOCALE` |
| [6529 Desktop download pages](desktop-download-page.md) | `/desktop/*` and the download route's bodies resolve the `desktop-download` namespace, which exists only in `en-US`, with `DEFAULT_LOCALE` |
| [Memes submission source address](memes-drop-source-address.md) | `drop.sourceAddress.*` exists only in `en-US`; other locales fall back to it |
| [Moved-wave entry actions](moved-wave-entry-actions.md) | The entry page's write-check refusals, entry-edit refusal and the delete/withdrawal dialog, menu and toasts exist only in `en-US` and fall back to it |
| [Moved-wave settings](moved-wave-settings.md) | A moved wave's settings note, toasts and refusals exist only in `en-US` and fall back to it; a few shared 6529 Network messages stay English |
| [6529 Approvals page](approvals-page.md) | `/network/approvals` resolves the `approvals` namespace, which exists only in `en-US`, with `DEFAULT_LOCALE` |
| [Create a wave or subwave](wave-create.md) | The form uses English fallback messages. Some checks and network errors return English text directly. |
| [Wave result count](wave-result-count.md) | The count of a decision's result, its dialog, its refusals and its wait line exist only in `en-US` and fall back to it |

Remove a debt record only in the same change that completes its remediation and
verifies the supported locale and accessible-name behavior described by the
record.
