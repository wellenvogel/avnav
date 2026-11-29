import path from "node:path";
import {fileURLToPath} from "node:url";
import {defineConfig, loadEnv, normalizePath, transformWithOxc} from "vite";
import react from "@vitejs/plugin-react";
import generateLicense from "./collectLicense.mjs";
import {resolve,parse} from "path";
import {existsSync,readdirSync} from "fs";
import {cp, mkdir, readFile, readdir, stat, writeFile} from "node:fs/promises";


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const legacyWorkers = {
    'aisworker': './worker/aisworker.mjs',
    'maplibre-worker': {
        path: "./worker/maplibreWorkerLegacy.js",
        moduleSideEffects: "no-treeshake"
    },
};

const normalizeLegacyWorkers = (workers) => Object.entries(workers).map(([key, value]) => {
    if (typeof value === "string") {
        return {
            path: value
        };
    }
    const normalized = {
        path: value.path,
        moduleSideEffects: value.moduleSideEffects
    };
    if (!normalized.path) {
        throw new Error(`legacy worker '${key}' requires a path`);
    }
    return normalized;
});

const legacyWorkerEntries = normalizeLegacyWorkers(legacyWorkers);

function multiLegacyWorkerPlugin(workerEntries) {
    const virtualEntry = 'virtual:legacy-workers-entry';
    const resolvedVirtualEntry = '\0' + virtualEntry;
    const workerSideEffectsByPath = new Map(
        workerEntries
            .filter((entry) => entry.moduleSideEffects)
            .map((entry) => [
                normalizePath(path.resolve(__dirname, entry.path)),
                entry.moduleSideEffects
            ])
    );

    return {
        name: 'multi-legacy-workers',
        async resolveId(id, importer, options) {
            if (id === virtualEntry) return resolvedVirtualEntry;
            const normalizedImporter = importer ? normalizePath(importer.split("?")[0]) : undefined;
            const importerSideEffects = normalizedImporter ? workerSideEffectsByPath.get(normalizedImporter) : undefined;
            if (importer === resolvedVirtualEntry || importerSideEffects) {
                const resolved = await this.resolve(id, importer, {
                    ...options,
                    skipSelf: true
                });
                if (!resolved || resolved.external) return resolved;
                const normalizedId = normalizePath(resolved.id.split("?")[0]);
                const sideEffects = workerSideEffectsByPath.get(normalizedId) || importerSideEffects;
                if (sideEffects) {
                    return {
                        ...resolved,
                        moduleSideEffects: sideEffects
                    };
                }
                return resolved;
            }
        },
        load(id) {
            if (id !== resolvedVirtualEntry) return;
            return workerEntries
                .map((entry, i) => {
                    const absPath = path.resolve(__dirname, entry.path).replace(/\\/g, '/');
                    return `import w${i} from '${absPath}?worker&url'; console.log(w${i});`;
                })
                .join('\n');
        },
        moduleParsed(moduleInfo) {
            const normalizedId = normalizePath(moduleInfo.id.split("?")[0]);
            const sideEffects = workerSideEffectsByPath.get(normalizedId);
            if (sideEffects) {
                moduleInfo.moduleSideEffects = sideEffects;
            }
        },
        generateBundle(_, bundle) {
            for (const [fileName, chunk] of Object.entries(bundle)) {
                if (chunk.type === 'chunk' && chunk.isEntry) {
                    const facadeId = chunk.facadeModuleId ? normalizePath(chunk.facadeModuleId.split("?")[0]) : undefined;
                    if (facadeId && workerSideEffectsByPath.has(facadeId)) {
                        continue;
                    }
                    delete bundle[fileName];
                }
            }
        },
    };
}

const formatDate = (date) => {
    const yyyy = date.getFullYear();
    const mm = date.getMonth() < 9 ? `0${date.getMonth() + 1}` : `${date.getMonth() + 1}`;
    const dd = date.getDate() < 10 ? `0${date.getDate()}` : `${date.getDate()}`;
    const hh = date.getHours() < 10 ? `0${date.getHours()}` : `${date.getHours()}`;
    const min = date.getMinutes() < 10 ? `0${date.getMinutes()}` : `${date.getMinutes()}`;
    return `${yyyy}${mm}${dd}-${hh}${min}`;
};

const createVersion = (mode) => {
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

const handleApiPlugin=(command)=>({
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

    // PROD BUILD: Disable tree-shaking on API entry points while keeping it active for `main`
    transform(code, id) {
        if (apiEntryPaths.has(normalizePath(id))) {
            return { code, moduleSideEffects: 'no-treeshake' };
        }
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

const jsxInJsPlugin = {
    name: "jsx-in-js",
    enforce: "pre",
    async transform(code, id) {
        if (!id.endsWith(".js")) return null;
        if (id.includes("/node_modules/")) return null;
        return transformWithOxc(code, id, {
            lang: 'jsx',
            runtime: 'automatic'
        });
    }
};


function generateLicensePlugin(base) {
    const fileName='license-new.html';
    const subDirPath = `static/${fileName}`;
    //must use .js as extension to really make vite and rolldown
    //handle this as normal js to make the generated code working
    const resolvedVirtualId = '\0' + 'virtual:license.js';

    // Your time-consuming HTML generator (supports sync or async)
    const generateHtml = async () => {
        const data=generateLicense();
        return data;
    };

    // Cache the Promise so it runs only once, even if requested concurrently
    let cachedHtmlPromise = null;
    const getHtmlOnce = () => {
        if (!cachedHtmlPromise) {
            cachedHtmlPromise = Promise.resolve(generateHtml());
        }
        return cachedHtmlPromise;
    };

    return {
        name: 'license-plugin',
        enforce: 'pre',

        // Optional: Kick off generation immediately when dev server starts
        // (Remove buildStart if you prefer lazy generation on the first browser request)
        /*
        buildStart() {
            if (this.meta.watchMode) {
                getHtmlOnce();
            }
        },
        */
        configureServer(server) {
            const devPrefix = base === './' || base === '.' ? '/' : base;
            const routePath = `${devPrefix.replace(/\/$/, '')}/${subDirPath}`;

            server.middlewares.use(async (req, res, next) => {
                const reqPath = req.url?.split('?')[0];

                if (reqPath === routePath) {
                    try {
                        const html = await getHtmlOnce();
                        res.setHeader('Content-Type', 'text/html');
                        res.end(html);
                    } catch (err) {
                        cachedHtmlPromise = null; // Allow retry on error
                        next(err);
                    }
                    return;
                }
                next();
            });
        },

        resolveId(id) {
            if (id.endsWith(`${subDirPath}?url`)) {
                return resolvedVirtualId;
            }
        },

        async load(id) {
            if (id === resolvedVirtualId) {
                if (this.meta.watchMode) {
                    // DEV MODE: Return the dev middleware path
                    const cleanBase = base.endsWith('/') ? base : `${base}/`;
                    return `export default ${JSON.stringify(`${cleanBase}${subDirPath}`)};`
                }
                const refId = this.emitFile({
                    type: 'asset',
                    fileName: fileName,
                    source: await getHtmlOnce(),
                });
                return `export default import.meta.ROLLUP_FILE_URL_${refId};`;
            }
        },
    };
}

const replaceSuffix = (content, suffix) => content
    .replace(/SUFFIX=1/g, `SUFFIX='${suffix}'`)
    .replace(/_SFX=1/g, `_SFX=${suffix}`);

const copyEntries = async (src, dst, options = {}) => {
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

const transformStaticFiles = async (srcDir, dstDir, suffix) => {
    if (!existsSync(srcDir)) return;
    const entries = await readdir(srcDir, {withFileTypes: true});
    for (const entry of entries) {
        const src = path.join(srcDir, entry.name);
        const dst = path.join(dstDir, entry.name);
        if (entry.isDirectory()) {
            await mkdir(dst, {recursive: true});
            await transformStaticFiles(src, dst, suffix);
            continue;
        }
        if (entry.name === "avnav_viewer.html") continue;
        const info = await stat(src);
        if (!info.isFile()) continue;
        const content = await readFile(src, "utf-8");
        await mkdir(path.dirname(dst), {recursive: true});
        await writeFile(dst, replaceSuffix(content, suffix));
    }
};

const buildParityPlugin = (outDir, isProduction, avnavVersion) => ({
    name: "avnav-build-parity",
    apply: "build",
    async closeBundle() {
        const staticDir = path.resolve(__dirname, "static");

        await transformStaticFiles(staticDir, outDir, avnavVersion);
        await copyEntries(path.resolve(__dirname, "layout"), path.join(outDir, "layout"));
        await copyEntries(path.resolve(__dirname, "settings"), path.join(outDir, "settings"));
        await copyEntries(path.resolve(__dirname, "../sounds/1-minute-of-silence.mp3"), path.join(outDir, "sounds/1-minute-of-silence.mp3"));
        await copyEntries(path.resolve(__dirname, "demo"), path.join(outDir, "demo"), {match: (entry) => /\.xml$/i.test(entry)});
        await copyEntries(path.resolve(__dirname, "images"), path.join(outDir, "images"), {match: (entry) => /\.(png|svg)$/i.test(entry)});
        await copyEntries(path.resolve(__dirname, "images/icons-new/default"), path.join(outDir, "images/default"), {match: (entry) => /\.(png|svg)$/i.test(entry)});
        await copyEntries(path.resolve(__dirname, "images/icons-new/legacy"), path.join(outDir, "images/legacy"), {match: (entry) => /\.(png|svg)$/i.test(entry)});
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
const styleModulesPlugin = {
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


function versionPlugin(version) {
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
                console.log("version plugin:",version);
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
    const isLegacyWorkers = mode.indexOf('legacy-workers') >= 0;
    const base=command === "serve" ? devRoot : "./";

    const plugins=[
        versionPlugin(avnavVersion),
        handleApiPlugin(command),
        buildParityPlugin(outDirAbs, isProduction, avnavVersion),
        styleModulesPlugin,
        jsxInJsPlugin,
        react({
            include: /\.(js|jsx|ts|tsx)$/
        })
    ]
    const common= {
        base: base,
        plugins: [...plugins,generateLicensePlugin(base)],
        worker:{
            format:'es'
        },
        publicDir: command === "serve" ? false : "static",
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
            esbuildOptions: {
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
            target: "es2018",
            sourcemap: !isProduction,
            minify: isUnminified ? false : undefined,
            cssMinify: isUnminified ? false : undefined,
            assetsInlineLimit: 0,
            rolldownOptions: {
                input: {
                    main: path.resolve(__dirname, "avnav_viewer.html"),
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
                    return "assets/[name]-[hash][extname]";
                },
                },
            }
        }
    };
    if (isLegacyWorkers){
        const config={
            ...common,
            publicDir: false,
            plugins: [...plugins,multiLegacyWorkerPlugin(legacyWorkerEntries)],
            worker:{
                format: "iife",
                rolldownOptions:{
                    output:{
                        entryFileNames: '[name].cjs'
                    }
                }
            },
            build:{
                ...common.build,
                emptyOutDir: false,
                outDir: outDir+"/assets/legacy",
                rolldownOptions:{
                    input: 'virtual:legacy-workers-entry'
                }
            }
        }
        return config;
    }
    return common;
});
