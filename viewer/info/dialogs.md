# Nested Dialog System — Architecture & Requirements Handoff

**[2026/12/31 with Gemini](https://share.google/aimode/LKJVVBQ94FiDuGvFl)**


## 1. Functional & Non-Functional Requirements

### Core Dialog Capabilities
* **Custom UI Components:** Must work with custom modal containers and backdrops rather than browser-default `<dialog>` styling.
* **Scoped `DialogContext` (`useDialogContext`):** Every open dialog provides context to its children with:
  * `showDialog(render, options?)` — opens a nested child dialog above the current one.
  * `replaceDialog(render, options?)` — semantically closes the current dialog (and its descendants) and spawns the replacement under the same parent.
  * `closeDialog(result?, options?)` — closes the current dialog (and its descendants), passing an optional typed `result` to its `onClose` callback.
  * `closeAll(options?)` — closes all open dialogs across the entire tree.
  * `setPreventClose(guard)` / `usePreventDialogClose(guard)` — registers a sync or async guard (`() => boolean | Promise<boolean>`) inside a dialog to intercept and block closing unless `{ force: true }` is passed.
* **Return Value & Callbacks:** Every `showDialog` / `replaceDialog` call accepts an optional `{ onClose?: (result) => void }` callback and returns a programmatic close handle `(options?: { force?: boolean }) => Promise<boolean>`.
* **Legacy / Non-Hook Bridge:** Module-level functions (`showDialog`, `closeTopDialog`, `closeAllDialogs`, `hasOpenDialogs`) allow deeply nested or non-React legacy code to trigger and control dialogs without hook access.
* **Interactive Right-Side UI:** The right portion of the viewport (e.g., `320px` sidebar) must remain **visible, scrollable, and clickable** while dialogs are open on the left.
* **Global CSS Inheritance:** Dialogs render inline inside `<DialogRoot>` (no `createPortal` to `document.body`) so they inherit global CSS classes and theme variables from the top-level layout wrapper.
* **Deferred Keyboard Handling:** Global keyboard shortcuts (such as `Escape`) are intentionally omitted from `DialogProvider` and will be wired up externally using `hasOpenDialogs()` and `closeTopDialog()`.
* **Testing Support:** `<DialogRoot interceptContext={...}>` allows wrapping, spying on, or mocking `DialogContextType` methods in unit tests.

### Technical & Compatibility Constraints
* **Browserslist:** Chrome ≥ 109, Edge ≥ 140, Safari ≥ 15.4, Firefox ≥ 143, iOS ≥ 15.4.
* **React Version:** Must run on **React 18** today while strictly adhering to **React 19 / React Compiler** purity rules (no reading/writing refs or invoking render-prop functions during render).
* **Environment:** Must work over plain HTTP (no `crypto.randomUUID()` dependency; uses a module-level counter ID generator).

---

## 2. Key Architectural Decisions

1. **Inline `<div role="dialog">` Instead of `<dialog>` or `createPortal`:**
   * Native `showModal()` marks everything outside `<dialog>` as `inert`, which would block interaction with the right-side UI.
   * Avoiding `createPortal` keeps dialogs inside the top-level layout wrapper so global CSS classes apply automatically. `<DialogRoot>` should be mounted near the top of the app tree (outside any containers with `transform` or low `z-index` stacking contexts).
   * Incremental `z-index` (`1000 + index * 10`) and CSS `pointer-events` (`none` on `.dialog-host`, `auto` on `.dialog-backdrop` and `.dialog-container`) ensure proper stacking while keeping the right panel clickable.
2. **Flat Parent-Child Tree (`DialogNode[]`):**
   * Dialogs are stored in a flat array of `{ id, parentId, render, onClose }` nodes inside `DialogRoot`.
   * Closing any node (`closeSubtree`) traverses `parentId` links to check `usePreventDialogClose` guards and invoke `onClose` callbacks **top-down (deepest child first)** before unmounting.
3. **Component-Based `Shell` (`<Shell onBackdropClick={...}>`):**
   * Passing `Shell` as a `React.ComponentType` instead of a render function satisfies React Compiler purity rules and lets custom shells use React hooks internally.
4. **Render Isolation:**
   * `DialogInstance` is wrapped in `React.memo`, and its `node.render()` output and `contextValue` are memoized with `useMemo` so opening or closing child dialogs never re-renders untouched parent or sibling dialogs.

---

## 3. File Map & Next Steps

* **`dialogTypes.ts`:** Public TypeScript interfaces (`DialogContextType`, `ShowDialogOptions`, `CloseOptions`, `PreventCloseGuard`, `DialogShellRenderProps`, `DialogRootProps`).
* **`DialogProvider.tsx`:** `DialogRoot`, `DialogInstance`, `useDialogContext`, `usePreventDialogClose`, and module-level bridge exports (`showDialog`, `closeTopDialog`, `closeAllDialogs`, `hasOpenDialogs`).
* **`dialogs.less`:** Layout styles (`.dialog-host` with `pointer-events: none`, `.dialog-backdrop` offset from the right edge with `pointer-events: auto`, and `.dialog-container`).
* **`DialogProvider.test.tsx`:** Vitest + React Testing Library (`jsdom`) suite covering nesting, replacement, close handles, sync/async guards, `{ force: true }`, custom shells, and `interceptContext`.

### Planned Future Extensions
* Wire up the app's global keyboard manager to `hasOpenDialogs()` and `closeTopDialog()`.
* Optionally add enter/exit transitions to `.dialog-backdrop` and `.dialog-container` in `dialogs.less`.
