# Hidden user widgets in the layout editor (#732)

From `viewer`, install the pinned dependencies with `npm ci`, then run:

```
npm run vite:dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/viewer/test/pr_732/hidden-widget.html`.
All 12 JSON checks should pass. On the original code four fail.

This mounts registered widgets through the production WidgetFactory, React
components and global store. It toggles the real layout-editing flag, checks
selection via the editor click callback, and checks ordinary visible/hidden
HTML and canvas behavior. Both null and undefined return values are covered.
The full editor workflow is tested separately by `layout-workflow.ts`; see
README.md. This fixture alone does not exercise that workflow or hardware.
