# Frontend Design and UI/UX Standard

## Target

New and touched user-facing UI must fit the existing 6529 product experience:
dark-first, dense, content-led, and built for repeated use. This standard is for
contributors and agents creating or reviewing frontend work. It complements the
WCAG 2.2 AA and i18n standards; it does not replace them.

The goal is consistency and usability, not a broad redesign or a new component
language. Agents should derive decisions from the current codebase and rendered
product before adding new UI patterns.

Tailwind CSS with the repo `tw-` prefix is the styling system. Bootstrap,
React Bootstrap, and Sass were fully removed in 2026-07 and must not be
reintroduced (an ESLint ban and the debt-ratchet `bootstrap_imports` metric
enforce this). Legacy plain-CSS modules and a small set of global CSS files
still exist and may be correct for not-yet-migrated surfaces, but their
presence is not permission to copy old colors, spacing, or component chrome
into new work.

## Applies To

- App routes, layouts, shells, cards, lists, tables, forms, dialogs, menus,
  popovers, toolbars, toasts, loading states, empty states, errors, media
  surfaces, and navigation.
- Visual styling, spacing, typography, responsive behavior, interaction states,
  motion, image/media treatment, page density, and styling-system choices.
- Agent-authored PR notes that claim UI readiness or visual validation.

Backend-only changes, generated models, docs-only changes, and internal scripts
do not need this standard unless they change visible frontend behavior.

## Design Direction

6529 should feel like a modern, sleek, content-led social product for art,
collecting, identity, and community participation. The UI should feel polished
and premium while remaining fast, readable, and useful for repeated use. Product
content should create the richness: artwork, media, avatars, profiles, waves,
badges, activity, and collector context. Social and art surfaces should stay
content-led, native to 6529, and richer through real product content rather than
generic admin patterns or decorative filler.

## 6529 UI Posture

- Treat 6529 as a working app, not a marketing site. Prefer dense but readable
  information, compact controls, predictable navigation, and fast scanning.
- Preserve the dark-first visual system. Use black and `iron-*` / grey surfaces,
  subtle borders, restrained contrast, and existing accent colors instead of
  inventing a new palette.
- Let real product content carry the page. NFT/media/art imagery, avatars,
  wave names, scores, badges, timestamps, and user activity are primary content,
  not decoration.
- Keep surfaces restrained. Cards, rows, panels, and controls should feel
  functional and grounded; avoid unrelated hero treatments, ornamental
  gradients, decorative blobs, oversized marketing copy, or novel chrome.
- Match the local surface. A feed row, media grid, admin/tool form, modal, and
  collection card may have different density, but each new piece should look
  native to its neighboring route.
- Do not treat legacy styling as the future design system. Older
  WordPress/Fusion content, global CSS, and pre-migration CSS-module styles can
  be useful evidence for layout constraints or product behavior, but modern
  Tailwind surfaces are the stronger visual reference for new or migrated UI.

## Source Of Truth

Before designing or reviewing touched UI, inspect the closest relevant source:

- `tailwind.config.ts` for the `tw-` prefix, `iron-*` palette, primary/error/
  success colors, breakpoints, container queries, hover/touch variants, and
  motion tokens.
- `styles/globals.css` for global layout classes, `tailwind-scope`, app-level
  resets, and places where legacy global rules intentionally avoid Tailwind
  scoped UI.
- Nearby `*.module.css`, route components, and shared components for local
  spacing, borders, typography, state styling, and responsive behavior. First
  classify the surface as modern Tailwind, legacy CSS, or mixed.
- Existing user-facing docs under `ops/docs/` only as behavior references; verify
  UI details against code and browser evidence.

Use existing tokens or patterns for colors, font families, spacing, icon sets,
and styling libraries whenever they cover the need. Do not add new styling
systems: Bootstrap, React Bootstrap, and Sass are removed and banned; keep
plain-CSS modules limited to selectors or behavior Tailwind cannot express
cleanly, with the exception documented.

## Shape, Color, And Surface Tokens

Use the existing Tailwind visual language for new and substantially touched UI:

- Use `iron-*` neutrals for dark surfaces, muted text, dividers and skeletons.
  Keep decorative separators subtle with `tw-border-white/5`,
  `tw-border-white/10` or `tw-ring-white/10`. When the edge identifies a field
  or state, follow the [contrast table for 6529 surfaces](frontend-accessibility-wcag-22-aa.md#contrast-on-6529-surfaces).
  Check muted labels again when a row changes background on hover or selection.
- Use `primary-*` for primary actions, active accents, carets, and focus states.
  Use semantic tokens such as `error` and `success` for user-facing status when
  available. Pair color with text or shape. Give controls over artwork a stable
  backing so the icon and keyboard focus stay visible as the image changes.
- Use `tw-rounded-xl` for cards, dialogs, and larger framed surfaces. Use
  `tw-rounded-lg` for buttons, inputs, panels, rows, and standard controls. Use
  `tw-rounded-md` only for compact elements where `tw-rounded-lg` would feel
  oversized, such as small thumbnails, compact menu items, segmented controls,
  status chips, small icon buttons, dense tool/table controls, and skeleton
  detail blocks.
- Use `tw-rounded-full` for avatars, pills, badges, dots, circular icon buttons,
  and progress indicators.
- Follow established custom colors when a surface already uses them for real
  product meaning, media/art treatment, third-party brand color, chart/domain
  state, or legacy compatibility. Tie new user-visible custom color choices to a
  nearby pattern or product reason, and document the reason in PR notes when the
  choice creates a new visual convention.

## New PR Requirements

- Reuse existing layout and component patterns before creating a new pattern,
  but prefer migrated Tailwind patterns over older CSS-module patterns when
  both are available.
- Use Tailwind utilities and shared Tailwind-based components for new or
  substantially touched UI. Use CSS modules only when they are already local to
  the surface or when scoped CSS is needed for selectors, third-party markup, or
  CSS behavior Tailwind cannot represent cleanly. Never add Bootstrap or Sass.
- Keep legacy changes narrow. If a legacy-CSS page is only being fixed,
  preserve behavior and avoid a broad redesign; migrate the touched UI toward
  Tailwind when practical and record remaining styling debt when not.
- Keep text readable and contained at mobile and desktop widths. Long labels,
  translated text, badges, counters, wallet/profile names, and timestamps must
  wrap, truncate, or resize intentionally without overlapping adjacent content.
- Design every visible state that the user can reach: default, hover, focus,
  active, selected, disabled, loading, empty, error, and recovery.
- Verify both pointer and touch behavior. Hover-only affordances need a visible
  or reachable touch/keyboard alternative.
- Keep focus visible and task-ordered. Check [keyboard, focus and touch](frontend-accessibility-wcag-22-aa.md#keyboard-focus-and-touch)
  in dense rows, sticky layouts, overlays and sheets. Keep compact icons inside
  a usable hit area.
- Keep loading states stable. Skeletons and spinners should reserve realistic
  space and should not be mistaken for the final rendered state during review.
- Make empty and error states useful. They should explain what happened, whether
  the user can recover, and which action is available next.
- Keep media surfaces content-first. Images, videos, embeds, and NFT previews
  should preserve aspect ratio, avoid distortion, and fail with a clear fallback.
- Avoid horizontal overflow on every touched route at mobile and desktop widths.
- Avoid layout jumps caused by late media, dynamic counters, badges, tooltips,
  menus, or loading transitions.
- Respect reduced motion and keep animations short, purposeful, and consistent
  with existing motion.

## Verification

Do not claim UI readiness from code inspection alone. Use the strongest focused
checks available for the touched surface:

- `6529 run lint:changed`
- `6529 run typecheck:changed`
- `6529 run check:changed`

For visible UI changes, also collect browser evidence that covers:

- Source evidence: the nearby components, style modules, tokens, and docs used
  as the pattern.
- Migration evidence: whether the touched surface is modern Tailwind, legacy
  CSS, or mixed, and why the chosen styling approach is appropriate.
- Browser evidence: desktop and mobile render checks for the touched route or a
  representative route shell.
- State evidence: loading, empty, error, disabled, selected, and interaction
  states when the PR can affect them.
- Layout evidence: no horizontal overflow, no obvious clipping, and no text or
  controls overlapping at tested widths.
- Visual evidence: screenshot or pixel sanity when the user-facing result is
  visual. DOM-only checks are not enough when a route can contain DOM content
  while rendering as a blank or unreadable surface.
- Console/runtime evidence: no new page errors and no new relevant console
  errors on the checked surface.

Reference surface evidence for this standard used `/waves` as a dense app
surface for desktop and mobile review: dark UI, left rail navigation, compact
typography, avatar-heavy lists, badges, pinned/unread states, media cards, and
subtle borders. It also found that some local routes can expose DOM geometry and
page titles while screenshot evidence appears blank. UI/UX verification must
therefore check both DOM geometry and rendered pixels.

## Review Checklist

For each touched page or component:

- Which existing route, component, or style source did it match?
- Is the touched surface modern Tailwind, legacy CSS, or mixed?
- Which `tw-` utilities, Tailwind tokens, fonts, colors, spacing, and surface
  patterns were reused?
- Did the PR avoid reintroducing removed styling systems (Bootstrap, React
  Bootstrap, Sass) and avoid new global-CSS design debt unless it is
  intentionally maintaining legacy UI?
- Which desktop and mobile widths were checked?
- Which loading, empty, error, and disabled states were checked or unaffected?
- How were focus, hover, touch, and keyboard affordances preserved?
- Did screenshot or visual evidence match the DOM state?
- What was not checked, and why is that acceptable for this PR?

Include a concise UI/UX note in the PR body or closeout when the PR changes
visible UI.

## Exceptions

Exceptions are allowed only when a more compliant result is out of scope,
blocked by existing debt, or blocked by third-party behavior. Record:

- route or component
- UI/UX issue
- user impact
- reason for deferral
- owner or follow-up issue
- expected remediation path

Do not use exceptions to justify new visual debt when a consistent implementation
is practical.
