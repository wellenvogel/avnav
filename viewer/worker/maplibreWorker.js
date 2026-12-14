import {setWorkerUrl} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import base from "../base";
export default () => {
    base.log('maplibre worker url',workerUrl);
    setWorkerUrl(workerUrl);
}