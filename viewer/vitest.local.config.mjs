import {defineConfig, mergeConfig} from "vitest/config";
import baseConfig from "./vitest.config.mjs";

export default mergeConfig(baseConfig, defineConfig({
    test: {
        name: "local",
        environment: "jsdom",
        include: ["tests/local/**/*.{test,spec}.{ts,tsx}"],
        setupFiles: ["./tests/local/setup.ts"]
    }
}));
