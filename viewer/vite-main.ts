/// <reference types="vite/types/importMeta.d.ts" />

// @ts-expect-error This JavaScript module has no type declarations yet.
import setMapLibreWorker from "./worker/maplibreWorker";
import "./style/avnav_viewer_new.less";
// @ts-expect-error This JavaScript module has no type declarations yet.
import main from "./avnav_viewer.jsx";
//ensure all necessary files from static and images are bundled
//their target name handling is done in the build config at targetFileNames
import.meta.glob(['./static/*json',
        './static/user.css',
        './static/user.mjs',
        './images/icons-new/legacy/*',
        './images/icons-new/default/*',
        './images/*'
    ],
    {
        query:'?url',
        import: 'default',
        eager: true,
    })



const needLegacyPolyfills = () =>
    typeof globalThis === "undefined" ||
    typeof Promise.allSettled !== "function" ||
    typeof Object.fromEntries !== "function";

const bootstrap = async () => {
    if (needLegacyPolyfills()) {
        // @ts-expect-error This JavaScript module has no type declarations yet.
        await import("./util/legacy-polyfills.js");
    }
    setMapLibreWorker();
    main();
};

bootstrap();
