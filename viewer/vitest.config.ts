import path from "node:path";
import {playwright} from "@vitest/browser-playwright";
import {defineConfig, mergeConfig} from "vitest/config";
import { msw} from 'msw/vite';
import {sharedViewerConfig} from "./vite.config.ts";

const root = path.resolve(import.meta.dirname);

export default defineConfig(({mode}) => mergeConfig(sharedViewerConfig(mode, "/"), {
    plugins: [msw()],
    resolve: {
        alias: {
            "@": root
        }
    },
    test: {
        css: {
            include: [/\.less$/],
            modules: {classNameStrategy: "scoped"}
        },
        projects: [
            {
                extends: true,
                test: {
                    name: "local",
                    environment: "jsdom",
                    include: ["tests/local/**/*.{test,spec}.{ts,tsx}"],
                    setupFiles: ["./tests/local/setup.ts"]
                }
            },
            {
                extends: true,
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
            }
        ]
    }
}));
