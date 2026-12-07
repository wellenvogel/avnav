import {defineConfig, mergeConfig} from "vitest/config";
import {playwright} from "@vitest/browser-playwright";
import baseConfig from "./vitest.config.mjs";

export default mergeConfig(baseConfig, defineConfig({
    test: {
        name: "browser",
        include: ["tests/browser/**/*.{test,spec}.{ts,tsx}"],
        setupFiles: ["./tests/browser/setup.ts"],
        browser: {
            enabled: true,
            provider: playwright(),
            instances: [{browser: "chromium"}]
        }
    }
}));
