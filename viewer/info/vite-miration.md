# Vite/Vitest migration plan

## 1. Define parity targets ✅

- Keep output compatibility for:
  - `build/debug`, `build/release`
  - `avnav_viewer.html`, `avnav_min.js`
  - CSS/assets in expected paths (`images`, `layout`, `settings`, `sounds`, `modules`)
  - generated `license.html`
- Preserve version and suffix behavior (`AVNAV_VERSION`, `SUFFIX`, `_SFX` replacements).

## 2. Introduce Vite in parallel ✅

- Added the Vite config (now `vite.config.ts`) without removing webpack.
- Add scripts:
  - `vite:dev`
  - `vite:build`
  - `vite:preview`
- First target output was `build/debug-vite` to compare artifacts safely.
- Added parallel entry files:
  - `avnav_viewer.html` (Vite entry, replacing temporary `index-vite.html`)
  - `vite-main.ts`
  - `version.vite.js`

## 3. Port webpack-specific build logic ✅

- Added Vite build parity plugin that:
  - copies webpack parity artifacts (`layout`, `settings`, `demo/*.xml`, `sounds`, icon subsets, optional `test/static` in debug builds)
  - applies `SUFFIX/_SFX` replacement to copied static text files (except `avnav_viewer.html`, which is now Vite's direct entry)
  - generates `license.html` via `collectLicense.mjs`
- Version replacement is handled by `version.vite.js` + `__AVNAV_VERSION__` define.
- Verified maplibre worker code path remains bundled and referenced by output.

## 4. Align style and asset handling

- Reproduce LESS and CSS-module behavior.
- `style/icons.less` and `style/button_text.less` now export class-name maps in
  both Vite and webpack, with the original unscoped class names. Vite wraps
  these two existing files as CSS modules without renaming them.
- `test/style-exports.ts` checks the button definitions, icon exports, text
  styles, and default/legacy icon assets. In Vite dev mode, run
  `import('/viewer/test/style-exports.ts').then(m => m.runStyleExportTests())`
  in the browser console.
- Check image/icon output paths (`images/default`, `images/legacy`, etc.).

## 5. Cut over main build scripts ✅

- Switched `watch`, `debug`, `production` scripts to Vite.
- Current folders now match legacy paths:
  - debug/non-minified: `build/debug`
  - production/minified: `build/release`

## 6. Introduce Vitest in parallel

- Start with pure logic modules (nav/util) in Vitest `node` environment.
- Add `jsdom` for React/UI-focused tests.
- Keep current browser regression harnesses initially.

## 7. Migrate existing regression tests

- Convert each `test/webpack.*.js` bundle-based test to Vitest specs.
- Replace `window.runRegressionTests()` browser-console flow with automated assertions.
- For browser-heavy map behavior, use Vitest browser mode and/or Playwright.

## 8. Finalize and clean up

- Remove webpack configs/dependencies only after parity + stable CI.
- Update test READMEs and developer workflows.
- Add explicit type-check in CI (`tsc --noEmit`) because Vite does not type-check by default.

## Potential problems (high priority)

1. **Build parity gaps** in custom copy/transform and generated files can break runtime silently.
2. **CSS module differences** may break named imports from LESS modules.
3. **Worker/asset URL differences** (maplibre/OpenLayers) can fail only at runtime.
4. **Legacy browser test model** (`window.runRegressionTests`) is not directly unit-test friendly.
5. **CommonJS usage in tests** requires ESM migration for Vitest.
6. **Type-check blind spot** if CI relies on Vite build alone.
7. **Output path/name compatibility** may affect downstream consumers expecting current filenames.
8. **No 1:1 plugin mapping** for some webpack plugins; custom Vite plugins/scripts will be needed.


## Browser compatibility
### Old webpack based
{
"android": "142",
"chrome": "109",
"edge": "140",
"firefox": "143",
"ios": "11",
"opera": "122",
"opera_mobile": "80",
"safari": "12",
"samsung": "28"
}
### discussion
**module worker** - causes worker legacy extra build (several 100kb)
android: 158
chrome: 80
chrome android: 158
edge: 80
firefox: 114
opera: 67
ff android: 161 (!)
safari: 15
ios: 15
samsung: 13
opera: 67
opera_mobile: 80

**android**:
current minsdk is 19 (4.4) - but that has a very old webview and will not work
The usage of such old devices is very low (<< 1%)
so best would be to go up to Android 7 (minSdk 24) as this decouples chrome from the OS
and gives a chance for newer chrome versions.
Versions:
A7.0,7.1 Chrome 119   ff143
A8.0,9.0 Chrome 138   ff161
A10-12   Chrome 158   ff161

**vite targets**
es2018 chrome 64, edge 79, ff 67, safari 12
es2020 chrome 85, edge 85, ff 79, safari 14
es2021 chrome 85, edge 85, ff 79, safari 14
es2022 chrome 94, edge 94, ff 93, safari 16 (top level await bug!)

### Conclusion
Chrome: 109 (from old - fits all and has es2022)
FF: 143 (from old, fits all and has 2022 + module workers)
Opera: 112 (from old, fits all)
Safari: 15.4 (module workers, nearly 2022)
IOS: 15.4 (module workers, nearly 2022)
EDGE: 140 (from old)

oldest ios: iphone6s/6sPlus, ipadAir2






Vite syntax target is configured as a single floor: `build.target = "es2018"`.