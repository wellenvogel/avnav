# Vitest setup

The viewer uses a single `vitest.config.ts` with two projects selected by
test file location:

- **local** for unit/component-style tests in a local runtime (`jsdom`)
- **browser** for browser-executed tests (Vitest Browser Mode with Playwright/Chromium)

## Test file layout

Keep test files under these roots and mirror the source tree below them:

- `tests/local/...`
- `tests/browser/...`

Examples:

- source: `util/formatter.ts` -> local test: `tests/local/util/formatter.test.ts`
- source: `map/MapView.tsx` -> browser test: `tests/browser/map/MapView.test.tsx`

If a source file contains a lot of classes or functions the test files can be split like:
  * tests/local/map/chartlayers.maplibre.test.ts
  * tests/local/map/chartlayers.pmtiles.test.ts

## Titles

When creating tests to resolve an issue or for a PR, include the issue or PR ID
either in the describe or in the test title. Tests unrelated to an issue or PR
do not need an identifier.

Examples:
  
  * `describe("pr_001: test some edge cases")` for a PR
  * `test("#711: loading of data"` for an issue

Also refer to [PRHints](../../PRHints.md).

## Test code

When importing modules to test use `@` in the import as base dir.

Example

`import {keys} from '@/util/keys.ts'`


Write clear test code. Try to use constants for repeating values in testcases or in groups but define them as close as possible to the particular test to keep readability.
Add some (short!) comments to test code that is not obvious ar for tricky mocks. 

## Commands

- run all tests: `npm test`
- run local tests only: `npm run test:local`
- run browser tests only: `npm run test:browser`
- watch mode (local tests): `npm run test:watch`

## Browser prerequisites

Playwright browser binaries are required once per machine:

```bash
npx playwright install chromium
```

## Setup files

- `tests/local/setup.ts`
- `tests/browser/setup.ts`

Both setup files load `@testing-library/jest-dom` matchers for Vitest.
Vitest shares the viewer's Vite plugins and CSS/JSX settings, including the
LESS module handling; application-specific build and server settings stay in
the application configuration.

Tests can use `@/` to import from the viewer root; this alias is configured
only for tests. Application sources must use relative imports. The main
TypeScript configuration excludes `tests`; type-check them separately with
`npx tsc --noEmit -p tests/tsconfig.json`.
The test configuration permits implicit `any` and unused locals and parameters;
ESLint also permits unused variables in tests. Application settings are unchanged.

## Import tree and global usage hints

When a test fails during module import (for example due to missing globals like `Worker`), use the import-tree analyzer:

- run analyzer for the default entry (`util/layouthandler.ts`): `npm run analyze:globals`
- run analyzer for another entry: `node scripts/import-tree-globals.mjs util/other-module.ts`
- emit JSON output for tooling/debug scripts: `node scripts/import-tree-globals.mjs util/layouthandler.ts --json`

The report includes the import path from the entry module to each hit and flags common global usage patterns (`Worker`, `CSS.supports`, `window`, `document`).
