# Hidden-widget editor regression (#732)

Issue: https://github.com/wellenvogel/avnav/issues/732

`layout-workflow.ts` drives the **built viewer and Python server** through the
normal menus, edit dialog, native drag/drop, save, reload and delete workflow.
It registers fixtures through the public user-widget API; it does not call
internal layout/store methods or replace server responses. Each run uses a new
browser profile and creates a uniquely named user layout.

## Disposable server

Use a separate checkout, virtual environment and empty data directory, never a
navigation installation. From the repository root, build the viewer:

```sh
cd viewer
npm ci
npm run production
cd ..
python3 -m venv /tmp/avnav-732-venv
/tmp/avnav-732-venv/bin/pip install pyserial python-dateutil tzdata netifaces
mkdir -p /tmp/avnav-732/data/charts /tmp/avnav-732/data/user/viewer
```

Do not install `pyudev` in this virtual environment: without it the USB serial
handler does not auto-start. Save this as `/tmp/avnav-732/server.xml`:

```xml
<AVNServer>
  <AVNHttpServer httpHost="127.0.0.1" httpPort="18873"/>
  <AVNAvahi enabled="false"/>
  <AVNSignalKHandler enabled="false"/>
</AVNServer>
```

Save this public API fixture as `/tmp/avnav-732/data/user/viewer/user.mjs`:

```js
export default (api) => {
  api.registerWidget({name:'userHiddenNull', caption:'Hidden null', renderHtml:()=>null});
  api.registerWidget({name:'userHiddenUndefined', caption:'Hidden undefined', renderHtml:()=>undefined});
  api.registerWidget({name:'userVisibleControl', caption:'Visible control', renderHtml:()=>'<span>Visible control value</span>'});
};
```

Create `keys.json`, `images.json` and `splitkeys.json` containing `{}` alongside
`user.mjs`. Then, from the repository root:

```sh
/tmp/avnav-732-venv/bin/python server/avnav_server.py \
  -w /tmp/avnav-732/data -c /tmp/avnav-732/data/charts \
  -u "viewer=$PWD/viewer/build/release" /tmp/avnav-732/server.xml
```

No chart files, navigation inputs or devices are required. Stop this process
when testing is finished; the test layouts remain in the disposable data dir.

## Browser test

Use Node with native TypeScript support (tested: 24.22.3), Chromium and
`playwright-core` (tested: 1.65.1). Install the latter in a separate tools dir:

```sh
npm install --prefix /tmp/avnav-732/browser-tools playwright-core@1.65.1
export PLAYWRIGHT_MODULE=/tmp/avnav-732/browser-tools/node_modules/playwright-core
export AVNAV_TEST_URL=http://127.0.0.1:18873/viewer/avnav_viewer.html
export CHROMIUM_PATH=/usr/bin/chromium
for widget in userHiddenNull userHiddenUndefined userVisibleControl; do
  AVNAV_TEST_WIDGET="$widget" node viewer/test/pr_732/layout-workflow.ts || exit 1
done
```

Optional: `AVNAV_TEST_SCREENSHOT=/tmp/avnav-732/failure.png` records a failure.
The script only accepts a loopback server URL. It explicitly selects Dashboard
1 when revisiting the dashboard, since the Dashboard menu can advance pages.

Each run verifies selection, caption editing, cross-panel drag/drop, visibility
outside editing, saved caption/position after reload, and persistent deletion.
It also checks the built-in AIS widget's existing navigation-page editing
fallback with no AIS targets supplied. This is a control, not a new AIS fix.

Before the production change, the null/undefined user widget disappears after
adding it and the selection check fails. With the change, both hidden cases
and the visible control complete the workflow. This validates Linux Chromium
and the Python server, not Android, other browsers or physical hardware. It
is not proof that all built-in/conditional hiding paths are covered.

`component.README.md` describes the smaller supplemental component fixture
(HTML/canvas rendering and initialization controls).
