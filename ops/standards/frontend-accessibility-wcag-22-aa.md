# WCAG 2.2 AA for 6529.io

The web UI must meet all applicable [WCAG 2.2 Level A and AA criteria](https://www.w3.org/TR/WCAG22/).
Keep the dense, dark surfaces and let the artwork stand out.
A person must be able to find a Wave, read a Drop, vote and recover from an
error with their preferred input method and language.

Fix new barriers and those in the UI you touch. Check shared controls in their
actual screens. Record remaining gaps on the rest of the page. The checks below
cover common 6529 cases. For a conformance review, include every applicable
criterion, [full pages and complete processes](https://www.w3.org/TR/WCAG22/#conformance-reqs),
including embedded content, third-party steps and responsive layouts.

## Contrast on 6529 surfaces

Measure [text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
against its background. Ordinary text needs **4.5:1**, including timestamps,
placeholders and error messages. Large text needs **3:1** from 18 pt (24 CSS px)
or 14 pt bold (about 18.67 CSS px), or the equivalent for the script.
[Visual details needed to identify controls, states or graphics](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
need **3:1** against adjacent colors. This includes the only visible edge of an
input, a custom focus indicator and a checkmark that identifies a selection.
Pure decoration and inactive controls are exempt. Keep explanations of
unavailable actions readable.

These ratios use opaque sRGB values from [tailwind.config.ts](../../tailwind.config.ts)
and WCAG relative luminance. Compare the unrounded ratio with the threshold.
The [palette test](../../__tests__/contracts/accessibility-palette.test.ts)
checks the thresholds before rounding for display.

| Foreground | `iron-950` | `iron-900` | `iron-800` | Use |
| --- | ---: | ---: | ---: | --- |
| `iron-50` | 17.01 | 15.57 | 13.69 | Body copy and headings |
| `iron-400` | 6.11 | 5.59 | 4.91 | Metadata, hints and placeholders |
| `iron-500` | 5.02 | 4.59 | 4.04 | Field borders and icons |
| `primary-300` | 8.30 | 7.60 | 6.68 | Links and focus outlines on dark panels |
| `error` | 6.66 | 6.09 | 5.36 | Error text with a recovery action |
| `success` | 8.51 | 7.79 | 6.85 | Confirmation text |

Choose the foreground for the role it serves. A border can pass where a small
label in the same color fails.

| Token | Background | Role | Ratio | AA |
| --- | --- | --- | ---: | --- |
| `white` | `primary-500` | Button text | 4.53 | Pass |
| `white` | `primary-600` | Button text | 5.34 | Pass |
| `iron-50` | `primary-500` | Button text | 4.15 | Fail |
| `iron-500` | `iron-800` | Small text | 4.04 | Fail |
| `iron-600` | `iron-950` | Required field edge | 2.991 | Fail |

- Keep faint dividers. If an edge identifies the field, use a visible boundary
  such as `tw-border-iron-500` on these panels. Use opaque white for primary
  button text. Shared success buttons pair white with `emerald-700` or
  `emerald-800`. Shared destructive buttons pair `iron-950` with `red`.
  Check the active and hover colors against their actual backgrounds.
- Check every state. An unread marker, vote direction or selected tab needs a
  cue beyond color, such as a distinct shape, text or underline. Expose the
  state to assistive technology too.
- Recalculate after opacity, parent overlays and hover fills. Check the
  lowest-contrast area behind each label on artwork or video. Give media
  controls a stable backing when the image can vary. Inspect computed styles
  inside and outside `.tailwind-scope`, including portals and native controls.

## Keyboard, focus and touch

- Use headings, landmarks, lists and tables that convey the structure. Give
  each page a descriptive title and a way to bypass repeated navigation.
  Prefer native links for destinations, buttons for actions and labeled form
  controls. A custom control needs the correct role, name, state, keyboard
  behavior and focus order.
- In `WebLayout`, keep `Skip to main content` before repeated navigation.
  Press Tab to reveal it, then Enter. Check focus on `#main-content`, an
  unchanged URL fragment and the next Tab stop in the content. Test standalone
  pages and native layouts separately.
- Walk the task with Tab and Shift+Tab. Check Enter, Space, arrows and Escape
  where the control uses them. Keep reading and focus order meaningful.
  Make the active search result visible and expose its identity as it changes.
  A result refresh must preserve a valid active option or clear the reference.
- Keep keyboard focus visible (2.4.7). Sticky headers, composers and banners
  must never [hide the entire focused control](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)
  (2.4.11). **6529 prefers** the whole control in view and a 2 CSS px
  `primary-300` outline offset onto a dark surface. AA does not prescribe this
  width. Check overflow clipping and forced colors, where a shadow can disappear.
- On modal open, move focus inside, keep it there while open and make the
  background inert. Provide a named close button. Test Escape and app Back
  where available. On dismissal, restore focus to the invoker or a logical
  successor. After navigation, orient the user at the destination.
- Measure the clickable region, including padding. The
  [AA minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
  is 24 by 24 CSS px unless an exception applies. For the spacing exception,
  center a 24 CSS px diameter circle on each undersized target's bounding box.
  It must miss every other target and every other such circle. Record the
  geometry or the specific exception. **6529 prefers** 44 by 44 CSS px for
  frequent touch actions. A compact glyph can sit inside a larger
  [IconButton](../../components/utils/button/IconButton.tsx). Check for overlap.
- Provide a tap or click alternative to a swipe, pinch or drag, and keyboard
  operation too. Provide vote buttons alongside swiping. Menus revealed by
  long press need a visible trigger. Test a second touch, cancellation and
  release outside the target. Keep hover or focus popovers dismissible,
  hoverable and persistent while the user reads them.

## Language, forms and live updates

- Keep the [document and passage language](frontend-i18n-localization.md)
  accurate during loading, hydration and locale changes. Translate visible
  labels and accessible names together. Include the visible wording in the
  name. Give icon buttons a localized name that identifies their action.
- Associate visible labels, hints and errors with fields. Preserve valid input.
  Identify the error in text and explain the correction when known. Avoid
  repeated entry in the same process. Let people paste and use password
  managers. Check each sign-in step against
  [accessible authentication](https://www.w3.org/TR/WCAG22/#accessible-authentication-minimum).
- For legal commitments, payments and changes to stored user data, provide an
  applicable safeguard under [3.3.4](https://www.w3.org/TR/WCAG22/#error-prevention-legal-financial-data).
  Before an irreversible signature, let the user check the action, amount,
  network and recipient when relevant, then correct or cancel.
- Announce meaningful updates such as search completion, no matches, failed
  saves and submitted votes without moving focus. Use a polite status for
  routine feedback. Reserve alerts for urgent failures. Avoid announcing
  every keystroke, countdown tick or incoming Drop. Keep a way to read new
  content at the user's pace.

## Layout, art and motion

- Resize text to 200% without losing content or actions. Separately, check
  [reflow](https://www.w3.org/TR/WCAG22/#reflow) at 320 CSS px wide for
  vertical pages (1280 CSS px at 400% zoom), or 256 CSS px high for horizontal
  reading. Keep necessary two-dimensional scrolling local to the chart or
  data table. Test both orientations and long translated labels.
- Apply simultaneous user overrides for line height (1.5 times font size),
  paragraph spacing (2 times), letter spacing (0.12 em) and word spacing
  (0.16 em) where the script supports them. Check clipped labels, overlapping
  badges and unreachable sheet actions.
- Give artwork and NFT previews a useful text alternative for their purpose.
  A linked image needs a discernible destination. Mark redundant decoration
  with empty alt text. Offer equivalent data for charts. Check captions,
  transcripts and audio descriptions against [time-based media requirements](https://www.w3.org/TR/WCAG22/#time-based-media).
  Preserve user-authored content and expose supplied alternatives. Record
  missing alternatives and third-party player barriers separately.
- Check flash limits and automatic audio. Provide pause, stop or hide controls
  for nonessential moving content that starts automatically, runs alongside
  other content and lasts over five seconds. For automatic updates alongside
  other content, offer those controls or frequency control without a five-second
  grace period. **6529 also honors reduced motion** for nonessential transitions,
  animated previews and vote effects. Preserve confirmation when motion stops.
  With reduced motion enabled, check that shared spin, pulse, ping and bounce
  animations finish once. Keep the loading status available. Test custom
  animation and media separately.

## Audit and retest

1. List the task, page template, entry points and shared controls. Include
   signed-out and authorized states, loading, empty, partial, error, retry and
   success where they apply. Test desktop and mobile through the end of the
   task. Include menus and dialogs while open.
2. Check changed files with `6529 run lint:changed` and
   `6529 run typecheck:changed`. Add focused tests. Review
   [browser coverage and pack selection](../../tests/README.md).
   The [axe helper](../../tests/support/a11yAssertions.ts) defaults to `main`.
   Explicitly include the shell and open portals in scope. Wait for hydrated
   content before scanning. The public-route evidence pack samples only part
   of the site.
3. Check keyboard, touch, zoom, contrast and forced colors in the browser.
   Test changed names, focus, forms and announcements with a screen reader.
   Record the device, browser, assistive technology, locale and viewport.
   Follow the [visual checks](frontend-design-ui-ux.md#verification) for UI
   changes. Record untested combinations.
4. For each finding, record the source revision, route, state, control, steps,
   expected and observed behavior, criterion, user impact and evidence. Keep
   code matches as candidates until confirmed. Group repeated failures by
   shared cause and keep the affected routes. Prioritize blocked tasks and
   irreversible actions. Retest the original steps and related consumers.
5. Report fixes, remaining gaps and checks run in the PR. A deferred
   failure stays open with a reason, owner, follow-up and retest date. An
   [axe allowance](../../tests/support/a11yAllowlist.ts) also needs an exact
   route, rule, selector and future expiry. Distinguish these deferrals from
   documented WCAG exceptions. Neither a clean scan nor a component review
   establishes site-wide conformance.
