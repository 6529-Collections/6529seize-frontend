# Navigation Entry and Switching Flow

## Overview

This flow covers how users switch routes across web sidebar navigation, small-
screen overlay menus, and app-shell controls (bottom tabs, sidebar drawer, and
context-aware `Back`).

## Choose a display language

1. Open `Language` just above your profile or `Connect Wallet` at the bottom
   of the sidebar. Look for a flag or globe with `Beta` underneath. The expanded
   sidebar also shows the current language. In a mobile browser, open the
   menu from the header first. The native app drawer does not have this control.
2. Choose a language by its native name beside the flag or globe.
   `Automatic` comes first. The list sorts names alphabetically within
   each writing system. A thin line marks the change from one writing system
   to the next. Changing languages moves the checkmark and keeps the list in
   the same order.

With a keyboard, tab to `Language` and press Enter. Use the arrow keys to
move through the list and Enter to select. Escape closes the list and
returns focus to the button.

Your choice normally carries over to your next visit in this browser.
If the browser can’t save your choice, it applies only in this tab. The
selector shows no warning. After a reload, the site uses the last saved
choice it can read or returns to automatic matching.

In languages other than English, select the translation icon at the top
of the sidebar or mobile header to read the beta notice. Before signing,
voting or sending funds, check the details in English. The notice lets you
switch to US English. Press Escape to close it without changing languages.

Choose `Automatic (browser language)` to follow your browser preferences.
The site uses the first supported match, or US English if none match.

The list has 76 languages and regional variants plus `Automatic`.
Look for Euskara for Basque, Lietuvių for Lithuanian, Cymraeg for Welsh or Norsk bokmål for Norwegian Bokmål.
The sidebar moves to the right when you choose Arabic (العربية),
Hebrew (עברית), Persian (فارسی) or Urdu (اردو).

The choices below are grouped by their English names.

- **A–D**. Afrikaans, Albanian, Arabic, Armenian, Assamese, Azerbaijani, Basque, Bengali,
  Bosnian, Bulgarian, Burmese, Catalan, Chinese (Simplified), Chinese
  (Traditional), Croatian, Czech, Danish and Dutch.
- **E–K**. English (UK), English (US), Estonian, Filipino, Finnish, French,
  Galician, Georgian, German, Greek, Gujarati, Hebrew, Hindi, Hungarian, Icelandic,
  Indonesian, Italian, Japanese, Javanese, Kannada, Kazakh, Korean and Kyrgyz.
- **L–R**. Lao, Latvian, Lithuanian, Macedonian, Malay, Malayalam, Maltese, Marathi,
  Mongolian (Cyrillic), Nepali, Norwegian Bokmål, Odia, Persian, Polish, Portuguese
  (Brazil), Punjabi, Romanian and Russian.
- **S–Z**. Serbian (Cyrillic), Sinhala, Slovak, Slovenian, Spanish, Swahili,
  Swedish, Tamil, Telugu, Thai, Turkish, Ukrainian, Urdu, Uzbek, Vietnamese, Welsh
  and Zulu.

On the Terms of Service, privacy, cookie, copyright, license and dispute
resolution pages, the original text opens in English. If you use another
language and a translation is available, choose `Read translation` below
the heading. Choose `View English original` to switch back. This changes
only the document you are reading. It leaves your site language in place.

On pages that support a language choice in the URL, `locale` accepts
`en-US`, `en-GB`, `fr-FR`, `es-ES` and `de-DE`. These values take priority
for the controls they apply to. For example, if you choose Japanese and
open an artwork page with `?locale=fr-FR`, the
[artwork sharing dialog](../media/nft/feature-artwork-sharing.md) uses French
and header search uses Japanese.

The web sidebar and the About and Tools indexes use your display language
where translations exist. A link can open an article in English even when
the link label appears in your preferred language.

The Network Museum (`/museum/network`) uses your display language for
navigation, search and translated guide text. Artwork titles and original
records keep their published wording.

Some pages start in English while translations load. If loading fails, the
previous language or US English can stay on screen. Some labels, articles and
error messages use English even after loading. Changing the display language
leaves posts, names, filenames and artwork unchanged.

## Skip navigation with a keyboard

On desktop and small-screen web pages with site navigation, press `Tab` from
the start of the page to reveal `Skip to main content`. Press `Enter` to
focus the main area without changing the address or losing a link to a
section. Press `Tab` again to continue through the content. The native app and
standalone views use separate layouts.

## Location in the Site

- Desktop web: fixed left sidebar with the 6529 logo home link, direct rows,
  and expandable groups.
- Narrow desktop web: collapsed icon rail with flyout submenus.
- Small-screen web: header menu opens the same sidebar as an overlay.
- App layout: bottom tabs for primary sections plus header menu/avatar drawer
  for secondary routes.

## Entry Points

- Web sidebar primary concepts (`NFTs`, `Museum`, `Waves`, `DMs`, `Join 6529` (or `Validator` for members),
  `About`) plus gated `Drop Forge` when available and connected utility rows
  such as `Notifications`.
- Small-screen header menu button (opens the sidebar in overlay mode).
- App bottom navigation tabs (`Discovery`, `Waves`, `Messages`, `Home`,
  `Network`, `Collections`, `Notifications`).
- App header menu/avatar button for drawer routes and account actions (when
  `Back` is not active).
- Search entry points: sidebar `Search`, app header search button, `⌘K` on
  mounted search triggers, and `Ctrl+K` on desktop sidebar.
- App header `Back` in create routes, active wave/message contexts, and
  profiles with history.

## User Journey

1. Open a route and use the active shell for your layout: web sidebar, web
   overlay sidebar, or app shell.
2. Switch primary sections:
   - web: direct sidebar rows
   - app: fixed bottom tabs
3. Open secondary destinations:
   - web: use lower `Search` and `Share` controls, connected
     `Notifications` and account controls, expanded sidebar groups, or search
   - app: open sidebar drawer for grouped routes and account actions, or use
     the connected profile avatar shortcut in the drawer header
4. Confirm route change via active states and unread indicators.
5. In app wave/message threads:
   - tap `Waves` or `Messages` once to return to section root
   - tap again from root to reopen last visited thread (when cached)

## Common Scenarios

- Desktop web metrics jump: open `About` -> `Network & Reputation`, then move
  between `Network Health`, `Network Definitions`, `Levels`, and
  `Network TDH Stats`.
- Collapsed desktop rail: open a flyout submenu and pick a nested route without
  expanding the rail.
- Wave discovery jump: on web/sidebar, open `/waves` with the `Waves` row, then
  use the `Discover Waves` link in the Waves panel header or search; in the app
  bottom bar, tap `Discovery`.
- Desktop web notifications jump: use the lower connected-only `Notifications`
  row near the account area.
- Drop Forge jump: use the standalone `Drop Forge` row after `About` when the
  connected wallet has landing access.
- Small-screen web: open overlay menu, pick a route, and continue after
  auto-close on navigation.
- Membership jump: newcomers use `Join 6529` for `/join-6529`; signed-in
  members with a profile use `Validator` for `/validator` in the same slot.
- Museum jump: use the direct `Museum` row after `NFTs` to open
  `/museum/network` in web and app sidebars.
- Desktop web share: use the standalone lower `Share` row on a supported route,
  whether connected or disconnected.
- Mobile page share: use the header Share action on a supported small-screen
  web or native-app route.
- App secondary route jump: open app drawer and choose grouped `About` routes
  for network/reference/tool destinations.
- App profile jump from the drawer: open app drawer and tap the connected
  profile avatar to route into your own profile.
- Site-wide search jump: type at least 3 characters, then open a
  page/profile/NFT/wave result.
- In-wave search jump: switch to `In this Wave`, type at least 2 characters,
  then jump to a matching message.

## Touch Navigation in the Native App

- In an open wave or direct message, drag right across ordinary conversation
  content to return to its list. The view follows your finger. Reverse below the
  gesture threshold before releasing to cancel. A slow, short drag also stays
  in the conversation. A slow drag must pass about half the screen width;
  a quick flick can complete the return from a shorter distance.
- The destination list stays underneath with its header, bottom navigation and
  reading position. Opening slides the conversation in from the right. Back
  slides the full conversation, including its header, away while the list moves
  into place. Swipe release, the visible Back button and Android system Back
  share this motion. A new touch can catch a moving page. Reduced Motion uses
  a short fade without sliding or dimming.
- In the iPhone app, a rightward swipe starting within 32px of the left edge
  takes Back priority on every tab, including over buttons, links, inputs,
  voting sliders and horizontally scrolling rows. It returns to the same
  destination as the visible Back control. Sheets and editors keep their own
  Back and unfinished-draft guards.
- A brief diagonal start can turn into a horizontal swipe. Once vertical
  scrolling has started, that touch stays with scrolling; lift your finger
  before starting a swipe back.
- Encrypted conversations support the same rightward return to the encrypted
  messages list. The visible Back control remains available.
- In Profile Waves Feed, swipe right to return to Waves. Open a feed post to
  enter its chat; a right swipe or the visible Back button then returns to the
  feed at the same reading position. A chat opened directly still returns to
  Waves.
- Away from the channel's left-edge zone, inputs, links, buttons, voting
  sliders, media controls, selected text and horizontal carousels keep their
  own interactions. Vertical scrolling and multi-touch do not trigger channel
  navigation. Direct messages and browser navigation retain their existing
  edge behavior. Android keeps its system edge gesture; in-app right drags start
  within conversation content. Mobile web keeps the browser's edge gesture.
- Android system Back first dismisses an open keyboard, then the topmost
  dismissible sheet, menu or dialog. A reaction picker returns to its action
  sheet before the sheet closes. Single-drop details close before the wave;
  a chat opened from Profile Waves Feed returns to the Feed. Other waves return
  to Waves, and direct messages return to Messages.
- Deeper pages return through app history or to an in-app destination. Only
  a main-section root with no earlier app destination can minimize the app.
  A dialog awaiting a required decision keeps its visible actions and does not
  let Back navigate the page underneath it.
- Reduced motion removes the added settling animation. Desktop mouse and
  trackpad navigation keep their existing behavior.

## Edge Cases

- App top-left control switches between menu/avatar and `Back`; when `Back` is
  shown, sidebar drawer entry is not available.
- `Waves` is one-click from the web sidebar. `Discover Waves` is secondary in
  the Waves experience and searchable, while the app bottom bar keeps a
  dedicated `Discovery` tab for `/discover`.
- `Museum` is one-click from both sidebar variants and has no dedicated app
  bottom-navigation tab.
- The app-drawer profile avatar is connected-only and resolves handle-first
  profile routing with wallet fallback.
- In the app drawer header, only the connected profile avatar is a profile
  shortcut; handle/wallet text and level badge are informational.
- Web sidebar and search-page catalogs can vary by runtime constraints:
  the iOS app hides subscription-related entries, and `App Wallets` appears only
  when app-wallet support is enabled. `About` keeps network/reference routes in
  `Network & Reputation`, wallet/delegation routes in `Safe Collecting`,
  and open-data/tool routes in `Data & Developer Tools`. `Drop Forge` appears
  only when the connected wallet can access `/drop-forge`.
- The sidebar `Share` row is desktop-web-only and remains standalone whether
  connected or disconnected. Supported small-screen web and native-app routes
  expose page sharing from the header instead.
- `Messages`/`DMs` and `Notifications` unread dots require a connected profile
  with unread state.
- Bottom navigation is not rendered during single-drop open or inline mobile
  edit mode, and is hidden/non-interactive while the mobile keyboard is open.
- In collapsed desktop mode, flyout submenu anchor position tracks trigger
  movement during sidebar scroll and resize.

## Failure and Recovery

- If a sidebar overlay or drawer appears stuck:
  - web overlay: close with backdrop click, `Escape`, or route change
  - app drawer: close with backdrop tap, close button, swipe, or route change
- If a route row is missing, verify auth/country/device/feature-gate constraints.
- If search is still loading, wait for debounce/fetch; if no results, refine
  query; if error appears, use `Try Again`.
- If `Waves`/`Messages` keeps reopening an outdated thread, open the active
  thread and tap that tab once to clear cached last-visited target.
- If app `Back` is unavailable in current context, use sidebar or bottom
  navigation to return to a section root route.

## Limitations / Notes

- Page search is route-catalog based (sidebar/main destinations), not
  full-document text search.
- Primary switching surface depends on layout: web sidebar vs app bottom tabs.
- App sidebar menu is app-layout only and is intended for secondary routes plus
  account actions.

## Related Pages

- [Navigation Index](README.md)
- [App Header Context](feature-app-header-context.md)
- [Web Sidebar Navigation](feature-sidebar-navigation.md)
- [App Sidebar Menu](feature-app-sidebar-menu.md)
- [Header Search Modal](feature-header-search-modal.md)
- [Page Sharing and Device Connection](feature-share-modal.md)
- [Back Button](feature-back-button.md)
- [Mobile Bottom Navigation](feature-mobile-bottom-navigation.md)
- [Navigation and Shell Controls Troubleshooting](troubleshooting-navigation-and-shell-controls.md)
