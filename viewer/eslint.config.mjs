import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import eslintReact from '@eslint-react/eslint-plugin';
import reactHooks from 'eslint-plugin-react-hooks';
import compat from 'eslint-plugin-compat';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
    globalIgnores(['dist', 'build', 'node_modules']),
    {
        files: ['**/*.{ts,tsx}'],
        ignores: ['vite.config.ts', 'vitest.config.ts'],
        extends: [
            js.configs.recommended,
            ...tseslint.configs.recommended,
            eslintReact.configs['recommended-typescript'],
            reactHooks.configs.flat.recommended,
            compat.configs['flat/recommended'],
        ],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: {
                ...globals.browser,
            },
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
        settings: {
            // Optional: list APIs you polyfill so ESLint won't flag them
            //polyfills: ['Promise', 'fetch'],
        },
        rules:{
            "@typescript-eslint/no-explicit-any":"warn",
            "@typescript-eslint/ban-ts-comment":"warn",
            'react-hooks/refs':'warn'
        }
    },
    {
        files: ['tests/**/*.{ts,tsx}'],
        rules: {
            'no-unused-vars': 'off',
            '@typescript-eslint/no-unused-vars': 'off',
        },
    },
]);
