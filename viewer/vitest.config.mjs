import react from "@vitejs/plugin-react";
import path from "node:path";
import {defineConfig} from "vitest/config";

const root = path.resolve(import.meta.dirname);

export default defineConfig({
    plugins: [
        react({
            include: /\.(js|jsx|ts|tsx)$/
        })
    ],
    resolve: {
        alias: {
            "@": root,
            React: "react"
        }
    }
});
