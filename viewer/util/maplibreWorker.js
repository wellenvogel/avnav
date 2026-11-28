import {setWorkerUrl} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {supportsModuleWorkers} from "./helper";
import base from "../base";
const legacyWorker='legacy/maplibreWorkerLegacy.cjs';
export default () => {
    const legacyWorkerUrl = new URL(legacyWorker, import.meta.url).href;
    const usedUrl=supportsModuleWorkers()?workerUrl:legacyWorkerUrl;
    base.log('maplibre worker url',usedUrl);
    setWorkerUrl(usedUrl);
}