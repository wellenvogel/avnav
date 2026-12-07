# Vitest setup

The viewer now uses Vitest with two projects:

- **local** for unit/component-style tests in a local runtime (`jsdom`)
- **browser** for browser-executed tests (Vitest Browser Mode with Playwright/Chromium)

## Test file layout

Keep test files under these roots and mirror the source tree below them:

- `tests/local/...`
- `tests/browser/...`

Examples:

- source: `util/formatter.ts` -> local test: `tests/local/util/formatter.test.ts`
- source: `map/MapView.tsx` -> browser test: `tests/browser/map/MapView.test.tsx`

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
