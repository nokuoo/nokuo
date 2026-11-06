# Migration Plan: Replace Element Plus with Reka UI + Custom Styling

## Summary

Migrate the project from `Element Plus` to a local UI system built on top of `Reka UI` primitives plus project-owned styling and tokens. The migration standardizes modal, form, select, feedback, and state-display patterns so `dev-workspace` and the rest of the app share one visual language.

Chosen defaults:

- Treat this as a global UI standardization effort, starting with `dev-workspace`.
- Rebuild the feedback layer into the new UI system.
- Use `Reka UI` only for interaction primitives that benefit from accessibility and focus management.
- Preserve the current product character: compact, tool-like, neutral, light, and aligned with the editor/sidebar experience.

## Implementation Changes

### 1. Design system foundation

- Added project-owned semantic tokens in `src/styles/tokens.css`.
- Replaced `Element Plus`-specific design tokens inside `dev-workspace` with `--app-*` semantic tokens.
- Refreshed global button and input defaults in `src/style.css` to align older screens with the new visual language.

### 2. New UI architecture

Created project-owned UI wrappers under `src/components/ui/*`:

- `AppDialog`
- `AppSelect`
- `AppNumberField`
- `FormField`
- `AppButton`
- `AppAlert`
- `AppEmptyState`
- `AppSkeleton`
- `AppConfirmDialog`

Responsibility split:

- `Reka UI` powers dialog and select interaction behavior.
- Local wrapper components own layout, visuals, variants, motion, and component APIs used by business code.

### 3. Feedback layer standardization

- Expanded `notificationService` to support `success`, `info`, `warning`, and `error`.
- Updated `AppNotifications` to render a unified toast stack.
- Added promise-based `confirmDialogService`.
- Mounted `AppConfirmDialog` at app root in `src/App.vue`.
- Replaced browser-native confirm usage and `Element Plus` message box flows in:
  - `dev-workspace`
  - file tree destructive actions
  - editor lock flow
  - settings sync actions
  - security disconnect flow

### 4. `dev-workspace` migration

Migrated `dev-workspace` off `Element Plus`:

- Dialogs now use `AppDialog`
- Alerts now use `AppAlert`
- Empty and loading states now use `AppEmptyState` and `AppSkeleton`
- Inputs and textareas now use local `Input`
- Selects now use `AppSelect`
- Numeric controls now use `AppNumberField`
- Form rows now use `FormField`
- Buttons now use `AppButton`
- Notifications now use `notificationService`
- Confirm flows now use `confirmDialogService`
- Element Plus icon usage has been replaced with `lucide-vue-next`

`AddConfigModal` also replaces the old multiple-select linked-document picker with a local checklist-style selector to avoid reintroducing a heavyweight dependency for one special case.

### 5. Global normalization

- Removed `Element Plus` global registration from `src/main.ts`.
- Removed `element-plus` and `@element-plus/icons-vue` from dependencies.
- Added `reka-ui` as the new primitive dependency.

## Validation

Completed checks:

- `pnpm exec vue-tsc --noEmit`
- `pnpm test:unit`
- `pnpm build:web`

Results:

- TypeScript check passes
- Unit tests pass
- Production web build succeeds

## Notes

- This migration intentionally keeps existing editor-specific headless UI in place where it already fits the app.
- The current `dev-workspace` migration establishes the shared primitives and token system that future screens should build on.
