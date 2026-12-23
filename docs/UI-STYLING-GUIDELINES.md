# UI Styling Guidelines

**Project:** Car Wash Manager  
**Status:** Reference specification  
**Reference screen:** Existing Home dashboard  
**Scope:** Visual styling for all screens except Home

## 1. Purpose and source of truth

The current Home screen is the visual reference for the application. Its existing implementation is intentionally unchanged. This document records the visual language to follow when styling the other screens.

- Do not modify the Home screen as part of this styling rollout.
- Do not redesign Home to make other screens match.
- Apply these guidelines to other screens incrementally.
- Preserve each screen's existing behavior, data flow, navigation, validation, permissions, and business rules.
- Where a value below is described as a reference, use it as the starting point; make only small responsive adjustments when a screen's content requires them.

## 2. Design direction

- Practical, compact, and readable operational interface.
- Prioritize quick use at the wash bay over decorative visuals.
- Use clear hierarchy: screen title, section title, primary information, supporting metadata.
- Prefer simple surfaces, subtle borders, and restrained accent colors.
- Avoid unnecessary gradients, large decorative illustrations, excessive shadows, and ornamental containers.
- Keep visual patterns consistent across screens.

## 3. Layout and spacing

| Element | Home reference |
|---|---:|
| Screen content padding | 16 |
| Vertical content gap | 12 |
| Scroll content bottom padding | 96 |
| Section heading top margin | 1 |
| Quick action horizontal gap | 9 |
| Metric grid gap | 8 |
| Wash row inner gap | 8 |

Guidance for other screens:

- Use 16 units as the default horizontal screen padding.
- Use 12 units as the default vertical separation between major content blocks.
- Use consistent spacing within repeated rows and cards.
- Keep content clear of the status bar, bottom navigation, and device safe areas.
- Use scroll containers for content that can exceed the viewport.
- Avoid arbitrary one-off spacing values when an existing shared token or component can be reused.

## 4. Typography

| Role | Home reference | Weight / treatment |
|---|---:|---|
| Screen title | 24 | Extra bold (800) |
| Workspace eyebrow | 9 | Extra bold (800), letter spacing 1.2 |
| Date / supporting metadata | 11 | Regular |
| Section title | 15 | Extra bold (800) |
| Primary row title | 12 | Bold (700) |
| Metric value | 20 | Extra bold (800) |
| Metric label | 10 | Semi-bold (600) |
| Supporting hint | 9 | Regular |
| Action label | 12 | Extra bold (800) |
| Inline navigation/action link | 13 | Bold (700) |

Rules:

- Keep typography roles consistent rather than selecting sizes independently per screen.
- Use the theme's text color for primary content and muted text color for secondary content.
- Use tabular or easily comparable number presentation for amounts and counts where supported.
- Avoid truncating important values; use wrapping or a suitable layout where needed.
- Use one clear screen title per screen and consistent section heading treatment.

## 5. Surfaces, cards, and borders

| Component | Home reference |
|---|---|
| Standard metric card | Surface background, 1-unit border, radius 12, padding 10 |
| Status panel | Surface background, 1-unit border, radius 12 |
| Wash row | Surface background, 1-unit border, radius 11, padding 9 |
| Quick action | Radius 13, horizontal padding 11, vertical padding 10 |
| Empty state | Dashed 1-unit border, radius 14, padding 18 |
| Error card | Surface background, 1-unit border, radius 13, padding 15 |

Rules:

- Use the theme's surface color for cards and grouped content.
- Use the theme's border color for neutral outlines and separators.
- Keep cards visually quiet; reserve stronger borders for meaningful emphasis.
- Do not wrap every individual text element in a card.
- Use consistent corner radii for components of the same type.
- Avoid shadows unless a platform-native overlay genuinely requires elevation.

## 6. Color and theming

Use semantic tokens from the existing app theme. Do not hard-code a separate palette in individual screens.

| Purpose | Theme token / treatment |
|---|---|
| Screen background | `colors.background` |
| Card and panel background | `colors.surface` |
| Primary text | `colors.text` |
| Secondary text | `colors.mutedText` |
| Primary action | `colors.primary` |
| Text/icon on primary action | `colors.onPrimary` |
| Borders and dividers | `colors.border` |
| Destructive/error state | `colors.danger` |

- All screens must support both light and dark themes.
- Use semantic colors consistently; do not assume a token is always light or dark.
- Status colors may use the established semantic status mapping: pending amber, in-progress blue, completed green, and destructive/cancelled states danger.
- Ensure readable contrast for text, icons, borders, disabled states, and status indicators in both themes.
- Do not make dark mode a simple inversion. Use the configured dark theme palette.

## 7. Buttons and touch targets

- Primary actions use the theme primary background and on-primary foreground.
- Secondary actions use the surface background with a border and primary/text foreground as appropriate.
- Text links use the primary color and bold treatment.
- Use clear disabled and loading states; prevent duplicate submission while a mutation is pending.
- Interactive controls should provide a practical touch target of at least 44 × 44 where possible.
- Keep icon size and alignment consistent within the same action type.
- Use the existing Expo Symbols conventions and platform mappings already present in the app; do not introduce arbitrary Unicode symbols when a suitable existing icon is available.

Note: the current Home completion control is smaller than the preferred touch target. Do not change it. For newly styled or modified controls on other screens, target 44 × 44.

## 8. Lists and data rows

- Use a consistent row structure: leading icon/avatar when useful, flexible primary details, trailing amount/status/action.
- Primary row text uses the primary text color and bold weight.
- Supporting details use muted text and smaller type.
- Align monetary values and statuses consistently on the trailing edge.
- Use subtle borders and surface backgrounds to distinguish tappable rows.
- Keep the full row or its intended content area tappable, with a clear accessibility label.
- Avoid dense metadata strings that become unreadable on narrow devices; wrap or prioritize the most useful details.
- Keep repeated rows visually identical.

## 9. Forms and data entry

- Use consistent labels, input heights, border colors, corner radii, and vertical spacing across forms.
- Labels must remain visible and must not rely only on placeholder text.
- Clearly distinguish required fields, optional fields, validation errors, and helper text.
- Use the same input styling for create and edit flows when they collect the same fields.
- Group related fields into logical sections without adding unnecessary cards.
- Keep the primary submit action easy to find and reachable.
- Preserve React Hook Form and Zod validation behavior; styling must not weaken validation or alter submitted data.
- Show field-level errors near the relevant input and preserve entered values when practical.

## 10. Modals, sheets, and confirmations

- Follow the same theme tokens, typography, spacing, borders, and button hierarchy as the rest of the app.
- Use a clear title, concise supporting text, and predictable action placement.
- Destructive actions must be visually distinct and require confirmation when data loss or financial impact is involved.
- Do not use unthemed platform-default-looking modal content when the rest of the app uses custom themed surfaces.
- Respect keyboard appearance, safe areas, and small-screen scrolling.
- Keep modal content focused; avoid nested cards unless they improve comprehension.

## 11. Loading, empty, error, and success states

- Loading: use a compact activity indicator or skeleton consistent with the surrounding layout.
- Empty: use a quiet dashed or neutral bordered surface, a clear title, and one short explanation or next step.
- Error: use danger color for the error message and provide a retry path when retry is safe.
- Success: provide concise confirmation without excessive decoration.
- Never present a failed or pending server write as a successful save.
- Keep state layouts consistent across list, detail, dashboard, and form screens.

## 12. Navigation and screen structure

- Keep the existing tab/navigation structure and route behavior unchanged during styling work.
- Use the same screen title and content alignment conventions across tab and stack screens.
- Respect top and bottom safe areas and the tab bar's occupied space.
- Keep navigation actions visually secondary unless they are the screen's primary task.
- Do not add new navigation patterns solely for visual reasons.

## 13. Screen-by-screen application

Apply the Home visual language to these areas without editing Home:

1. Washes list: page header, filters/search, list rows, status treatments, empty/loading/error states.
2. Customer list and customer details: search, customer rows, contact metadata, visit history.
3. Vehicle list and vehicle details: registration emphasis, vehicle metadata, linked customer and wash history.
4. New wash and edit wash: form labels, inputs, selection controls, validation, primary action.
5. Wash details: information hierarchy, status, payment summary, history, and action buttons.
6. Financials and payments: summary cards, amounts, payment rows, filters, and destructive/reversal actions.
7. Workspace and settings: grouped settings rows, account/workspace information, and owner-only actions.
8. Modals and shared forms: themed consistency with the relevant parent screen.
9. Authentication: only conservative, documented Clerk theme/configuration changes. Preserve Clerk's full-screen layout and built-in authentication behavior; verify on Android after each change.

## 14. Implementation constraints and acceptance checklist

Before considering a screen complete:

- [ ] Home screen source remains unchanged.
- [ ] Existing functionality, queries, mutations, permissions, and navigation are preserved.
- [ ] Styling uses existing theme tokens and shared components where practical.
- [ ] Light and dark themes are both checked.
- [ ] Layout is usable on narrow Android screens and with larger text where practical.
- [ ] Inputs, buttons, and rows have clear interaction states and accessible labels.
- [ ] Loading, empty, and error states are styled consistently.
- [ ] No new dependency is added solely for styling.
- [ ] Lint and TypeScript checks pass.
- [ ] Android visual verification is completed before declaring the screen done.

## 15. Non-goals

This specification does not authorize:

- Changes to the Home screen.
- Changes to product behavior, business rules, database schema, or API contracts.
- A redesign of the app's navigation or information architecture.
- Replacing the current theme system.
- Introducing a new component library or styling framework.
- Making every screen identical; screen-specific layouts may differ while sharing the same visual language.
