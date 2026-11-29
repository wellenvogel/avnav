import setMapLibreWorker from "./util/maplibreWorker";
import "./style/avnav_viewer_new.less";
import main from "./avnav_viewer.js";
//ensure all necessary files from static and images are bundled
//their target name handling is done in the build config at targetFileNames
import.meta.glob(['./static/*json',
        './static/user.css',
        './static/user.mjs',
        './static/*split*',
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
        await import("./util/legacy-polyfills.js");
    }
    setMapLibreWorker();
    main();
};

bootstrap();
