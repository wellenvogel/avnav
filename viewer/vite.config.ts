import path from "node:path";
import {fileURLToPath} from "node:url";
import {defineConfig, loadEnv, normalizePath, transformWithOxc} from "vite";
import type {ConfigEnv, Plugin, UserConfig} from "vite";
import react from "@vitejs/plugin-react";
import {resolve,parse} from "path";
import {existsSync,readdirSync} from "fs";
import {cp, mkdir, readdir, stat} from "node:fs/promises";
import browserslistToEsbuild from "browserslist-to-esbuild";


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LICENSE_FILE_NAME = "licenses.json";
const LICENSE_ASSET_PATH = `assets/${LICENSE_FILE_NAME}`;

const formatDate = (date: Date) => {
    const yyyy = date.getFullYear();
    const mm = date.getMonth() < 9 ? `0${date.getMonth() + 1}` : `${date.getMonth() + 1}`;
    const dd = date.getDate() < 10 ? `0${date.getDate()}` : `${date.getDate()}`;
    const hh = date.getHours() < 10 ? `0${date.getHours()}` : `${date.getHours()}`;
    const min = date.getMinutes() < 10 ? `0${date.getMinutes()}` : `${date.getMinutes()}`;
    return `${yyyy}${mm}${dd}-${hh}${min}`;
};

const createVersion = (mode: string) => {
    if (process.env.AVNAV_VERSION) return process.env.AVNAV_VERSION;
    return (mode === "production" ? "" : "dev-") + formatDate(new Date());
};
// 1. Central Constants
const API_SRC_DIR = 'exportmodules'; // Source folder containing .ts / .js API entry modules
const API_OUT_DIR = 'modules';     // Output folder in dist/ and public URL prefix (/api/...)

// Auto-discover all .ts / .js entry modules in API_SRC_DIR
const apiSrcAbsDir = resolve(__dirname, API_SRC_DIR);
const apiEntries = existsSync(apiSrcAbsDir)
    ? Object.fromEntries(
        readdirSync(apiSrcAbsDir)
            .filter((file) => /\.(ts|js)$/.test(file) && !file.endsWith('.d.ts'))
            .map((file) => [parse(file).name, resolve(apiSrcAbsDir, file)])
    )
    : {};

const apiEntryPaths = new Set(
    Object.values(apiEntries).map((p) => normalizePath(p))
);

const handleApiPlugin=(command: ConfigEnv["command"]): Plugin => ({
    name: 'user-api-entries',
    enforce: 'post',

    // Inject import map in both dev and production:
    // - Dev:  '/modules/' -> './exportmodules/'
    // - Prod: '/modules/' -> './modules/'
    transformIndexHtml() {
        const rawImports = {
            [`/${API_OUT_DIR}/`]: command === "serve" ? "./exportmodules/" : `./${API_OUT_DIR}/`
        };

        return [
            {
                tag: "script",
                attrs: {type: "importmap"},
                children: JSON.stringify({imports: rawImports}),
                injectTo: "head-prepend",
            },
        ];
    },

    moduleParsed(moduleInfo) {
        if (apiEntryPaths.has(normalizePath(moduleInfo.id))) {
            moduleInfo.moduleSideEffects = 'no-treeshake';
        }
    },

    async resolveId(source, importer, options) {
        if (importer && apiEntryPaths.has(normalizePath(importer))) {
            const resolved = await this.resolve(source, importer, {
                ...options,
                skipSelf: true,
            });
            if (resolved && !resolved.external) {
                return { ...resolved, moduleSideEffects: 'no-treeshake' };
            }
        }
        return null;
    },
})

const jsxInJsPlugin: Plugin = {
    name: "jsx-in-js",
    enforce: "pre",
    async transform(code, id) {
        if (!id.endsWith(".js")) return null;
        if (id.includes("/node_modules/")) return null;
        return transformWithOxc(code, id, {
            lang: 'jsx',
            jsx: {runtime: 'automatic'}
        });
    }
};


function licenseUrlPlugin(base: string): Plugin {
    const virtualModuleId = "virtual:license-json-url";
    const resolvedVirtualModuleId = "\0" + virtualModuleId;
    const dummyResponse = JSON.stringify([]);
    const cleanBase = base.endsWith("/") ? base : `${base}/`;
    const routePath = `${cleanBase}${LICENSE_ASSET_PATH}`;
    return {
        name: "license-url",
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const reqPath = req.url?.split("?")[0];
                if (reqPath !== routePath) {
                    next();
                    return;
                }
                res.setHeader("Content-Type", "application/json");
                res.end(dummyResponse);
            });
        },
        resolveId(id) {
            if (id === virtualModuleId) return resolvedVirtualModuleId;
        },
        load(id) {
            if (id !== resolvedVirtualModuleId) return;
            return `export default ${JSON.stringify(`${routePath}`)};`;
        }
    };
}


const copyEntries = async (src: string, dst: string, options: {match?: (entry: string) => boolean} = {}) => {
    if (!existsSync(src)) return;
    const srcInfo = await stat(src);
    if (!srcInfo.isDirectory()) {
        await mkdir(path.dirname(dst), {recursive: true});
        await cp(src, dst, {recursive: true});
        return;
    }
    await mkdir(dst, {recursive: true});
    const entries = await readdir(src);
    for (const entry of entries) {
        if (options.match && !options.match(entry)) continue;
        await cp(path.join(src, entry), path.join(dst, entry), {recursive: true});
    }
};


const copyStaticPlugin = (outDir: string, isProduction: boolean): Plugin => ({
    name: "copy-static",
    apply: "build",
    async closeBundle() {
        await copyEntries(path.resolve(__dirname, "layout"), path.join(outDir, "layout"));
        await copyEntries(path.resolve(__dirname, "settings"), path.join(outDir, "settings"));
        await copyEntries(path.resolve(__dirname, "../sounds/1-minute-of-silence.mp3"), path.join(outDir, "sounds/1-minute-of-silence.mp3"));
        await copyEntries(path.resolve(__dirname, "demo"), path.join(outDir, "demo"), {match: (entry) => /\.xml$/i.test(entry)});
        if (!isProduction) {
            await copyEntries(path.resolve(__dirname, "test/static"), path.join(outDir, "test"));
        }


    }
});
// Vite only enables CSS modules for .module.less; keep the shared source
// filenames and let LESS track the imported files for hot updates.
const styleModules = new Map(
    ["icons", "button_text"].map(name => [
        path.resolve(__dirname, "style", `${name}.less`),
        path.resolve(__dirname, "style", `${name}.module.less`)
    ])
);
const styleModuleSources = new Map([...styleModules].map(([source, module]) => [module, source]));
const styleModulesPlugin: Plugin = {
    name: "avnav-style-modules",
    enforce: "pre",
    resolveId(source, importer) {
        if (!importer || !source.startsWith(".")) return null;
        return styleModules.get(path.resolve(path.dirname(importer), source)) || null;
    },
    load(id) {
        const source = styleModuleSources.get(id);
        if (!source) return null;
        return `@import "./${path.basename(source)}";`;
    }
};


function versionPlugin(version: string): Plugin {
    const virtualModuleId = 'virtual:version'
    const resolvedVirtualModuleId = '\0' + virtualModuleId

    return {
        name: 'version', // required, will show up in warnings and errors
        resolveId(id) {
            if (id === virtualModuleId) {
                return resolvedVirtualModuleId
            }
        },
        load(id) {
            if (id === resolvedVirtualModuleId){
                return `export default "${version}";`
                }
        },
    }
}

export default defineConfig(({command, mode}) => {
    const env = loadEnv(mode, process.cwd(), "");
    const avnavVersion = createVersion(mode);
    const isProduction = mode.indexOf("production") >= 0;
    const isUnminified = mode.indexOf("-unminified") >= 0;
    const outDir = isProduction ? "build/release" : "build/debug";
    const devRoot = "/viewer/";
    const devApiTarget = env.VITE_API_TARGET || "http://localhost:8080";
    const devHost = env.VITE_DEV_HOST || "0.0.0.0";
    const devPort = Number.parseInt(env.VITE_DEV_PORT || "5173", 10);
    const outDirAbs = path.resolve(__dirname, outDir);
    const base=command === "serve" ? devRoot : "./";

    const plugins=[
        versionPlugin(avnavVersion),
        handleApiPlugin(command),
        copyStaticPlugin(outDirAbs, isProduction),
        licenseUrlPlugin(base),
        styleModulesPlugin,
        jsxInJsPlugin,
        react({
            include: /\.(js|jsx|ts|tsx)$/
        })
    ]
    const common: UserConfig = {
        base: base,
        plugins,
        worker:{
            format:'es'
        },
        publicDir: false, //command === "serve" ? false : "static",
        resolve: {
            alias: [
                {find: "React", replacement: "react"},
            ]
        },
        css: {
            modules: {
                generateScopedName: "[local]"
            },
            preprocessorOptions: {
                less: {
                    javascriptEnabled: true
                }
            }
        },
        optimizeDeps: {
            rolldownOptions: {
                // @ts-expect-error Preserve the existing loader setting during migration.
                loader: {
                    ".js": "jsx"
                }
            }
        },
        server: {
            host: devHost,
            port: Number.isNaN(devPort) ? 5173 : devPort,
            proxy: {
                "^/(?!viewer/|@vite/|@fs/|src/|node_modules/|__vite_ping).*": {
                    target: devApiTarget,
                    changeOrigin: true,
                    ws: true
                }
            },
            open: false
        },
        build: {
            outDir,
            emptyOutDir: true,
            target: browserslistToEsbuild(),
            license: {fileName: LICENSE_ASSET_PATH},
            sourcemap: !isProduction,
            minify: isUnminified ? false : undefined,
            cssMinify: isUnminified ? false : undefined,
            assetsInlineLimit: 0,
            rolldownOptions: {
                input: {
                    main: path.resolve(__dirname, "avnav_viewer.html"),
                    split:path.resolve(__dirname, "viewer_split.html"),
                    ...apiEntries
                },
                preserveEntrySignatures: 'allow-extension',
                output: {
                    entryFileNames: (chunkInfo) =>
                        chunkInfo.name in apiEntries
                            ? `${API_OUT_DIR}/[name].js`
                            : 'assets/[name]-[hash].js',

                chunkFileNames: 'assets/[name]-[hash].js',
                assetFileNames: (assetInfo) => {
                    const sources = [
                        ...(assetInfo.originalFileNames || []),
                        ...(assetInfo.names || []),
                        assetInfo.name || ""
                    ].map((entry) => entry.replaceAll("\\", "/"));
                    if (sources.some((entry) => /(^|\/)images\/icons-new\/default\/[^/]+\.(png|svg)$/i.test(entry))) return "images/default/[name][extname]";
                    if (sources.some((entry) => /(^|\/)images\/icons-new\/legacy\/[^/]+\.(png|svg)$/i.test(entry))) return "images/legacy/[name][extname]";
                    if (sources.some((entry) => /(^|\/)images\/[^/]+\.(png|svg)$/i.test(entry))) return "images/[name][extname]";
                    if (sources.some((entry)=>/.*\/*static\/[^/]*$/.test(entry))) return "[name][extname]";
                    return "assets/[name]-[hash][extname]";
                },
                },
            }
        }
    };
    return common;
});
