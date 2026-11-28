/**
 * legacy wrapper to force the worker loaded non-module
 */
import * as maplibreWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs";

// keep a concrete runtime reference so this entry cannot be tree-shaken away
self.__maplibreWorkerLegacy = maplibreWorker;