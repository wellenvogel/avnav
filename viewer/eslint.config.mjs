import globals from "globals";
import pluginJs from "@eslint/js";
import tseslint from "typescript-eslint";
import pluginCompat from "eslint-plugin-compat";
import eslintReact from "@eslint-react/eslint-plugin";
//import { fixupConfigRules } from "@eslint/compat";


export default [
    {
        files:
            ["**/*.{js,mjs,cjs,ts,jsx,tsx}"]
    },
    {
        languageOptions:
            {
                parser: tseslint.parser,
                parserOptions: {
                    ecmaVersion: "latest",
                    sourceType: "module",
                    ecmaFeatures: {jsx: true}
                },
                globals: globals.browser
            },
        plugins: {
            compat: pluginCompat,
            react: eslintReact,
            "@typescript-eslint": tseslint.plugin
        },
    },
    pluginJs.configs.recommended,
    ...tseslint.configs.recommended,
    eslintReact.configs["recommended-typescript"],
    {
        rules:{
            "@typescript-eslint/no-explicit-any":"warn",
            "@typescript-eslint/ban-ts-comment":"warn"
        }
    }
];