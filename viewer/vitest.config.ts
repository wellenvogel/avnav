import react from "@vitejs/plugin-react";
import path from "node:path";
import {playwright} from "@vitest/browser-playwright";
import {defineConfig} from "vitest/config";
import { msw} from 'msw/vite';

const root = path.resolve(import.meta.dirname);

export default defineConfig({
    plugins: [
        react({
            include: /\.(js|jsx|ts|tsx)$/
        }),
        msw()

    ],
    resolve: {
        alias: {
            "@": root,
            React: "react"
        }
    },
    test: {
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
});
