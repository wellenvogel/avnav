/**
 * Created by andreas on 03.05.14.
 */


import navobjects from '../nav/navobjects';
import AisLayer from './aislayer';
import NavLayer from './navlayer';
import TrackLayer from './tracklayer';
import RouteLayer from './routelayer';
import {Drawing, DrawingPositionConverter} from './drawing';
import Formatter from '../util/formatter';
import keys, {KeyHelper} from '../util/keys.ts';
import globalStore from '../util/globalstore.ts';
import base from '../base.ts';
import northImage from '../images/nadel_mit.png';
import {KeyComponents} from '../util/keyhandler.ts';
import AvNavChartSource from './avnavchartsource.js';
import GpxChartSource from './gpxchartsource.js';
import CryptHandler from './crypthandler.js';
import {
    Map as olMap, View as olView,
    Feature as olFeature,
} from 'ol';
import * as olExtent from 'ol/extent';
import * as olInteraction from 'ol/interaction';
import EventType from "ol/events/EventType";
import {Polygon as olPolygonGemotery, Point as olPointGeometry} from 'ol/geom';
import {Vector as olVectorSource, XYZ as olXYZSource} from 'ol/source';
import {Vector as olVectorLayer} from 'ol/layer';
import {GeoJSON as olGeoJSONFormat} from 'ol/format';
import {Style as olStyle, Circle as olCircle, Stroke as olStroke, Fill as olFill} from 'ol/style';
import * as olTransforms from 'ol/proj/transforms';
import {ScaleLine as olScaleLine} from 'ol/control';
import {shared as IconImageCache} from 'ol/style/IconImageCache';
import OverlayConfig, {fetchOverlayConfig} from "./overlayconfig";
import KmlChartSource from "./kmlchartsource";
import GeoJsonChartSource from "./geojsonchartsource";
import pepjsdispatcher from '@openlayers/pepjs/src/dispatcher';
import pepjstouch from '@openlayers/pepjs/src/touch';
import pepjsmouse from '@openlayers/pepjs/src/mouse';
import remotechannel, {COMMANDS} from "../util/remotechannel";
import {MouseWheelZoom} from "ol/interaction";
import UserLayer from './userlayer';
import LocalStorage, {STORAGE_NAMES} from '../util/localStorageManager';
import {
    BaseFeatureInfo,
    ChartFeatureInfo, FeatureInfo,
    RouteFeatureInfo,
    TrackFeatureInfo,
    WpFeatureInfo
} from "./featureInfo";
import Leavehandler from "../util/leavehandler";
import {avitem, getav, setav} from "../util/helper";
import {checkZoomBounds, PMTILESPROTO} from "./chartlayers";
import {addProtocol} from "maplibre-gl";
import {Protocol} from "pmtiles";
import {EventTypes} from "./maptypes";
import keyhandler from "../util/keyhandler.ts";
import baseLayerUrl from '../static/countries-110m.json?url';
import {getExtensionForView} from "../util/itemFunctions";


const AV_SOURCEIDX='sourceIndex'; //avitem being set at each layer

const EVENTLOG=false;

class Context {
    constructor() {
        this.width = undefined;
        this.height = undefined;
        this.context = undefined;
    }

    check(width, height, opt_clear) {
        if (width === this.width && height === this.height) {
            if (opt_clear) this.clear()
            return;
        }
        this.width = width;
        this.height = height;
        let canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        this.context = canvas.getContext('2d');
    }

    clear() {
        if (!this.context) return;
        this.context.canvas.width = this.width;
    }
}
export const LOCK_MODES={
    off:0,
    current: 1,
    center: 2
}

class MapBorders{
    KEYS=['left', 'right','bottom','top','leftTop']; //leftTop is special as the left widget container grows from bottom
    constructor(options) {
        const {left,right,top,bottom}=options||{};
        this.reset();
        this.assign({left:left,right:right,top:top,bottom:bottom});
    }
    set(k,obj){
        if (obj[k] == null) return false;
        const equals=this[k]===obj[k];
        if (equals) return false;
        this[k]=obj[k];
        return true;
    }
    reset(){
        let changed=false;
        const obj={};
        for (const k of this.KEYS){
            obj[k]=0;
            if (this.set(k,obj)){ changed=true; }
        }
        return changed;
    }
    assign(values){
        if (! values) return false;
        let rt=false;
        for (const k of this.KEYS){
            if (this.set(k,values)){
                rt=true;
            }
        }
        return rt;
    }
}

/**
 * the holder for our olmap
 * the holer remains alive all the time whereas the map could be recreated on demand
 * @constructor
 */
class MapHolder extends DrawingPositionConverter {

    constructor() {
        super();
        this.lazyInits=[];
        const lazyHelper=(item)=>{
            if (item && typeof item.initFunction === 'function'){
                this.lazyInits.push(item)
            }
            return item;
        }
        /** @private
         * @type {Map}
         * */
        this.olmap = null;


        this.defaultDiv = document.createElement('div');


        /**
         * course up display
         * @type {boolean}
         */
        this.courseUp = false;
        this.transformFromMap = olTransforms.get("EPSG:3857", "EPSG:4326");
        this.transformToMap = olTransforms.get("EPSG:4326", "EPSG:3857");
        this.mapEventSubscriptionId = 0;
        /**
         * list of subscriptions
         * @private
         * @type {{}}
         */
        this.mapEventSubscriptions = {};
        this.userLayerContext = new Context();
        this.aislayer = lazyHelper(new AisLayer(this));
        this.navlayer = lazyHelper(new NavLayer(this));
        this.tracklayer = lazyHelper(new TrackLayer(this));
        this.routinglayer = lazyHelper(new RouteLayer(this));
        this.userLayer = lazyHelper(new UserLayer(this));
        this.minzoom = 32;
        this.mapMinZoom = 32; //for checking in autozoom - differs from minzoom if the baselayer is active
        this.maxzoom = 0;
        this.mapBorders=new MapBorders();
        /**
         * the point we use to center the map
         * we always use the boatOffset to set the center
         * i.e. the reference point is the point at the boat position
         * if not lock the boatOffset will be reset
         * @type {olCoordinate}
         */
        this.referencePoint = [0, 0];
        /**
         * the boat position on the display in percent
         * @type {{x: number, y: number}}
         */
        this.boatOffset = {
            x: 50,
            y: 50
        }
        this.zoom = -1;
        this.lastCenter = [-1, -1]; //center in map coordinates to check for changes in onpostrender
        this.requiredZoom = -1;
        this.forceZoom = false; //temporarily overwrite autozoom
        this.mapZoom = -1; //the last zoom we required from the map
        try {
            let currentView = LocalStorage.getItem(STORAGE_NAMES.CENTER);
            if (currentView) {
                let decoded = JSON.parse(currentView);
                this.referencePoint = decoded.center;
                this.zoom = decoded.zoom;
                this.requiredZoom = decoded.requiredZoom || this.zoom;
                if (decoded.boatOffset) {
                    this.boatOffset = {x: decoded.boatOffset.x, y: decoded.boatOffset.y}; //try to avoid later errors
                }
            }
        } catch (e) {
        }

        /**
         * @private
         * @type {Drawing}
         */
        this.drawing = new Drawing(this, globalStore.getData(keys.properties.style.useHdpi, false));

        this.northImage = new Image();
        this.northImage.src = northImage;
        /**
         * is the routing display visible? (no AIS selection...)
         * @private
         * @type {boolean}
         */
        this.routingActive = false;

        this.needsRedraw = false;
        this.storeKeys = KeyHelper.flattenedKeys(keys.nav.gps).concat(
            KeyHelper.flattenedKeys(keys.nav.center),
            KeyHelper.flattenedKeys(keys.nav.wp),
            KeyHelper.flattenedKeys(keys.nav.anchor),
            KeyHelper.flattenedKeys(keys.nav.track),
            KeyHelper.flattenedKeys(keys.nav.display),
            KeyHelper.flattenedKeys(keys.map.activeMeasure)
        );
        this.userKeys = {};
        globalStore.register(() => this.navEvent(), this.storeKeys);
        globalStore.register(() => {
            this.drawing.setUseHdpi(globalStore.getData(keys.properties.style.useHdpi, false));
            this.needsRedraw = true;
        }, keys.gui.global.propertySequence);
        globalStore.register(() => {
            let isEditing = globalStore.getData(keys.gui.global.layoutEditing);
            if (isEditing) {
                this.setCourseUp(false);
                this.setGpsLock(LOCK_MODES.off);
            }
        }, keys.gui.global.layoutEditing);
        globalStore.register(() => {
            this.gpsLocked = globalStore.getData(keys.map.lockPosition,LOCK_MODES.off);
        }, keys.map.lockPosition);
        /**
         * locked to GPS
         * @type {number}
         * @private
         */
        this.gpsLocked = globalStore.getData(keys.map.lockPosition,LOCK_MODES.off);

        globalStore.register(() => {
            this.updateSize();
        }, keys.gui.global.windowDimensions);

        /**
         *
         * @type {ChartSourceBase}
         * @private
         */
        this._baseChart = undefined;
        /**
         * the list of currently active sources (index 0: base, othe: overlays)
         * @type {Array}
         * @private
         */
        this.sources = [];
        /**
         * @private
         * @type {OverlayConfig}
         */
        this.overlayConfig = new OverlayConfig();

        /**
         * last div used in loadMap
         * @type {undefined}
         * @private
         */
        this._lastMapDiv = undefined;
        /**
         * last sequence query time
         * @type {undefined}
         * @private
         */
        this._lastSequenceQuery = 0;

        this.warnings={};
        globalStore.storeData(keys.map.courseUp, this.courseUp);
        this.timer = undefined;
        this.registrations=[];
        this.registerKeyHandler();
        this.remoteChannel = remotechannel;
        this.remoteChannel.subscribe(COMMANDS.setChart, (chartmsg) => {
            try {
                let entry = JSON.parse(chartmsg);
                this.setChartEntry(entry, true);
            } catch (e) {
                base.log("unable to decode chartEntry");
            }
        })
        this.remoteChannel.subscribe(COMMANDS.setCenter, (msg) => {
            if (this.isInUserActionGuard()) return;
            this.mapUserAction();
            try {
                if (! this.getGpsLock() || globalStore.getData(keys.properties.mapLockMove)) {
                    let center = new navobjects.Point();
                    let json = JSON.parse(msg);
                    center.fromPlain(json)
                    let coordinates = this.pointToMap(center.toCoord());
                    if (coordinates.length === 2) {
                        const view = this.getView();
                        if (view) view.setCenter(coordinates);
                    }
                }
            } catch (e) {
            }
        });
        this.remoteChannel.subscribe(COMMANDS.setZoom, (msg) => {
            if (this.isInUserActionGuard()) return;
            try {
                let nz = parseFloat(msg);
                this.setZoom(nz);
            } catch (e) {
            }
        })
        this.remoteChannel.subscribe(COMMANDS.courseUp, (msg) => {
            if (this.isInUserActionGuard()) return;
            try {
                this.setCourseUp(msg === 'true', true);
            } catch (e) {
            }
        })
        this.remoteChannel.subscribe(COMMANDS.lock, (msg) => {
            if (this.isInUserActionGuard()) return;
            let lockMode=msg;
            if (lockMode === 'true') lockMode=LOCK_MODES.center;
            if (lockMode === 'false') lockMode=LOCK_MODES.off;
            lockMode=parseInt(lockMode);
            try {
                this.setGpsLock(lockMode, true,true);
            } catch (e) {
            }
        })
        /**
         * registered guards will be called back on some handled map events (click,dblclick) with the event type
         * this call is synchronous
         * @private
         * @type {*[]}
         */
        this.eventGuards = [];

        /**
         * pepjs polyfill handling for converting touch events to pointer events
         * we need to handle this somehow by our own
         * @type {undefined}
         */
        this.evDispatcher = undefined;
        /**
         * timestamp of the last user action that we detected
         * will be used to guard the remote control stuff
         * only send out map move/center within guard time
         * do not accept remote actions during guard time
         * @type {number}
         */
        this.lastUserAction = 0;
        /**
         * any "real" map user action like move, drag, click
         * this will be used to allow for moving the center when locked
         * @type {number}
         */
        this.inMapUserAction = 0;
        this.mapUserActionTimer=undefined;
        this.scaleControl = undefined;
        this.lastRender = undefined;
        this.saveCenterTimer=undefined;
        Leavehandler.subscribe(()=>{
            this.saveCenter(true);
        })
        /**
         * remember the currently active touch targets
         * to ignore pointerevents with pinterType mouse
         * while touch actions are ongoing.
         * see https://github.com/wellenvogel/avnav/issues/549
         * @type {*[]}
         * @private
         */
        this._lastTouches=[];
        /**
         * keep the last map viewport that we used to register
         * our event handlers BEFORE any map handlers
         * @type {undefined}
         * @private
         */
        this._lastEventDiv=undefined;
    }
    registerKeyHandler(){
        const actions={
            zoomIn:()=>this.changeZoom(+1),
            zoomOut:()=>this.changeZoom(-1),
            lockGps:()=>{this.userAction();this.setGpsLock(LOCK_MODES.center)},
            unlockGps:()=>{this.userAction();this.setGpsLock(LOCK_MODES.off)},
            toggleGps:()=>{
                this.userAction();
                this.setGpsLock((this.getGpsLock()===LOCK_MODES.off)?LOCK_MODES.center:LOCK_MODES.off)
            },
            left:()=>this.moveCenterPercentKey(-10, 0),
            right:()=>this.moveCenterPercentKey(10, 0),
            up:()=>this.moveCenterPercentKey(0, -10),
            down:()=>this.moveCenterPercentKey(0, 10),
            toggleCourseUp:()=>{
                this.userAction();
                this.setCourseUp(!this.getCourseUp())
            },
            centerToGps:()=>{
                this.userAction();
                this.centerToGps()
            }
        }
        this.registrations= [keyhandler.registerHandlerObject(KeyComponents.MAP,actions)];
    }
    deregisterKeyHandler(){
        for (const reg of this.registrations){
            keyhandler.deregisterHandler(reg);
        }
        this.registrations=[];
    }
    logError(key,...error){
        if (!error || (Array.isArray(error) && error.length<1)) {
            if (this.warnings[key]){
                base.log(`mapholder error ${key} cleared`);
                delete this.warnings[key];
            }
            return;
        }
        if (this.warnings[key]){ return}
        this.warnings[key]=true;
        base.error(`mapholder ${key}`,...error);
    }
    updateStoreKeys(newKeys, page, name) {
        if (page !== undefined && name !== undefined) {
            if (newKeys) {
                if (!this.userKeys[page]) this.userKeys[page] = {};
                this.userKeys[page][name] = KeyHelper.flattenedKeys(newKeys);
            } else {
                if (this.userKeys[page]) {
                    delete this.userKeys[page][name];
                }
            }
        }
        let addKeys = [];
        for (let p in this.userKeys) {
            for (let n in this.userKeys[p]) {
                let flat = this.userKeys[p][n];
                if (!flat) continue;
                flat.forEach((k) => {
                    if (addKeys.indexOf(k) < 0 && this.storeKeys.indexOf(k) < 0) {
                        addKeys.push(k);
                    }
                });
            }
        }
        globalStore.register(() => this.navEvent(), this.storeKeys.concat(addKeys));
    }

    setBorders(borders){
        let changed=false;
        if (! borders){
            changed=this.mapBorders.reset();
            changed=this.mapBorders.reset();
        }
        else {
            changed = this.mapBorders.assign(borders);
        }
        if (changed) {
            this._callHandlers({type:EventTypes.MAPBORDERS,values:{...this.mapBorders}})
        }
    }

    /**
     * register for map events
     * @param callback a callback function, will be called with data and topic
     *        data is {type:EventTypes,...}
     *        return true if the event has been consumed
     * @returns {number} a token to be used for unsubscribe
     */
    subscribe(callback) {
        for (let k in this.mapEventSubscriptions) {
            if (this.mapEventSubscriptions[k] === callback) return k;
        }
        let id = this.mapEventSubscriptionId++;
        this.mapEventSubscriptions[id] = callback;
        return id;
    }

    _callHandlers(eventData) {
        for (let k in this.mapEventSubscriptions) {
            let rt = this.mapEventSubscriptions[k](eventData);
            if (rt) return rt;
        }
        return false;
    }

    /**
     * deregister from map events
     * @param token - the value obtained from register
     */
    unsubscribe(token) {
        if (token === undefined) return;
        delete this.mapEventSubscriptions[token];
    }

    /**
     * @inheritDoc
     * @param {olCoordinate} point
     * @returns {olCoordinate}
     */
    coordToPixel(point) {
        return this.olmap.getPixelFromCoordinate(point);
    }

    /**
     * @inheritDoc
     * @param {Coordinate} pixel
     * @returns {Coordinate}
     */
    pixelToCoord(pixel) {
        return this.olmap.getCoordinateFromPixel(pixel);
    }

    /**
     * get the 2Dv view
     * @returns {View}
     */

    getView() {
        if (!this.olmap) return null;
        let mview = this.olmap.getView();
        return mview;
    }

    /**
     * get the current map zoom level
     * @returns {number|Number|*}
     */
    getZoom() {
        let v = this.olmap ? this.olmap.getView() : undefined;
        if (!v) return {required: this.requiredZoom, current: this.zoom};
        return {required: this.requiredZoom, current: v.getZoom()};
    }

    /**
     * reset any pending user action
     * and compute the current boat offset
     */
    leavePageAction(){
        if (this.mapUserActionTimer){
            window.clearTimeout(this.mapUserActionTimer);
            this.mapUserActionTimer=undefined;
        }
        this.inMapUserAction=false;
        const p=new navobjects.Point();
        p.fromCoord(this.referencePoint);
        this.setBoatOffset(p);
    }
    /**
     * just allow to move the map
     * but without really activating a user action
     */
    mapUserAction() {
        if (this.mapUserActionTimer !== undefined) {
            window.clearTimeout(this.mapUserActionTimer);
            this.mapUserActionTimer = undefined;
        }
        if (globalStore.getData(keys.properties.mapLockMove)) {
            this.inMapUserAction = true;
            this.mapUserActionTimer = window.setTimeout(() => {
                this.inMapUserAction = false;
                if (globalStore.getData(keys.properties.mapLockMove) && this.getGpsLock()) {
                    let gps = globalStore.getMultiple(keys.nav.gps);
                    if (gps.valid) {
                        this.setBoatOffset(gps);
                    }
                    this.referencePoint = [gps.lon, gps.lat];
                    //we assume that the map now has already reached it's final position
                    //so send the center to remote
                    let view = this.getView();
                    if (view) {
                        const centerPoint = this.fromMapToPoint(view.getCenter());
                        this.sendReference(centerPoint);
                    }
                    this.saveCenter();
                }
            }, globalStore.getData(keys.properties.remoteGuardTime, 2) * 1000)
        }
    }
    userAction(opt_map) {
        let ts = (new Date()).getTime();
        this.lastUserAction = ts;
        if (opt_map) {
            this.mapUserAction()
        }
        return true;
    }

    isInUserActionGuard(opt_map) {
        if (opt_map) return this.inMapUserAction;
        let now = (new Date()).getTime();
        let compare = opt_map ? this.inMapUserAction : this.lastUserAction;
        return now <= (compare + globalStore.getData(keys.properties.remoteGuardTime, 2) * 1000);
    }

    /**
     * render the map to a new div
     * @param div if null - render to a default div (i.e. invisible)
     */
    renderTo(div) {
        if (this.timer && !div) {
            window.clearInterval(this.timer);
            this.timer = undefined;
        }
        if (! div){
            this.deregisterKeyHandler();
            if (this._lastMapDiv){
                this.saveCenter(true);
            }
        }
        else{
            if (this.registrations.length === 0){
                this.registerKeyHandler();
            }
        }
        this._lastMapDiv = div;
        if (!this.olmap) return;
        this._callHandlers({type: div ? EventTypes.SHOWMAP : EventTypes.HIDEMAP});
        let mapDiv = div || this.defaultDiv;
        if (this.olmap.getTarget() !== mapDiv) {
            this.olmap.setTarget(mapDiv);
        }
        if (!this.timer && div) {
            this.timer = window.setInterval(() => {
                this.timerFunction()
            }, 1000)
        }
        if (div) {
            if (!window.PointerEvent) {
                let viewport = document.querySelectorAll('.ol-viewport')[0];
                if (viewport) {
                    if (!this.evDispatcher) {
                        this.evDispatcher = pepjsdispatcher;
                        if ('ontouchstart' in window) {
                            this.evDispatcher.registerSource('touch', pepjstouch);
                        } else {
                            this.evDispatcher.registerSource('mouse', pepjsmouse);
                        }
                    }
                    if (!viewport.hasAttribute('touch-action')) {
                        viewport.setAttribute('touch-action', 'none');
                    }
                    base.log("register map in pepjs");
                    this.evDispatcher.register(document.querySelectorAll('.map')[0]);
                }
            }
            let baseVisible = globalStore.getData(keys.properties.layers.base, false);
            this.olmap.getLayers().forEach((layer) => {
                if (getav(layer).isBase) {
                    layer.setVisible(baseVisible);
                }
            })
        } else {
            if (this.evDispatcher) {
                let oldMap = document.querySelectorAll('.map')[0];
                if (oldMap) {
                    base.log("unregister map in pepjs");
                    this.evDispatcher.unregister(oldMap);
                }
            }
        }
        this.updateSize();
    }

    setRedraw(on){
        this.needsRedraw=!!on;
    }

    setChartEntry(entry, opt_noRemote) {
        //set the new base chart
        const baseClass = this.findChartSourceForItem({...entry,type:'chart'});
        this._baseChart = new baseClass(this, {...entry, type: 'chart', enabled: true, baseChart: true})
        try {
            const dp=this._baseChart.getName();
            LocalStorage.setItem(STORAGE_NAMES.LASTCHART, undefined, JSON.stringify({key:this._baseChart.getChartKey(),name:dp}));
        } catch (e) {
        }
        globalStore.storeData(keys.gui.global.chartEntrySequence,
            globalStore.getData(keys.gui.global.chartEntrySequence,0)+1);
        if (!opt_noRemote) {
            try {
                this.remoteChannel.sendMessage(COMMANDS.setChart + " " + JSON.stringify(entry));
            } catch (e) {
            }
        }
    }

    getLastChartKey() {
        let rt;
        try {
            rt = LocalStorage.getItem(STORAGE_NAMES.LASTCHART);
            if (! rt && LocalStorage.hasPrefix()) {
                rt=LocalStorage.getItem(STORAGE_NAMES.LASTCHART,undefined,true);
                if (rt){
                    LocalStorage.setItem(STORAGE_NAMES.LASTCHART,undefined,rt);
                }
            }
            if (rt){
                rt=JSON.parse(rt);
            }
            return rt;
        } catch (e) {
        }
    }

    async prepareSourcesAndCreate(newSources) {
        for (let k in this.sources) {
            await this.sources[k].destroy();
        }
        if (newSources) {
            this.sources = newSources;
        }
        CryptHandler.resetHartbeats();
        if (this.sources.length < 1) {
            throw new Error("no sources");
        }
        //now trigger all prepares
        const prepares = [];
        for (let k in this.sources) {
            prepares.push(this.sources[k].prepare());
        }
        const done = await Promise.all(prepares);
        this.sources.forEach((source) => {
            if (!source.isReady()) {
                throw new Error(source.getName() + " not ready");
            }
        })
        this.showOverlays();
        this.initMap();
        return true;
    }
    findChartSourceForItem(item){
        if (! item) item={};
        if (item.type === 'chart') return AvNavChartSource;
        const ext=getExtensionForView(item);
        if (ext === 'gpx'){
            return GpxChartSource;
        }
        if (ext === 'kml' || ext === 'kmz'){
            return KmlChartSource;
        }
        if (ext === 'geojson'){
            return GeoJsonChartSource;
        }
        throw new Error("unknown overlay extension "+ext);
    }

    getBaseChart() {
        if (!this.sources || this.sources.length < 1) return;
        for (let i = 0; i < this.sources.length; i++) {
            if (this.sources[i].getConfig().baseChart) {
                return this.sources[i];
            }
        }
    }

    loadMap() {
        return new Promise((resolve, reject) => {
            let chartSource = this._baseChart;
            if (!chartSource) {
                reject("chart not set");
            }
            if (! chartSource.hasValidConfig()) {
                reject("no map selected");
                return;
            }
            let oldBase = this.getBaseChart();
            let resetOverrides = this.needsRedraw;
            if (this.sources.length < 1 ||
                (oldBase && oldBase.getChartKey() !== chartSource.getChartKey())) {
                //new chart - forget all local overlay overrides
                resetOverrides = true;
            }
            let newSources = [];
            let prepareAndCreate = (newSources) => {
                this.prepareSourcesAndCreate(newSources)
                    .then((res) => {
                        if (resetOverrides) this.showOverlays(); //update all sources with existing config
                        this._callHandlers({type: EventTypes.RELOAD});
                        resolve(res)
                    })
                    .catch((error) => {
                        reject(error)
                    });
            };
            let checkChanges = () => {
                if (this.needsRedraw) {
                    this.needsRedraw = false;
                    prepareAndCreate(newSources);
                    return;
                }
                if (this.sources.length !== newSources.length) {
                    prepareAndCreate(newSources);
                    return;
                }
                for (let i = 0; i < this.sources.length; i++) {
                    if (!this.sources[i].isEqual(newSources[i])) {
                        prepareAndCreate(newSources);
                        return;
                    }
                }
                this.renderTo(this._lastMapDiv);
                this._callHandlers({type: EventTypes.LOAD});
                resolve(0);
            };
            if (!globalStore.getData(keys.gui.capabilities.uploadOverlays)) {
                this.overlayConfig = new OverlayConfig();
                newSources.push(chartSource);
                checkChanges();
                return;
            }
            fetchOverlayConfig(chartSource.chartEntry, true)
                .then((overlayConfig) => {
                    if (! overlayConfig) {
                        throw new Error("no overlay config");
                    }
                    this.overlayConfig = overlayConfig;
                    let overlays = this.overlayConfig.getOverlayList();
                    overlays.forEach((overlay) => {
                        if (overlay.type === 'base') {
                            newSources.push(chartSource);
                            return;
                        }
                        if (overlay.error) {
                            return;
                        }
                        const overlaySourceClass = this.findChartSourceForItem(overlay);
                        if (overlaySourceClass) newSources.push(new overlaySourceClass(this, overlay));
                    });
                    checkChanges();
                })
        })
    }


    showOverlays() {
        for (let i = 0; i < this.sources.length; i++) {
            let source = this.sources[i];
            source.resetVisible();
        }
    }

    hideOverlays(){
        for (let i = 0; i < this.sources.length; i++) {
            let source = this.sources[i];
            if (!source.isBaseChart()) source.hide();
        }
    }

    overlayStatus(){
        let existing=0;
        let disabled=0;
        for (let i = 0; i < this.sources.length; i++) {
            let source = this.sources[i];
            if (!source.isBaseChart()) {
                if (source.isConfiguredVisible()) {
                    existing++;
                }
                if (source.isHidden()) disabled++;
            }
        }
        return [existing,disabled];
    }


    getBaseLayer(visible) {
        const styles = {
            'MultiPolygon': new olStyle({
                stroke: new olStroke({
                    color: 'blue',
                    width: 1
                }),
                fill: new olFill({
                    color: 'rgba(0, 0, 255, 0.1)'
                })
            }),
            'Polygon': new olStyle({
                stroke: new olStroke({
                    color: 'blue',
                    width: 1
                }),
                fill: new olFill({
                    color: 'rgba(0, 0, 255, 0.1)'
                })
            })
        };

        const styleFunction = (feature) => {
            return styles[feature.getGeometry().getType()];
        };
        const vectorSource = new olVectorSource({
            format: new olGeoJSONFormat(),
            url: baseLayerUrl,
            wrapX: true
        });

        const vectorLayer = new olVectorLayer({
            source: vectorSource,
            style: styleFunction,
            visible: visible
        });
        setav(vectorLayer,{isBase: true});
        return vectorLayer;
    }

    getMapOutlineLayer(layers, visible) {
        let style = new olStyle({
            stroke: new olStroke({
                color: 'red',
                width: 2
            })
        });

        let source = new olVectorSource({
            wrapX: true
        });
        let hasExtent = false;
        if (layers && layers.length > 0) {
            let extent = olExtent.createEmpty();
            layers.forEach((layer) => {
                const e=getav(layer).extent;
                if (e){
                    hasExtent = true;
                    extent = olExtent.extend(extent, e);
                }
            });
            if (hasExtent) {
                let feature = new olFeature(new olPolygonGemotery([
                    [
                        olExtent.getBottomLeft(extent),
                        olExtent.getBottomRight(extent),
                        olExtent.getTopRight(extent),
                        olExtent.getTopLeft(extent)

                    ]
                ]));
                feature.setStyle(style);
                source.addFeature(feature);
            }
        }
        let vectorLayer = new olVectorLayer({
            source: source,
            visible: visible
        });
        setav(vectorLayer,{isBase: true});
        return vectorLayer;
    }

    updateStateControl() {
        if (this.scaleControl) {
            this.olmap.removeControl(this.scaleControl);
            this.scaleControl = undefined;
        }
        if (globalStore.getData(keys.properties.layers.scale, false)) {
            this.scaleControl = new olScaleLine({
                    units: 'nautical',
                    steps: 4,
                    bar: true,
                    text: globalStore.getData(keys.properties.mapScaleBarText, true),
                    minWidth: 140
                }
            );
        }
        if (this.scaleControl) {
            this.olmap.addControl(this.scaleControl);
        }
    }

    clampZoom(zoom){
        if (zoom < this.minzoom) return this.minzoom;
        if (zoom > this.maxzoom) return this.maxzoom;
        return zoom;
    }

    getMapLayerNames(){
        let mapLayerNames = [];
        for (let source of this.sources) {
            if (! source)continue;
            const layers=source.getLayers();
            if (Array.isArray(layers)) {
                layers.forEach((layer) => {
                    const profile=getav(layer).layerProfile;
                    if (profile) mapLayerNames.push(profile);
                })
            }
        }
        return mapLayerNames;
    }

    /**
     * init the map (deinit an old one...)
     */

    initMap() {
        let div = this._lastMapDiv;
        let layers = [];
        let baseLayers = [];
        this.minzoom = 32;
        this.mapMinZoom = this.minzoom;
        this.maxzoom = 0;
        this._lastTouches=[];
        IconImageCache.clear();
        //we need to reset the protocol as it has caches for the PMTiles - but they could have changed
        addProtocol(PMTILESPROTO,()=>{throw new Error("no map active")});
        for (let i = 0; i < this.sources.length; i++) {
            let sourceLayers = this.sources[i].getLayers();
            sourceLayers.forEach((layer) => {
                setav(layer,{[AV_SOURCEIDX]: i});
                if (this.sources[i].isBaseChart()) {
                    const avminz=avitem(layer,'minZoom',1);
                    const avmaxz=avitem(layer,'maxZoom',26);
                    if ( avminz< this.minzoom) {
                        this.minzoom = avminz;
                    }
                    if (avmaxz > this.maxzoom) {
                        this.maxzoom = avmaxz;
                    }
                    baseLayers.push(layer);
                }
                layers.push(layer);
            });
        }
        let avnavRenderLayer = new olVectorLayer({
            source: new olVectorSource({
                features: [new olFeature(new olPointGeometry([0, 0]))]
            }),
            style: new olStyle({
                image: new olCircle({
                    radius: 0.6  //we need to set > 0 to avoid errors on small zoom levels
                                 //Failed to execute 'drawImage' on 'CanvasRenderingContext2D': The image argument is a canvas element with a width or height of 0
                })
            }),
            renderBuffer: Infinity,
            zIndex: Infinity
        });
        layers.push(avnavRenderLayer);
        this.mapMinZoom = this.minzoom;
        let hasBaseLayers = globalStore.getData(keys.properties.layers.base, true);
        if (hasBaseLayers) {
            this.minzoom = 2;
        }
        const LOGEVENTS=['pointerdown','pointercancel','pointerup',
            'pointermove','pointerdrag'];
        const evlog=(type,event)=>{
            const pt=event.pointerType || (event.originalEvent?event.originalEvent.pointerType:undefined);
            if (pt == 'mouse'){
                base.log(`### mouseEvent ${type}`,event);
            }
            else{
                base.log(`Event ${type}`,event)
            }
            return true;
        }
        if (this.olmap) {
            let oldlayers = this.olmap.getLayers();
            if (oldlayers && oldlayers.getArray().length) {
                let olarray = [];
                //make a copy of the layerlist
                //as the original array is modified when deleting...
                let olarray_in = oldlayers.getArray();
                olarray = olarray_in.slice(0);
                for (let i = 0; i < olarray.length; i++) {
                    const layer=olarray[i];
                    if (layer && layer.dispose){
                        try{
                            layer.dispose();
                        }catch (e){
                            const debug=1;
                        }
                    }
                    this.olmap.removeLayer(layer);
                }
            }
            addProtocol(PMTILESPROTO,(new Protocol()).tile)
            this.olmap.addLayer(this.getBaseLayer(hasBaseLayers));
            if (baseLayers.length > 0) {
                this.olmap.addLayer(this.getMapOutlineLayer(baseLayers, hasBaseLayers))
            }
            for (let i = 0; i < layers.length; i++) {
                this.olmap.addLayer(layers[i]);
            }
            this.renderTo(div);
        } else {
            addProtocol(PMTILESPROTO,(new Protocol()).tile)
            //do lazy inits
            while (this.lazyInits.length > 0){
                const item=this.lazyInits.shift();
                item.initFunction(this);
            }
            let baseWithOutline = [];
            baseWithOutline.push(this.getBaseLayer(hasBaseLayers));
            if (baseLayers.length > 0) {
                baseWithOutline.push(this.getMapOutlineLayer(baseLayers, hasBaseLayers))
            }
            let pixelRatio = undefined;
            try {
                if (document.body.style.transform === undefined) {
                    base.log("browser has no transform feature, keeping pixelRatio at 1");
                    pixelRatio = 1;
                }
            } catch (e) {
                base.log("unable to detect transform feature");
            }
            let interactions = olInteraction.defaults({
                altShiftDragRotate: false,
                pinchRotate: false,
                mouseWheelZoom: false,
                //pinchZoom: false,
            });
            interactions.push(new MouseWheelZoom({
                condition: (ev) => {
                    if (ev.type === EventType.WHEEL) {
                        if (this.gpsLocked) {
                            //always have the anchor at the boat position if locked
                            ev.coordinate = this.transformToMap(this.referencePoint);
                        }
                        this.userAction(true);
                    }
                    return true;
                }
            }));
            this.olmap = new olMap({
                pixelRatio: pixelRatio,
                target: div ? div : this.defaultDiv,
                layers: baseWithOutline.concat(layers),
                interactions: interactions,
                controls: [],
                view: new olView({
                    center: this.transformToMap([13.8, 54.1]),
                    zoom: 9,
                    extent: this.transformToMap([-359, -89, 359, 89]),
                    constrainRotation: false
                })

            });
            /**
             * firefox on touch devices (AvNav touch images) seems
             * to have a very strange bug: Sometimes it fires mouse events
             * (pointermove, pointerdrag) additionally to the touch events
             * This confuses ol - see https://github.com/wellenvogel/avnav/issues/549
             * To prevent this we will silently ignore pointerxxx events with
             * pointerType mouse if we have active touch events (we monitor
             * them by remembering the active targets from
             * pointerdown and pointerup)
             * Still no solution if a mouse event occurs outside
             * of touch actions - but only observed for pointermove
             * and this gets ignored if no previous pointerdown was there
             * To register our handlers before any map handlers we overwrite
             * getViewport as this is used by MapBrowserEventHandler to
             * obtain the element it uses to register events.
             * By checking if this viewport element changes
             * and registering our handlers then we are sure that they run before any map
             * event handler so that we have the chance to use stopImmediatePropagation
             * on pointerType mouse
             */
            const getViewport=this.olmap.getViewport.bind(this.olmap);
            this.olmap.getViewport=()=>{
                const vp=getViewport();
                if (vp && vp !== this._lastEventDiv){
                    base.log("setting element event listeners",vp);
                    for (let ev of LOGEVENTS){
                        vp.addEventListener(ev, (fe)=>{
                            if (fe.pointerType === 'mouse'){
                                if (this._lastTouches !== undefined && this._lastTouches.length > 0){
                                    base.log("drop mouse event");
                                    fe.stopImmediatePropagation();
                                }
                            }
                            if (EVENTLOG) {
                                evlog("RAW" + ev, fe)
                            }
                        })
                    }
                    this._lastEventDiv=vp;
                }
                return vp;
            }
            if (EVENTLOG) {
                this.olmap.addChangeListener('target', (ev) => {
                    base.log("map target changed", ev);
                })
            }
            this.olmap.on('click', (evt) => {
                this._callGuards('click');
                this.userAction(true);
                return this.onClick(evt);
            });
            this.olmap.on('pointerdrag', () => this.userAction(true));
            this.olmap.on('singleclick', () => this.userAction(true));
            this.olmap.on('postrender', (evt) => this.postrender(evt));
            this.olmap.getView().on('change:resolution', (evt) => {
                return this.onZoomChange(evt);
            });
            if (EVENTLOG) {
                for (let ev of LOGEVENTS) {
                    this.olmap.on(ev, (fe) => evlog(ev, fe));
                }
            }
            for (let ev of ['pointerup','pointerdown']) {
                this.olmap.on(ev,(fe)=>{
                    this._lastTouches=[];
                    if (fe.activePointers){
                        for (let tp of fe.activePointers){
                            if (tp.pointerType === 'touch'){
                                this._lastTouches.push(tp);
                            }
                        }
                    }
                })
            }
        }
        if (layers.length > 0) {
            layers[layers.length - 1].on('postrender', (evt) => {
                return this.onPostCompose(evt);
            });
        }
        this.updateStateControl();
        this.renderTo(div);
        let recenter = true;
        let view;
        if (this.requiredZoom < 0) this.requiredZoom = this.minzoom;
        if (this.zoom < 0) this.zoom = this.minzoom;
        if (this.requiredZoom) this.zoom = this.requiredZoom;
        if (this.referencePoint && this.zoom > 0) {
            //if we load a new map - try to restore old center and zoom
            this._centerToReference();
            this.zoom=this.clampZoom(this.zoom);
            this.requiredZoom = this.zoom;
            this.setMapZoom(this.zoom);
            recenter = false;
            let lext = undefined;
            if (baseLayers.length > 0) {
                lext = getav(baseLayers[0]).extent;
                if (lext !== undefined && !olExtent.containsCoordinate(lext, this.pointToMap(this.referencePoint))) {
                    let view = this.getView();
                    view.fit(lext, this.olmap.getSize());
                    this.setMapZoom(this.minzoom);
                    this.center = this.pointFromMap(view.getCenter());
                    this.zoom = view.getZoom();
                    this.saveCenter();
                }
            }
        }
        if (recenter) {
            if (baseLayers.length > 0) {
                view = this.getView();
                let lextx = getav(baseLayers[0]).extent;
                if (lextx !== undefined) view.fit(lextx, this.olmap.getSize());
                this.setMapZoom(this.minzoom);
                this.referencePoint = this.pointFromMap(view.getCenter());
                this.zoom = view.getZoom();
                this.saveCenter();

            }
        }
        this.saveCenter();
        if (!globalStore.getData(keys.properties.layers.boat)) this.gpsLocked = false;
        globalStore.storeData(keys.map.lockPosition, this.gpsLocked);
    }

    sendReference(point) {
        if (this.isInUserActionGuard()|| this.isInUserActionGuard(true)) {
            this.remoteChannel.sendMessage(COMMANDS.setCenter + " " + JSON.stringify(
                {
                    lat: point.lat,
                    lon: point.lon
                }));
        }
    }

    postrender(evt) {
        let view = this.getView();
        if (!view) return;
        let newCenter = view.getCenter();
        if (! Array.isArray(newCenter) || newCenter.length < 2 || isNaN(newCenter[0]) || isNaN(newCenter[1])) {
            this.logError('nan',newCenter);
            return;
        }
        this.logError('nan');
        let newZoom = view.getZoom();
        const centerPoint=this.fromMapToPoint(newCenter);
        globalStore.storeData(keys.map.centerPosition, centerPoint);
        if (!this.lastCenter || this.lastCenter[0] !== newCenter[0] || this.lastCenter[1] !== newCenter[1] || newZoom !== this.zoom) {
            this.lastCenter = newCenter;
            let zoomChanged = this.zoom !== newZoom;
            this.zoom = newZoom;
            /*
        if not gps locked:
          (1) set the referencePoint to the new center
          (2) ensure boatOffset 50,50
          (3) save the reference point
          (4) send remote if inUserAction
        if gps locked and allow move:
          (1) compute the new boatOffset (keep the reference point)
          (2) if changed - send remote and save
         */
            if (!this.gpsLocked) {
                this.referencePoint = this.transformFromMap(newCenter);
                this.boatOffset = {x: 50, y: 50};
                this.saveCenter();
                this.sendReference(centerPoint);
            }
            else if (this.isInUserActionGuard(true)){
                this.sendReference(centerPoint);
            }
        }
    }

    timerFunction() {
        let xzoom = this.getZoom();
        globalStore.storeMultiple(xzoom, {
            required: keys.map.requiredZoom,
            current: keys.map.currentZoom
        });
        let now = (new Date()).getTime();
        if ((this.lastRender + 1000) < now) {
            this.olmap.render();
            this.lastRender = now;
        }
        if (this._lastSequenceQuery < (now - globalStore.getData(keys.properties.mapSequenceTime, 5000))) {
            this._lastSequenceQuery = now;
            if (this.sources.length > 0 && this._lastMapDiv) {
                for (let k in this.sources) {
                    this.sources[k].checkSequence()
                        .then((res) => {
                            if (res) {
                                this.prepareSourcesAndCreate(undefined);
                            }
                        })
                        .catch((error) => {
                            base.error("check sequence error",error);
                        })
                }
            }
        }
    }

    /**
     * increase/decrease the map zoom
     * @param number
     * @param opt_force
     * @param opt_noUserAction
     */
    changeZoom(number, opt_force, opt_noUserAction) {
        if (!opt_noUserAction) this.userAction();
        let curzoom = this.requiredZoom; //this.getView().getZoom();
        if (globalStore.getData(keys.properties.mapZoomLock)) {
            if (number > 0) {
                if (Math.ceil(curzoom) != curzoom) {
                    curzoom = Math.ceil(curzoom);
                    number--;
                }
            } else {
                if (Math.floor(curzoom) != curzoom) {
                    curzoom = Math.floor(curzoom);
                    if (number < 0) number++;
                }
            }
        }
        curzoom += number;
        if (!opt_noUserAction) {
            if (this.boatOffset.x !== 50 || this.boatOffset.y !== 50) {
                //if we are not strictly centered to the gps
                //we unlock to keep the map center at the crosshair
                //the mapuseraction will lock again after delay
                this.mapUserAction();
                this.referencePoint = this.pointFromMap(this.getView()?.getCenter());
                this.setBoatOffset();
            }
        }
        this.setZoom(curzoom,opt_force);

    }
    setZoom(curzoom,opt_force){
        curzoom=this.clampZoom(curzoom);
        this.requiredZoom = curzoom;
        this.forceZoom = opt_force || false;
        this.setMapZoom(curzoom);
        this.checkAutoZoom();
        this.timerFunction();
    }

    /**
     * set the zoom at the map and remember the zoom we required
     * @private
     * @param newZoom
     * @param opt_noRemo
     */
    setMapZoom(newZoom) {
        if (!this.olmap) return;
        this.mapZoom = newZoom;
        if (this.olmap.getView().getZoom() != newZoom) {
            base.log("set new zoom " + newZoom);
            this.olmap.getView().setZoom(newZoom);
            this._centerToReference();
        }
    }

    /**
     * draw the grid
     * @private
     */
    drawGrid() {
        if (!globalStore.getData(keys.properties.layers.grid)) return;
        if (!this.olmap) return;
        let style = {
            width: 1,
            color: 'grey'
        };
        let ctx = this.drawing.getContext();
        if (!ctx) return;
        const size=this.olmap.getSize();
        const extent = this.olmap.getView().calculateExtent();
        const coords=this.transformFromMap(extent);
        const lonMin=coords[0];
        const latMin=coords[1];
        const lonMax=coords[2];
        const latMax=coords[3];
        const ll=[lonMin,latMin];
        const lr=[lonMax,latMin];
        const ur=[lonMax,latMax];
        const ul=[lonMin,latMax];

        let xrange = [Math.min(ul[0], ur[0], ll[0], lr[0]), Math.max(ul[0], ur[0], ll[0], lr[0])];
        let yrange = [Math.min(ul[1], ur[1], ll[1], lr[1]), Math.max(ul[1], ur[1], ll[1], lr[1])];
        let xdiff = xrange[1] - xrange[0];
        let ydiff = yrange[1] - yrange[0];
        let raster = 5 / 60; //we draw in 5' raster
        if (xdiff / raster > size[1] / 60) return; //at most every 60px
        if (ydiff / raster > size[1] / 60) return; //at most every 60px
        let drawText = this.drawing.getRotation() ? false : true;
        let textStyle = {
            color: 'grey',
            fontSize: 12,
            fontBase: globalStore.getData(keys.gui.global.fontFamily),
            offsetY: 7, //should compute this from the font...
            fixY: 0 + this.mapBorders.top
        };
        for (let x = Math.floor(xrange[0]); x <= xrange[1]; x += raster) {
            this.drawing.drawLineToContext([this.pointToMap([x, yrange[0]]), this.pointToMap([x, yrange[1]])], style);
            if (drawText) {
                let text = Formatter.formatLonLatsDecimal(x, 'lon');
                this.drawing.drawTextToContext(this.pointToMap([x, yrange[0]]), text, textStyle);
            }
        }
        textStyle.offsetY = -7;
        textStyle.offsetX = 30; //should compute from font...
        textStyle.fixY = undefined;
        textStyle.fixX = 0 + this.mapBorders.left;
        for (let y = Math.floor(yrange[0]); y <= yrange[1]; y += raster) {
            this.drawing.drawLineToContext([this.pointToMap([xrange[0], y]), this.pointToMap([xrange[1], y])], style);
            if (drawText) {
                let text = Formatter.formatLonLatsDecimal(y, 'lat');
                this.drawing.drawTextToContext(this.pointToMap([xrange[0], y]), text, textStyle);
            }
        }

    }

    /**
     * draw the north marker
     * @private
     */
    drawNorth() {
        if (!globalStore.getData(keys.properties.layers.compass)) return;
        if (!this.olmap) return;
        let fixX=45;
        if (this.mapBorders.leftTop < 85){
            //the left widget container is to high
            fixX+=this.mapBorders.left;
        }
        this.drawing.drawImageToContext([0, 0], this.northImage, {
            fixX: fixX, //for anchor point
            fixY: 50 + this.mapBorders.top, //this.drawing.getContext().canvas.height-120,
            rotateWithView: true,
            size: [80, 80],
            anchor: [40, 40],
            backgroundCircle: '#333333',
            backgroundAlpha: 0.25
        });
    }


    /**
     * get the mode of the course up display
     * @returns {boolean}
     */
    getCourseUp() {
        return this.courseUp;
    }

    /**
     * map locked to GPS
     * @returns {number}
     */
    getGpsLock() {
        return this.gpsLocked;
    }

    getBoatOffset() {
        return this.boatOffset;
    }
    setBoatOffsetXY(xy){
        if (! xy){
            this.boatOffset = {
                x: 50,
                y: 50
            }
        }
        else{
            this.boatOffset={
                x:isNaN(xy.x)?50:xy.x,
                y:isNaN(xy.y)?50:xy.y
            }
        }
    }
    setBoatOffset(point) {
        if (!point || ! this.olmap) {
            this.boatOffset = {
                x: 50,
                y: 50
            }
            return true;
        }
        let pix = this.olmap.getPixelFromCoordinate(this.pointToMap([point.lon, point.lat]));
        let mapSize = this.olmap.getSize();
        if (pix && mapSize && mapSize[0] > 0 && mapSize[1] > 0) {
            let x = pix[0] * 100 / mapSize[0];
            let y = pix[1] * 100 / mapSize[1];
            this.boatOffset = {
                x: x,
                y: y
            }
            return true;
        }
    }

    /**
     * called with updates from nav
     *
     */
    navEvent() {

        let gps = globalStore.getMultiple(keys.nav.gps);
        if (gps.valid) {
            let allowMove = globalStore.getData(keys.properties.mapLockMove) && this.isInUserActionGuard(true);
            if (this.gpsLocked && !allowMove) {
                if (this.courseUp) {
                    let mapDirection = globalStore.getData(keys.nav.display.mapDirection);
                    this.setMapRotation(mapDirection);
                }
                this.setCenter(gps, true, this.getBoatOffset());
            }
            this.checkAutoZoom();
        }
        if (this.olmap) this.olmap.render();

    }

    centerToGps(opt_noUserAction) {
        if (!globalStore.getData(keys.nav.gps.valid)) return;
        if (!opt_noUserAction) this.userAction();
        let gps = globalStore.getData(keys.nav.gps.position);
        this.setBoatOffset(); //reset any boat offset
        this.setCenter(gps);
        this.sendReference(gps);
    }

    checkAutoZoom(opt_force) {
        if (this.isInUserActionGuard() && ! opt_force) return;
        let enabled = globalStore.getData(keys.properties.autoZoom) || opt_force;
        if (this.forceZoom) enabled = false;
        if (!this.olmap) return;
        if (!enabled || !(this.gpsLocked || opt_force)) {
            if (this.olmap.getView().getZoom() != this.requiredZoom) {
                if (this.requiredZoom == null || isNaN(this.requiredZoom)) {
                    this.logError('requiredZoom','invlaid required zoom',this.requiredZoom);
                    return;
                }
                this.logError('requiredZoom');
                this.setMapZoom(this.requiredZoom);
            }
            return;
        }
        //we only do some checks if the base chart has any zoom info
        let layers = this.olmap.getLayers().getArray();
        let baseHasZoomInfo=false;
        for (let i = 0; i < layers.length && !baseHasZoomInfo; i++) {
            const layer = layers[i];
            let boundings = getav(layer).zoomLayerBoundings;
            if (! boundings) continue;
            const avnavsource=getav(layer).chartSource;
            if (! avnavsource) continue;
            if (! avnavsource.isBaseChart()) continue;
            baseHasZoomInfo=true;
        }
        let hasZoomInfo = false;
        let zoomOk = false;
        let tzoom = 2;
        if (baseHasZoomInfo) {
            //check if we have tiles available for this zoom
            //otherwise change zoom but leave required as it is
            let centerCoord = this.olmap.getView().getCenter();
            for (tzoom = Math.floor(this.requiredZoom); tzoom >= this.mapMinZoom; tzoom--) {
                zoomOk = false;
                for (let i = 0; i < layers.length && !zoomOk; i++) {
                    let layer = layers[i];
                    let boundings = getav(layer).zoomLayerBoundings;
                    if (!boundings) continue;
                    let source = layer.get('source');
                    if (!source || !(source instanceof olXYZSource)) continue;
                    hasZoomInfo = true;
                    let centerTile = source.getTileGrid().getTileCoordForCoordAndZ(centerCoord, tzoom);
                    if (checkZoomBounds(centerTile, boundings)) {
                        zoomOk = true;
                        break;
                    }
                }
                if (zoomOk) {
                    if (tzoom != Math.floor(this.olmap.getView().getZoom())) {
                        base.log("autozoom change to " + tzoom);
                        if (opt_force) this.requiredZoom = tzoom;
                        this.setMapZoom(tzoom); //should set our zoom in the post render
                    } else {
                        if (opt_force && (tzoom != this.requiredZoom)) {
                            this.requiredZoom = tzoom;
                        }
                    }
                    break;
                }
            }
        }
        if (!zoomOk && hasZoomInfo && (this.minzoom == this.mapMinZoom)) {
            //if we land here, we are down to the min zoom of the map
            //we only set this, if we do not have a base layer
            let nzoom = tzoom + 1;
            if (nzoom > this.requiredZoom) nzoom = this.requiredZoom;
            if (nzoom != this.olmap.getView().getZoom) {
                base.log("autozoom change to " + tzoom);
                if (opt_force) this.requiredZoom = nzoom;
                this.setMapZoom(nzoom);
            }
        }
        if (!hasZoomInfo) {
            //hmm - no zoominfo - better go back to the required zoom
            this.setMapZoom(this.requiredZoom);
        }
    }


    /**
     * transforms a point from EPSG:4326 to map projection
     * @param {olCoordinate} point
     * @returns {Array.<number>|*}
     */
    pointToMap(point) {
        return this.transformToMap(point);
    }

    /**
     * convert a point from map projection to EPSG:4326
     * @param {olCoordinate} point
     * @returns {Array.<number>|*}
     */
    pointFromMap(point) {
        return this.transformFromMap(point);
    }

    /**
     *
     * @param coord {olCoordinate}
     * @returns {navobjects.Point}
     */
    fromMapToPoint(coord) {
        let llcoord = this.transformFromMap(coord);
        return new navobjects.Point(llcoord[0], llcoord[1]);
    }


    _centerToReference() {
        if (!this.getView()) return;
        let mapSize = this.olmap.getSize();
        let coordinates = this.pointToMap(this.referencePoint);
        if (mapSize != null && (this.boatOffset.x !== 50 || this.boatOffset.y !== 50)) {
            let tpixel = [mapSize[0] * this.boatOffset.x / 100, mapSize[1] * this.boatOffset.y / 100];
            this.getView().centerOn(coordinates, mapSize, tpixel);
        } else {
            this.getView().setCenter(coordinates);
        }
    }

    /**
     * set the map center
     * @param {navobjects.Point} point
     * @param [opt_noUserAction]
     * @param [opt_offset] offset in % x,y
     */
    setCenter(point, opt_noUserAction, opt_offset) {
        if (!point) return;
        if (!opt_noUserAction) this.userAction();
        this.referencePoint = [point.lon, point.lat];
        this.boatOffset = (opt_offset !== undefined) ? opt_offset : {x: 50, y: 50};
        this._centerToReference();
        this.saveCenter();
    }

    /**
     * get the current center in lat/lon
     * @returns {navobjects.Point}
     */
    getCenter() {
        let rt = new navobjects.Point();
        rt.fromCoord(this.pointFromMap(this.getView().getCenter()));
        return rt;
    }

    /**
     * get the distance in css pixel for 2 points
     * @param {navobjects.Point}point1
     * @param {navobjects.Point}point2
     */
    pixelDistance(point1, point2) {
        if (!this.olmap) return 0;
        let coord1 = this.pointToMap(point1.toCoord());
        let coord2 = this.pointToMap(point2.toCoord());
        let pixel1 = this.coordToPixel(coord1);
        let pixel2 = this.coordToPixel(coord2);
        let dx = pixel1[0] - pixel2[0];
        let dy = pixel1[1] - pixel2[1];
        let dst = Math.sqrt(dy * dy + dx * dx);
        return dst;
    }


    /**
     * set the map rotation
     * @param {number} rotation in degrees
     * @param {olCoordinate} opt_anchor anchor coordinate in lon/lat
     */
    setMapRotation(rotation, opt_anchor) {
        if (rotation === undefined) return;
        let view = this.getView();
        if (!view) return;
        let rot = rotation == 0 ? 0 : (360 - rotation) * Math.PI / 180;
        let maprot = view.getRotation();
        let delta = rot - maprot;
        if (delta !== 0) {
            //console.log("rot",rot,"maprot",maprot,"delta",delta);
            view.adjustRotation(delta, this.transformToMap(opt_anchor !== undefined ? opt_anchor : this.referencePoint));
        }
    }

    moveCenterPercentKey(deltax, deltay) {
        this.userAction(true);
        if (this.getGpsLock() && ! globalStore.getData(keys.properties.mapLockMove)) return;
        if (!this.olmap) return;
        let referencePix = this.coordToPixel(this.transformToMap(this.referencePoint));
        let size = this.olmap.getSize(); //[width,height]
        if (!size) return;
        let deltaxPix = size[0] * deltax / 100;
        let deltayPix = size[1] * deltay / 100;
        referencePix[0] += deltaxPix;
        referencePix[1] += deltayPix;
        this.referencePoint = this.transformFromMap(this.pixelToCoord(referencePix));
        this._centerToReference();
        this.saveCenter();
    }

    /**
     * set the course up display mode
     * @param on
     * @param opt_noRemote
     * @returns {boolean} the newl set value
     */
    setCourseUp(on, opt_noRemote) {
        if (!opt_noRemote) {
            remotechannel.sendMessage(COMMANDS.courseUp, on ? 'true' : 'false');
        }
        let old = this.courseUp;
        if (old === on) return on;
        let anchor = undefined;
        if (!this.gpsLocked) {
            //our reference point is the chart center
            //but we would like to rotate around the boat
            //if we have a valid position
            let gps = globalStore.getMultiple(keys.nav.gps);
            if (gps.valid) {
                anchor = [gps.position.lon, gps.position.lat];
            }
        }
        if (on) {
            let direction = globalStore.getData(keys.nav.display.mapDirection);
            if (direction !== undefined) {
                this.setMapRotation(direction, anchor);
                this.courseUp = on;
                globalStore.storeData(keys.map.courseUp, on);
            }
            return on;
        } else {
            this.courseUp = on;
            globalStore.storeData(keys.map.courseUp, on);
            this.setMapRotation(0, anchor);

        }
    }

    setGpsLock(lock, opt_noRemote,opt_force,opt_keepOffset) {
        if (!opt_noRemote) {
            remotechannel.sendMessage(COMMANDS.lock, lock );
        }
        const gps=globalStore.getMultiple(keys.nav.gps);
        if (! gps.valid || !globalStore.getData(keys.properties.layers.boat)){
            lock=LOCK_MODES.off;
        }
        if (lock === this.gpsLocked && ! opt_force) return;
        if (lock === LOCK_MODES.off){
            //this.setBoatOffset();
            //this.referencePoint=this.fromMapToPoint(this.getView()?.getCenter());
        } else {
            globalStore.storeData(keys.map.activeMeasure, undefined);
            if (lock === LOCK_MODES.current) {
                if (! opt_keepOffset) this.setBoatOffset(gps);
                //no need to set the center here
            } else {
                if (! opt_keepOffset) this.setBoatOffset();
                this.sendReference(gps);
                this.setCenter(gps, opt_noRemote,this.getBoatOffset());
            }
            this.checkAutoZoom();
        }
        globalStore.storeData(keys.map.lockPosition, lock);
    }

    /**
     * click event handler
     * @param {MapBrowserEvent} evt
     */
    onClick(evt) {
        evt.preventDefault();
        evt.stopPropagation();
        this.featureAction(evt.pixel);
    }
    sourceKey(source,index){
        const rt=source?.getChartKey()||'';
        return rt+":"+index;
    }
    featureAction(pixel,opt_fromButton){
        const clickPoint = this.fromMapToPoint(this.pixelToCoord(pixel));
        let wp = this.routinglayer.findTarget(pixel);
        if (wp) {
            let rt = this._callHandlers({type: EventTypes.SELECTWP, wp: wp, fromButton:opt_fromButton});
            if (rt) return false;
        }
        if (! opt_fromButton && ! globalStore.getData(keys.properties.featureInfo)) return false;
        let featureInfos = [];
        const navFeatures=this.navlayer.findFeatures(pixel);
        let hasBoatOrAnchor=false;
        if (navFeatures && navFeatures.length > 0) {
            navFeatures.forEach((featureInfo)=>{
                if (featureInfo.getType() === FeatureInfo.TYPE.boat || featureInfo.getType() === FeatureInfo.TYPE.anchor){
                    hasBoatOrAnchor=true;
                }
            })
        }
        if (hasBoatOrAnchor){
            featureInfos = featureInfos.concat(navFeatures);
        }
        else{
            featureInfos.push(new BaseFeatureInfo({point:clickPoint,name:this.getBaseChart()?this.getBaseChart().getName():'unknown'}))
            featureInfos.push(...navFeatures);
        }
        //if we have a route point we will treat this as a feature info if not handled directly
        if (wp) {
            if (wp.routeName) {
                const info=new RouteFeatureInfo({point: wp});
                info.title=`CurrentRoute: ${wp.routeName}`;
                featureInfos.push(info);
            } else {
                featureInfos.push(new WpFeatureInfo({point: wp}))
            }
        }
        let aisparam = this.aislayer.findFeatures(pixel);
        if (aisparam && aisparam.length > 0) {
            featureInfos=featureInfos.concat(aisparam);
        }
        let currentTrackPoint = this.tracklayer.findTarget(pixel);
        if (currentTrackPoint) {
            featureInfos.push(new TrackFeatureInfo({point: currentTrackPoint, title: 'current track',name:'current'}));
        }
        const detectedFeatures = {};
        this.olmap.forEachFeatureAtPixel(pixel, (feature, layer) => {
                const chartSource=getav(layer).chartSource;
                const sourceIndex=getav(layer)[AV_SOURCEIDX];
                if (!chartSource) return;
                if (chartSource.isHidden()) return;
                const key= this.sourceKey(chartSource, sourceIndex);
                if (! detectedFeatures[key]){
                    detectedFeatures[key] = [];
                }
                detectedFeatures[key].push({feature: feature, layer: layer, source: chartSource});
            },
            {
                hitTolerance: globalStore.getData(keys.properties.clickTolerance) / 2
            });
        //sort the detected features by the order of our sources
        for (let i = this.sources.length - 1; i >= 0; i--) {
            const sourceKey=this.sourceKey(this.sources[i],i);
            const sourceFeatures=detectedFeatures[sourceKey];
            if (!sourceFeatures) continue;
            let fi=this.sources[i].featureListToInfo(sourceFeatures,pixel);
            if (fi){
                if (!Array.isArray(fi)) fi=[fi];
                fi.forEach((featureInfo)=>featureInfos.push(featureInfo));
            }
        }
        let promises = [];
        //just get chart features on top of the currently detected feature
        for (let i = this.sources.length - 1; i >= 0; i--) {
            const sourceKey=this.sourceKey(this.sources[i],i);
            if (detectedFeatures[sourceKey])continue;
            if (this.sources[i].isHidden()) continue;
            if (this.sources[i].hasFeatureInfo()) {
                promises.push(this.sources[i].getChartFeaturesAtPixel(pixel));
            }
            else{
                if (this.sources[i].isChart()) {
                    featureInfos.push(new ChartFeatureInfo({
                        title: this.sources[i].getName(),
                        name: this.sources[i].getChartKey(),
                        isOverlay: !this.sources[i].isBaseChart(),
                        point: clickPoint,
                        overlaySource: this.sources[i]
                    }))
                }
            }
        }
        const callResults=()=>{
            this._callGuards('click'); //do this again as some time could have passed
            //as we could have multiple features with the same key in the list we overwrite the getKey
            if (featureInfos){
                for (let i=0;i<featureInfos.length;i++){
                    featureInfos[i].userIndex=i;
                }
            }
            return this._callHandlers({type: EventTypes.FEATURE, feature: featureInfos,fromButton:opt_fromButton})
        }
        if (promises.length < 1) {
            return callResults();
        }
        Promise.all(promises)
            .then((promiseFeatures) => {
                for (let pi = 0; pi < promiseFeatures.length; pi++) {
                    if (! Array.isArray(promiseFeatures[pi])|| promiseFeatures[pi].length < 1) continue;
                    for (let feature of promiseFeatures[pi]) {
                        if (feature) {
                            featureInfos.push(feature);
                        }
                    }
                }
                callResults();
            })
            .catch((error) => {
                base.log("error in query features: " + error);
                callResults();
            });
        return false;
    }


    onZoomChange(evt) {
        evt.preventDefault();
        base.log("zoom changed");
            let vZoom = this.getView().getZoom();
            if (vZoom != this.mapZoom) {
                vZoom=this.clampZoom(vZoom);
                base.log("zoom required from map: " + vZoom);
                if (vZoom == null || isNaN(vZoom)) {
                    this.logError('zoomChange','invalid zoom in zoomChange',vZoom,this.getView().getZoom(),this.mapZoom);
                    return;
                }
                this.logError('zoomChange');
                this.requiredZoom = vZoom;
            }
            if (this.isInUserActionGuard()) {
                this.remoteChannel.sendMessage(COMMANDS.setZoom + " " + vZoom);
            }
    }

    /**
     * find the nearest matching point from an array
     * @param pixel
     * @param  points in pixel coordinates - the entries are either an array of x,y or an object having the
     *         coordinates in a pixel element
     * @param opt_tolerance {number}
     * @return {[number]} list of found indices sorted by distance
     */
    findTargets(pixel, points, opt_tolerance) {
        base.log("findTarget " + pixel[0] + "," + pixel[1]);
        let tolerance = opt_tolerance || 10;
        let xmin = pixel[0] - tolerance;
        let xmax = pixel[0] + tolerance;
        let ymin = pixel[1] - tolerance;
        let ymax = pixel[1] + tolerance;
        let i;
        let rt = [];
        for (i = 0; i < points.length; i++) {
            let current = points[i];
            if (! current) continue;
            if (!(current instanceof Array)) current = current.pixel;
            if (current[0] >= xmin && current[0] <= xmax && current[1] >= ymin && current[1] <= ymax) {
                rt.push({idx: i, pixel: current});
            }
        }
        if (rt.length) {
            if (rt.length == 1) return [rt[0].idx];
            rt.sort((a, b) => {
                let da = (a.pixel[0] - pixel[0]) * (a.pixel[0] - pixel[0]) + (a.pixel[1] - pixel[1]) * (a.pixel[1] - pixel[1]);
                let db = (b.pixel[0] - pixel[0]) * (b.pixel[0] - pixel[0]) + (b.pixel[1] - pixel[1]) * (b.pixel[1] - pixel[1]);
                return (da - db);
            });
            const idxList = [];
            rt.forEach((item) => idxList.push(item.idx));
            return idxList;
        }
        return [];
    }


    /**
     *
     * @param {RenderEvent} evt
     */
    onPostCompose(evt) {
        this.lastRender = (new Date()).getTime();
        if (evt.context.canvas.width < 1 || evt.context.canvas.height < 1){
            this.logError('size','invalid canvas w/h',evt.context.canvas.width,evt.context.canvas.height);
            return;
        }
        this.logError('size');
        this.drawing.setContext(evt.context);
        this.drawing.setDevPixelRatio(evt.frameState.pixelRatio);
        this.drawing.setPixelTransform(evt.inversePixelTransform);
        this.drawing.setRotation(evt.frameState.viewState.rotation);
        let rt = new navobjects.Point();
        rt.fromCoord(this.pointFromMap(evt.frameState.viewState.center));
        //globalStore.storeData(keys.map.centerPosition,rt);
        this.drawGrid();
        this.drawNorth();
        this.tracklayer.onPostCompose(evt.frameState.viewState.center, this.drawing);
        this.aislayer.onPostCompose(evt.frameState.viewState.center, this.drawing);
        this.routinglayer.onPostCompose(evt.frameState.viewState.center, this.drawing);
        this.navlayer.onPostCompose(evt.frameState.viewState.center, this.drawing);
        this.userLayerContext.check(evt.context.canvas.width, evt.context.canvas.height, true);
        this.drawing.setContext(this.userLayerContext.context);
        this.userLayer.onPostCompose(evt.frameState.viewState.center, this.drawing);
        evt.context.drawImage(this.userLayerContext.context.canvas, 0, 0, this.userLayerContext.width, this.userLayerContext.height);
    }
    /**
     * tell the map that it's size has changed
     */
    updateSize() {
        if (this.olmap) this.olmap.updateSize();
    }

    /**
     * trigger an new map rendering
     */
    triggerRender() {
        if (this.olmap) this.olmap.render();
    }

    /**
     * save the current center and zoom
     * @private
     */
    saveCenter(opt_force) {
        if (this.saveCenterTimer !== undefined){
            window.clearTimeout(this.saveCenterTimer);
            this.saveCenterTimer=undefined;
        }
        let raw = JSON.stringify({
            center: this.referencePoint,
            zoom: this.zoom,
            requiredZoom: this.requiredZoom,
            boatOffset: this.getBoatOffset()
        });
        if (opt_force){
            LocalStorage.setItem(STORAGE_NAMES.CENTER, undefined, raw);
            base.log("save center force",raw)
        }
        else {
            this.saveCenterTimer = window.setTimeout(() => {
                LocalStorage.setItem(STORAGE_NAMES.CENTER, undefined, raw);
                base.log("save center timer",raw);
            }, globalStore.getData(keys.properties.mapSaveCenterTimeout) * 1000);
        }

    }

    /**
     * set the visibility of the routing - this controls if we can select AIS targets
     * @param on
     */
    setRoutingActive(on) {
        let old = this.routingActive;
        this.routingActive = on;
        if (old != on) this.triggerRender();
    }

    /**
     * check if the routing display is visible
     * @return {boolean}
     */
    getRoutingActive() {
        return this.routingActive;
    }

    /**
     * decide if we should show the editing route or the active route
     * @param on
     */
    showEditingRoute(on) {
        this.routinglayer.showEditingRoute(on);
    }

    getCurrentChartEntry() {
        if (!this._baseChart) return;
        return this._baseChart.getConfig();
    }

    setImageStyles(styles) {
        if (!styles || typeof (styles) !== 'object') return;
        this.navlayer.setImageStyles(styles);
        this.aislayer.setImageStyles(styles);
        this.routinglayer.setImageStyles(styles);
        this.tracklayer.setImageStyles(styles);
        this.userLayer.setImageStyles(styles);
    }

    registerEventGuard(callback) {
        if (!callback) return;
        if (this.eventGuards.indexOf(callback) >= 0) return;
        this.eventGuards.push(callback);
    }

    _callGuards(eventName) {
        this.eventGuards.forEach((guard) => {
            guard(eventName);
        })
    }

    registerMapWidget(page, config, callback) {
        if (!this.userLayer) return;
        if (!config.name) return;
        let suc = this.userLayer.registerMapWidget(page, config.name, callback);
        if ((config.storeKeys && suc) || !callback) {
            this.updateStoreKeys(callback ? config.storeKeys : undefined, page, config.name);
        }

    }

    unregisterPageWidgets(page) {
        if (!this.userLayer) return;
        this.userLayer.unregisterPageWidgets(page);
        delete this.userKeys[page];
        this.updateStoreKeys();
    }
}


export default new MapHolder();
