/**
 * Created by andreas on 04.05.14.
 */

// @ts-ignore -- JavaScript module
import TrackData from './trackdata';
// @ts-ignore -- JavaScript module
import GpsData from './gpsdata';
import RouteData from './routedata';
import Formatter from '../util/formatter';
// @ts-ignore -- JavaScript module
import NavCompute from './navcompute';
import navobjects from './navobjects';
import globalStore from '../util/globalstore.ts';
import type {StoreDataType} from '../util/store';
import keys,{KeyHelper} from '../util/keys.ts';
import RouteEdit from './routeeditor.ts';
// @ts-ignore -- JavaScript module
import Average, {CourseAverage} from "../util/average.mjs";
// @ts-ignore -- JavaScript module
import AisData from './aisdata';

const activeRoute=new RouteEdit(RouteEdit.MODES.ACTIVE,true);

class NavData {
    formatter: typeof Formatter;
    gpsdata: GpsData;
    trackHandler: TrackData;
    routeHandler: RouteData;
    speedAverage: Average;
    mapAverageCog: CourseAverage;
    mapAverageHdt: CourseAverage;
    mapAverageHdm: CourseAverage;
    storeKeys: Record<string, string>;
    aisData: AisData;

    constructor(){
        this.formatter=Formatter;
        this.gpsdata=new GpsData();
        this.trackHandler=new TrackData();
        this.routeHandler=new RouteData();
        this.speedAverage=new Average(10); //for steady detection
        this.mapAverageCog=new CourseAverage(globalStore.getData(keys.properties.courseAverageLength)); //for map rotation
        this.mapAverageHdt=new CourseAverage(globalStore.getData(keys.properties.courseAverageLength)); //for map rotation
        this.mapAverageHdm=new CourseAverage(globalStore.getData(keys.properties.courseAverageLength)); //for map rotation
        globalStore.register(()=>{
            this.mapAverageCog.reset(globalStore.getData(keys.properties.courseAverageLength));
            this.mapAverageHdt.reset(globalStore.getData(keys.properties.courseAverageLength));
            this.mapAverageHdm.reset(globalStore.getData(keys.properties.courseAverageLength));
        },[keys.gui.global.propertiesLoaded])
        globalStore.register(()=>this.computeValues(),
            KeyHelper.flattenedKeys(activeRoute.getStoreKeys())
                .concat(
                    KeyHelper.flattenedKeys(this.gpsdata.getStoreKeys()),
                    [keys.map.centerPosition,
                        keys.nav.routeHandler.useRhumbLine]
                ));
        this.storeKeys=GpsData.getStoreKeys();
        this.aisData=new AisData(this);
    }
    startQuery(){
        this.gpsdata.startQuery();
        this.trackHandler.startQuery();
        this.routeHandler.startQuery();
        this.aisData.startQuery();
    }
    computeValues() {
        const storeWriteKeys = Object.assign({
                centerCourse: keys.nav.center.course,
                centerDistance: keys.nav.center.distance,
                markerCourseRhumbLine: keys.nav.wp.courseRhumbLine,
                markerCourseGreatCircle: keys.nav.wp.courseGreatCircle,
                markerCourse: keys.nav.wp.course,
                markerDistanceRhumbLine: keys.nav.wp.distanceRhumbLine,
                markerDistanceGreatCircle: keys.nav.wp.distanceGreatCircle,
                markerDistance: keys.nav.wp.distance,
                markerEta: keys.nav.wp.eta,
                markerXte: keys.nav.wp.xte,
                markerVmg: keys.nav.wp.vmg,
                markerTtgVmg: keys.nav.wp.ttgvmg,
                markerTtgSog: keys.nav.wp.ttgsog,
                markerWp: keys.nav.wp.position,
                markerServer: keys.nav.wp.server,
                anchorDirection: keys.nav.anchor.direction,
                anchorDistance: keys.nav.anchor.distance,
                anchorWatchDistance: keys.nav.anchor.watchDistance,
                centerMarkerCourse: keys.nav.center.markerCourse,
                centerMarkerDistance: keys.nav.center.markerDistance,
                routeName: keys.nav.route.name,
                routeNumPoints: keys.nav.route.numPoints,
                routeLen: keys.nav.route.len,
                routeRemain: keys.nav.route.remain,
                routeEta: keys.nav.route.eta,
                routeTtgVmg: keys.nav.route.ttgvmg,
                routeTtgSog: keys.nav.route.ttgsog,
                routeNextCourse: keys.nav.route.nextCourse,
                isApproaching: keys.nav.route.isApproaching,
                wpName: keys.nav.wp.name
            },
            keys.nav.display);
        const data:Record<string, StoreDataType>=Object.assign({},storeWriteKeys);
        for (const k in data){
            data[k]=undefined;
        }
        const gps = globalStore.getMultiple(this.storeKeys);
        //copy the marker to data to make it available extern
        data.markerWp = activeRoute.getCurrentTarget();
        if (data.markerWp){
            data.markerServer=activeRoute.isServerLeg();
        }
        data.routeNextWp = activeRoute.getNextWaypoint();
        const maplatlon=globalStore.getData(keys.map.centerPosition,new navobjects.Point(0,0));
        const rstart = activeRoute.getCurrentFrom();
        const useRhumbLine=globalStore.getData(keys.nav.routeHandler.useRhumbLine);
        if (gps.valid) {
            if (activeRoute.hasActiveTarget()) {
                const legData = NavCompute.computeLegInfo(data.markerWp, gps, rstart);
                Object.assign(data, legData);
            }
            const centerdst = NavCompute.computeDistance(gps, maplatlon,useRhumbLine);
            data.centerCourse = centerdst.course;
            data.centerDistance = centerdst.dts;
            if (activeRoute.anchorWatch() !== undefined) {
                const anchor = activeRoute.getCurrentFrom();
                data.anchorWatchDistance = activeRoute.anchorWatch();
                if (anchor) {
                    const aleginfo = NavCompute.computeLegInfo(anchor, gps);
                    data.anchorDistance = aleginfo.markerDistance;
                    data.anchorDirection = aleginfo.markerCourse;
                }
            }
        }
        //distance between marker and center
        if (data.markerWp) {
            const mcdst = NavCompute.computeDistance(data.markerWp, maplatlon,useRhumbLine);
            data.centerMarkerCourse = mcdst.course;
            data.centerMarkerDistance = mcdst.dts;
        }

        //route data
        const curRoute = activeRoute.hasActiveTarget() ? activeRoute.getRoute() : undefined;
        data.isApproaching = activeRoute.isApproaching();
        if (curRoute) {
            data.routeName = curRoute.name;
            data.routeNumPoints = curRoute.points.length;
            data.routeLen = curRoute.computeLength(0,useRhumbLine);
            let currentIndex = curRoute.getIndexFromPoint(data.markerWp);
            if (currentIndex < 0) currentIndex = 0;
            data.routeRemain = curRoute.computeLength(currentIndex,useRhumbLine) + data.markerDistance;
            let routetime = gps.epochms;
            if (data.markerVmg && data.markerVmg > 0 && routetime != null) {
                data.routeTtgVmg=data.routeRemain / data.markerVmg;
                routetime += data.routeTtgVmg * 1000;
                const routeDate = new Date(Math.round(routetime));
                data.routeEta = routeDate;
            }
            if (gps.valid) {
                if (gps.speed != null && gps.speed > 0) {
                    data.routeTtgSog = data.routeRemain/gps.speed;
                }
                if (data.routeNextWp) {
                    const dst = NavCompute.computeDistance(gps, data.routeNextWp);
                    data.routeNextCourse = dst.course;
                }
            }
        }
        data.wpName=data.markerWp ? data.markerWp.name : '';
        data.directionMode='cog';
        data.isSteady=false;
        this.speedAverage.add(gps.speed);
        this.mapAverageCog.add(gps.course);
        this.mapAverageHdt.add(gps.headingTrue);
        this.mapAverageHdm.add(gps.headingMag);

        const boatDirectionMode=globalStore.getData(keys.properties.boatDirectionMode,'cog');
        data.boatDirection=gps.course;
        let mapCourse=this.mapAverageCog.val();
        const mapUseHdx=! globalStore.getData(keys.properties.courseUpAlwaysCOG);
        if (boatDirectionMode === 'hdt' && gps.headingTrue !== undefined){
            data.boatDirection=gps.headingTrue;
            data.directionMode=boatDirectionMode;
            if (mapUseHdx) mapCourse=this.mapAverageHdt.val();
        }
        if (boatDirectionMode === 'hdm' && gps.headingMag!== undefined){
            data.boatDirection=gps.headingMag;
            data.directionMode=boatDirectionMode;
            if (mapUseHdx) mapCourse=this.mapAverageHdm.val();
        }
        if (globalStore.getData(keys.properties.boatSteadyDetect)){
            const maxSpeed=parseFloat(globalStore.getData(keys.properties.boatSteadyMax)) * NavCompute.NM / 3600.0;
            if (this.speedAverage.val() === undefined || this.speedAverage.val() < maxSpeed){
                data.isSteady=true;
            }
            if (data.boatDirection === undefined){
                data.isSteady=true;
            }
        }
        const tol = globalStore.getData(keys.properties.courseAverageTolerance);
        let mapDirection=globalStore.getData(keys.nav.display.mapDirection,0);
        if (mapCourse !== undefined && ! data.isSteady) {
            const diff=mapCourse-mapDirection;
            if (tol > 0) {
                if (diff < tol && diff > -tol) {
                    const red=1-(tol-Math.abs(diff))/tol;
                    if (red < 1 && red >= 0.2 ){
                        mapCourse=this.mapAverageCog.fract(mapDirection,mapCourse,red);
                    }
                    else {
                        mapCourse = mapDirection;
                    }
                }
            }
            mapDirection=mapCourse;
        }
        else{
            mapDirection=undefined;
        }
        data.mapDirection=mapDirection;
        //store the data asynchronously to avoid any locks
        window.setTimeout(() => {

            globalStore.storeMultiple(data, storeWriteKeys);
        }, 0);
    }

    /**
     * get the center for AIS queries
     * @returns {[navobjects.Point]}
     */
    getAisCenter(){
        const mode=globalStore.getData(keys.properties.aisCenterMode);
        if (mode === 'boat') {
            if (globalStore.getData(keys.nav.gps.valid)) return [globalStore.getData(keys.nav.gps.position)];
            return undefined;
        }
        else if (mode === 'map') {
            return [globalStore.getData(keys.map.centerPosition)];
        }
        if (globalStore.getData(keys.nav.gps.valid)){
                return [globalStore.getData(keys.map.centerPosition),globalStore.getData(keys.nav.gps.position)]
        }
        return [globalStore.getData(keys.map.centerPosition)];
    }

    /**
     * get the routing handler
     * @returns {RouteData|*}
     */
    getRoutingHandler(){
        return this.routeHandler;
    }

    /**
     * get the gps data handler
     * @returns {GpsData}
     */
    getGpsHandler(){
        return this.gpsdata;
    }


    resetTrack(opt_cleanServer?:boolean){
        return this.trackHandler.resetTrack(opt_cleanServer);
    }



    getCurrentPosition(){
        if (globalStore.getData(keys.nav.gps.valid)){
            return globalStore.getData(keys.nav.gps.position);
        }
    }

    getAisHandler(){
        return this.aisData;
    }
}

export default new NavData();
