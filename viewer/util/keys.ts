/**
 * Created by andreas on 27.07.19.
 */



import AisFormatter from "../nav/aisformatter";
import {ListEntry} from "./EditableParameter.types";
import {PropertyType, PropertyValue} from "./keys.types";

export const DEFAULT_LAYOUT_NAME = "system.default";

const PRFX='__'; //prefix for keys that do not have a description

const K=PRFX+"999"; //the real value does not matter

const valueKeys:string[]=[]; // a list of keys that can be used to display values in widgets
let uniqueId=0;

const getId=():string=>{
    uniqueId++;
    return uniqueId+"";
}

/**
 * data holder for property description
 * @param defaultv
 * @param opt_label
 * @param opt_type
 * @param opt_values either min,max,[step],[decimal] for range or a list of value:label for list
 * @param opt_initial value to be set on first start
 * @constructor
 */
export class Property{
    defaultv: PropertyValue;
    label: string;
    type: PropertyType;
    values?: ListEntry[];
    canChange: boolean;
    description?: string;
    initialValue?: PropertyValue;
    split?:boolean;
    constructor() {
    }
    static create(defaultv:PropertyValue,opt_label?:string,
                opt_type?:PropertyType,
                opt_values?:ListEntry[],
                opt_description?:string,
                opt_initial?:PropertyValue,
                opt_cb?:(instance:Property)=>void){
        const rt=new Property()
        rt.defaultv=defaultv;
        rt.label=opt_label;
        rt.type=(opt_type !== undefined)?opt_type:PropertyType.INTERNAL;
        rt.values=(opt_values !== undefined)?opt_values:[0,1000];//assume range 0...1000
        if (rt.values instanceof Object){
            const v=[];
            for (const k in rt.values){
                v.push(rt.values[k])
            }
            rt.values=v;
        }
        rt.canChange=opt_type !== undefined;
        rt.description=opt_description;
        rt.initialValue=opt_initial;
        if (opt_cb){
            opt_cb(rt)
        }
        const id=getId();
        keyDescriptions[id]={type:'property',value:rt};
        return id;
    }
    isSplit(){
        return this.split;
    }
}

export class SplitProperty extends Property{
    constructor() {
        super();
    }
    static create(defaultv:PropertyValue,opt_label?:string,
           opt_type?:PropertyType,
           opt_values?:ListEntry[],
           opt_description?:string,
           opt_initial?:PropertyValue,
           opt_cb?:(instance:Property)=>void){
        return Property.create(defaultv,opt_label,opt_type,opt_values,opt_description,opt_initial,(instance:Property)=>{
            if (opt_cb){
                opt_cb(instance);
            }
            instance.split=true;
        })
    }
}

/**
 * key with description
 * @param description
 */
const D=(description:string) =>{
    const id=getId();
    keyDescriptions[id]={type:'value',svalue:description};
    return id
}
const UD=(description: string):string=>PRFX+description
const V=() =>{
    const id=getId();
    keyDescriptions[id]={type:'value'};
    return id
}
type KeyType='property'|'value'
interface KeyDescription{
    type:KeyType,
    value?:Property
    svalue?:string
}

const keyDescriptions:Record<string,KeyDescription>={}; //key is a unique id

const propertyDescriptions:Record<string, Property>={}; //will be filled when setting the key values

export class KeyNode{
    __path: string;
    constructor(original:any,path:string){
        Object.assign(this,original);
        this.__path=path;
    }
    getKeys(){
        const rt:Record<string, string>={};
        for (const k in this){
            if (k.substring(0,1) === '_') continue;
            const v=this[k];
            if (typeof(v) !== 'string') continue;
            rt[k]=v;
        }
        return rt;
    }
}

export enum MainExpandMode {
    CURRENT="current",
    NONE="none",
    ALL="all",
    NEVER="never"
}
export enum MainColumns{
    three="3",
    five="5",
    seven="7",
    all="all"
}
export enum AlarmShowMode{
    both="both",
    path="path",
    message="message"
}
export enum ButtonIconSet{
    default="default",
    legacy="legacy",
}

export const ButtonFontSizeFactor=4.0; //divide button size by this factor for font size
/**
 * the keys defined here are intended to give a nice code completion in the IDE.
 * The values defined in the constant are replaced by strings that contain the path during module loading.
 * So e.g. keys.nav.gps.valid will have a string value of 'nav.gps.valid'.
 */
const keys={
    nav:{
        gps:{
            lat: V(),
            lon: V(),
            position: D("an instance of navobjects.Point"),
            course: V(),
            speed: V(),
            rtime: V(), //Date object
            epochms: V(), //received GPS time in ms
            valid: K,
            fixType: V(),
            satUsed: V(),
            satInview: V(),
            fixQuality: V(),
            PDOP: V(),
            HDOP: V(),
            VDOP: V(),
            windAngle: V(),
            windSpeed: V(),
            trueWindAngle: V(),
            trueWindSpeed: V(),
            trueWindDirection: V(),
            positionAverageOn:K,
            speedAverageOn: K,
            courseAverageOn: K,
            depthBelowTransducer: V(),
            depthBelowWaterline: V(),
            depthBelowKeel: V(),
            headingCompass: V(),
            headingMag: V(),
            headingTrue: V(),
            waterTemp: V(),
            waterSpeed: V(),
            magDeviation: V(),
            magVariation: V(),
            currentSet: V(),
            currentDrift: V(),
            sequence: K, //will be incremented as last operation on each receive
            connectionLost: K,
            updatealarm: UD("update counter for alarms"),
            updateleg: UD("update counter for leg"),
            updateconfig: UD("update counter for the server config"),
            version: D("the server version")
        },
        display:{
            boatDirection: D("the direction of the boat to be used for display"),
            directionMode: D("one of cog,hdm,hdt"),
            isSteady: D("will be true if steady detected"),
            mapDirection: D("the direction that will be used to rotate the map with course up")
        },
        alarms:{
            all:K,
        },
        center:{
            course: V(),
            distance: V(),
            markerCourse: V(),
            markerDistance: V()
        },
        wp:{
            course: V(),
            courseRhumbLine: V(),
            courseGreatCircle: V(),
            distance: V(),
            distanceRhumbLine: V(),
            distanceGreatCircle: V(),
            eta: V(), //based on vmg
            xte: V(),
            ttgvmg: V(), //seconds
            ttgsog: V(),
            vmg: V(),
            position: V(),
            name: V(),
            server: V()
        },
        anchor:{
            distance: V(),
            direction: V(),
            watchDistance: V()
        },
        route:{
            name: V(),
            numPoints: V(),
            len: V(),
            remain: V(),
            eta: V(), //based on vmg
            ttgvmg: V(),
            ttgsog: V(),
            nextCourse: V(),
            isApproaching: V()
        },

        ais:{
            nearest: K, //to be displayed
            list:K,
            trackedMmsi: K,
            updateCount:K,
            source:K,
            numtargets:K
        },
        routeHandler:{
            activeName: K,
            editingRoute:K,
            editingIndex: K,
            useRhumbLine: K,
            nextWpMode: UD("switch mode: early, 90, late"),
            nextWpTime: UD("switch time for mode early"),
            currentLeg: UD("the current leg used for routing"),
            currentIndex: UD("the index when working directly on the active route (currentLeg)")
        },
        track:{
            currentTrack:K
        }
    },
    map:{
        lockPosition: K,

        courseUp: K,
        currentZoom:K,
        requiredZoom:K,
        centerPosition:K,
        activeMeasure: K,
        },
    gui:{
        capabilities:{
            addons:K,
            uploadCharts:K,
            plugins:K,
            uploadRoute:K,
            uploadLayout:K,
            uploadUser:K,
            uploadImages:K,
            uploadImport: K,
            uploadOverlays: K,
            uploadTracks: K,
            uploadSettings: K,
            uploadPlugins: K,
            canConnect: K,
            config: K,
            debugLevel: K,
            log: K,
            remoteChannel: K,
            fetchHead: K,
            chartStatus:K,
            shutdown:K,
            canRestart:K
        },
        global:{
            splitMode: K,
            smallDisplay: K,
            onAndroid:K,
            propertySequence:K,
            propertiesLoaded: K,
            hasActiveInputs: K,
            preventSizeChange:K,
            windowDimensions: K,
            windowDimForce: UD("will always update - regardless of preventSizeChange"),
            layoutEditing:K,
            layoutSequence: K, //updated on layout load
            layoutReverts: K,
            reloadSequence: K, //will be changed if new data from server
            toastText:K,
            toastTimeout:K,
            toastCallback:K,
            soundEnabled: UD("only enable sound once we reach the mainpage"),
            dimActive: K,
            computedButtonHeight: K,
            computedButtonWidth: K,
            isFullScreen: K,
            remoteChannelState:K,
            preventAlarms: K,
            preventAlarmSound: K,
            ignoreAndroidBack: K,
            remoteChannelActive: K,
            navUrl: K,
            unloadedJsChanges:K,
            updatedJsModules:K,
            pluginLoadingDone:K,
            settingsChanged:K,
            addonsChanged:K,
            connectedMode:K,
            addonViewChanged:K,
            mainNavVisible:K,
            chartEntrySequence:K,
            addonFrameVisible:K,
            routingServerError:K,
            fontFamily:K, //computed font family
        },
        gpspage:{
            pageNumber:K,
        },
        addonpage:{
            activeAddOn:K,
        },
        addresspage:{
            addressList:K
        },
        aispage:{
            searchActive: K,
            searchValue: K,
            sortField: K
        }

    },
    //all keys below this one are the former properties
    //they will be written to local storage on change
    //and the store will be filled with initial values on start
    properties: {
        layers: {
            ais: Property.create(true, "AISLayer", PropertyType.CHECKBOX),
            track: Property.create(true, "TrackLayer", PropertyType.CHECKBOX),
            nav: Property.create(true, "NavigationLayer", PropertyType.CHECKBOX),
            boat: Property.create(true, "BoatLayer", PropertyType.CHECKBOX),
            grid: Property.create(true, "Show Grid", PropertyType.CHECKBOX),
            compass: Property.create(true, "Show Compass", PropertyType.CHECKBOX),
            base: Property.create(true, "Show Base Map", PropertyType.CHECKBOX),
            scale: Property.create(true,"Show ScaleLine", PropertyType.CHECKBOX),
            user: Property.create(true,"Show User/Plugin objects",PropertyType.CHECKBOX)
        },
        startLastSplit: Property.create(false,"start with last split mode",PropertyType.CHECKBOX),
        localAlarmSound: Property.create(true, "Alarm Sound", PropertyType.CHECKBOX),
        alarmVolume: Property.create(50,"Alarm Volume (0...100)",PropertyType.RANGE,[0,100]),
        alarmShowMode: Property.create(AlarmShowMode.both,"Alarm info",PropertyType.SELECT,Object.values(AlarmShowMode),
            "Type of information to be shown in the alarm widget:\nboth: show path and message\npath: show path\nmessage: show message"),
        readOnlyServer: Property.create(false),
        silenceSound: Property.create("sounds/1-minute-of-silence.mp3"),
        pluginCatalog: Property.create("https://raw.githubusercontent.com/wellenvogel/avnav-plugin-catalog/refs/heads/master/docs/_data/plugins.yml"),
        pluginCatalogUi: Property.create("https://wellenvogel.github.io/avnav-plugin-catalog/en/list.html"),
        maxZoom: Property.create(21),  //only allow upscaling up to this zom level
        courseAverageLength: Property.create(10,"average interval for map course up",PropertyType.RANGE,[1,30],"how many values will be used to compute a moving average for course up"), //moving average for course up
        courseAverageTolerance: Property.create(15, "Rotation Tolerance", PropertyType.RANGE, [1, 30],"for course changes below this value the map rotation will be delayed"), //tolerance for slow rotation
        courseUpAlwaysCOG: Property.create(false,"CourseUp always COG",PropertyType.CHECKBOX,undefined,"always use COG to compute the map rotation (otherwise it depends on the boat direction - normally HDT)"),
        maxButtons: Property.create(8),
        autoUpdateUserCss: Property.create(true,"AutoUpdate user.css",PropertyType.CHECKBOX,undefined,"automatically update the AvNav display if you save the user.css during editing"),
        positionQueryTimeout: Property.create(1000, "Position (ms)", PropertyType.RANGE, [500, 5000, 10]), //1000ms
        trackQueryTimeout: Property.create(5000, "Track (ms)", PropertyType.RANGE, [500, 10000, 10]), //5s in ms
        routeQueryTimeout: Property.create(1000, "Route (ms)", PropertyType.RANGE, [500, 10000, 10]), //5s in ms
        chartQueryTimeout: Property.create(30000, "ChartOverview (ms)", PropertyType.RANGE, [500, 200000, 100]),
        connectionLostAlarm: Property.create(true,"Connection Lost alarm",PropertyType.CHECKBOX),//5s in ms
        courseAverageInterval: Property.create(0, "Course average", PropertyType.RANGE, [0, 20, 1],"How many values will be used to compute the average. The unit is the Position query interval."), //unit: query interval
        speedAverageInterval: Property.create(0, "Speed average", PropertyType.RANGE, [0, 20, 1],"How many values will be used to compute the average. The unit is the Position query interval."), //unit: query interval
        positionAverageInterval: Property.create(0, "Position average", PropertyType.RANGE, [0, 20, 1],"How many values will be used to compute the average. The unit is the Position query interval."), //unit: query interval
        bearingColor: Property.create("#DDA01F", "Bearing Color", PropertyType.COLOR,undefined,"color for the bearing (course) to the current waypoint"),
        bearingWidth: Property.create(3, "Bearing Width", PropertyType.RANGE, [1, 10],"width in px for drawing the bearing (course) to the next waypoint"),
        routeColor: Property.create("#27413B", "Color", PropertyType.COLOR,undefined,"color for drawing the legs of the current route"),
        routeWidth: Property.create(2, "Width", PropertyType.RANGE, [1, 10],"width in px for drawing the legs of the current route"),
        routeWpSize: Property.create(7, "WPSize", PropertyType.RANGE, [5, 30],"diameter in px for the route points of the current route"),
        routeApproach: Property.create(200, "Approach(m)", PropertyType.RANGE, [20, 2000],"distance in m to the target waypoint that must be reached for the waypoint alarm and for checking to switch to the next waypoint"),
        routeShowLL: Property.create(false, "showLatLon", PropertyType.CHECKBOX,undefined,"if set show lat/lon of points in the route instead of direction and course"), //show latlon or leg course/len
        navCircleColor: Property.create("#D71038", "Vector / Circle Color", PropertyType.COLOR,undefined,"color used for drawing the circles around the boat position"),
        navCircleWidth: Property.create(1, "Vector / Circle Width", PropertyType.RANGE, [1, 10],"width in pixel for the nav circles"),
        navBoatCourseTime: Property.create(600,"Boat Course Vector Length(sec)", PropertyType.RANGE,[1,3600],"Length (in seconds) of the course vector of the boat and of AIS targets. The end of the course vector is the point that the boat will reach after this time."),
        anchorCircleColor: Property.create("#D71038", "Anchor Circle Color", PropertyType.COLOR,undefined,"color being used for the anchor watch circle"),
        anchorCircleWidth: Property.create(1, "Anchor Circle Width", PropertyType.RANGE, [1, 10],"width in pixel for the anchor watch circles"),
        navCircle1Radius: Property.create(300, "Circle 1 Radius(m)", PropertyType.RANGE, [0, 5000, 10],"Radius in meters for the first nav circle. Set to 0 to hide the first circle"),
        navCircle2Radius: Property.create(1000, "Circle 2 Radius(m)", PropertyType.RANGE, [0, 5000, 10],"Radius in meters for the second nav circle. Set to 0 to hide the second circle"),
        navCircle3Radius: Property.create(0, "Circle 3 Radius(m)", PropertyType.RANGE, [0, 10000, 10],"Radius in meters for the third nav circle. Set to 0 to hide the third circle"),
        boatIconScale: Property.create(1,"Boat Icon Scale",PropertyType.RANGE, [0.5,5,0.1],"relative size of the boat icon"),
        boatDirectionMode: Property.create('cog','boat direction',PropertyType.LIST,['cog','hdt','hdm'],"Which value should be used to show the direction of the boat. If the value is not available it will fall back to COG."),
        boatDirectionVector: Property.create(true,'add dashed vector for hdt/hdm',PropertyType.CHECKBOX,undefined,"If set a dashed vector is shown for HDM/HDT - depending on boat direction - with the same length as the course vector."),
        boatSteadyDetect: Property.create(false,'zero SOG detect',PropertyType.CHECKBOX,undefined,"If set AvNav will check if the boat speed is close to zero (zero detect below for the value). If detected the boat icon will change and no course vector is drawn."),
        boatSteadyMax: Property.create(0.2,'zero SOG detect below (kn)',PropertyType.RANGE,[0.1,1.0,0.05],"Maximal speed in knots that is still considered to be zero"),
        measureColor: Property.create('red','Measure display color',PropertyType.COLOR,undefined,"the color being used to draw the measure line"),
        centerColor: Property.create('black','Crosshair color',PropertyType.COLOR,undefined,"the color being used to draw the crosshair at map center"),
        centerSize: Property.create(55,'Crosshair size',PropertyType.RANGE,[10,300],"the size in pixel of the crosshair at map center"),
        centerWidth: Property.create(2,"Crosshair width",PropertyType.RANGE,[1,30],'The line width of the crosshair at map center'),
        anchorWatchDefault: Property.create(300, "AnchorWatch(m)", PropertyType.RANGE, [0, 1000, 1],"default value for the anchor watch distance"),
        markerDefaultName: Property.create('Waypoint','default WP name',PropertyType.STRING,undefined,"default name for a waypoint"),
        trackColor: Property.create("#942eba", "Color", PropertyType.COLOR,undefined,"color used to draw the current track"),
        trackWidth: Property.create(3, "Width", PropertyType.RANGE, [1, 10],"width in pixel for the current track"),
        trackInterval: Property.create(30, "Point Dist.(s)", PropertyType.RANGE, [5, 300],"Minimal distance in seconds between 2 drawn track points. Should not be lower then the distance at the server side."), //seconds
        initialTrackLength: Property.create(24, "Length(h)", PropertyType.RANGE, [1, 48],"Length of the current track - in hours"), //in h
        aisQueryTimeout: Property.create(5000, "AIS (ms)", PropertyType.RANGE, [1000, 10000, 10],"Interval in ms for querying the server for AIS data"), //ms
        aisDistance: Property.create(20, "Range(nm)", PropertyType.RANGE, [1, 1000],"Maximal distance of an AIS target from the boat and/or the map center to be shown"), //distance for AIS query in nm
        aisUseCourseVector: Property.create(true, "use Course Vector", PropertyType.CHECKBOX,undefined,"Show a course vector for AIS targets"),
        aisCurvedVectors: Property.create(true, "curved vectors", PropertyType.CHECKBOX,undefined,"if set consider the ROT of an AIS target to draw a curved vector"),
        aisRelativeMotionVectorRange: Property.create(0, "relative motion vector range (nm)", PropertyType.RANGE, [0, 100],"show relative AIS motion vectors only for targets within this distance (nm) from the boat"),
        aisShowEstimated: Property.create(true,"show estimated position", PropertyType.CHECKBOX,undefined,"Show the estimated position of an AIS target as a ghost image"),
        aisCpaEstimated: Property.create(true,"CPA/BRG from estimated",PropertyType.CHECKBOX,undefined,"Use the estimated position of an AIS target to compute CPA and BRG. If unset the last received position is used."),
        aisEstimatedOpacity: Property.create(0.4,"estimated image opacity",PropertyType.RANGE,[0.1,1,0.05],"opacity for the AIS ghost images at the estimated position"),
        aisUseHeading: Property.create(true,"use heading for direction",PropertyType.CHECKBOX,undefined,"use the heading of an AIS target for its rotation on the map"),
        aisIconBorderWidth: Property.create(3, "Border Width", PropertyType.RANGE, [0, 10],"If the default AIS icons are used this is the width in pixel of their border."),
        aisIconScale: Property.create(1,"Icon Scale",PropertyType.RANGE, [0.5,5,0.1],"the relative size of the AIS target icons"),
        aisClassbShrink: Property.create(0.6,"Class B rel size",PropertyType.RANGE, [0.1,2,0.1],"relative size for AIS class B targets compared to class A targets"),
        aisMinDisplaySpeed: Property.create(0.2,"boat/target below (kn) not moving",PropertyType.RANGE,[0.05,40],"If an AIS target or the boat is below this speed (SOG) it is considered to not moving for the AIS computations"),
        aisOnlyShowMoving: Property.create(false,"hide moored targets",PropertyType.CHECKBOX,undefined,"Hide slow class A targets reporting moored and slow class B targets. Keep anchored vessels and navigation aids visible. The speed threshold below still applies."),
        aisListUpdateTime: Property.create(5,"update time(s) for list",PropertyType.RANGE,[1,20],"time in seconds between two updates of the list of AIS targets"),
        aisReducedList: Property.create(false,"reduce details in list",PropertyType.CHECKBOX,undefined,"if set show less information for each target in the list of AIS targets"),
        aisHideTime: Property.create(15,"hide time(s)",PropertyType.RANGE,[1,3600],"If you hide an AIS target from the info dialog it will remain hidden for this time (in seconds)"),
        aisLostTime: Property.create(600,"lost time (s)",PropertyType.RANGE, [1,3600],"after this time (in seconds) since the last received message, an AIS target is considered lost and drawn as a ghost image"),
        aisCenterMode: Property.create('both',"center for AIS range",PropertyType.LIST,['both','boat','map'],"what is the center when deciding if an AIS target is still within the range of interest and should be shown"),
        aisListLock: Property.create(false,"lock ais list",PropertyType.CHECKBOX),
        aisMarkAllWarning: Property.create(true,"mark ALL warning targets", PropertyType.CHECKBOX,undefined,"if set all AIS targets that match the warning criteria are flagged red on the map, otherwise only the most important one"),
        aisShowErrors: Property.create(false,"show AIS computation errors",PropertyType.CHECKBOX,undefined,"if set and the AIS computations have some errors they will be shown when entering the navigation page"),
        clickTolerance: Property.create(60, "Click Tolerance", PropertyType.RANGE, [10, 120],"range in pixel around the click point on the map when searching for objects to be shown in the feature info"),
        maxAisErrors: Property.create(3), //after that many errors AIS display will be switched off
        maxAisTPA: Property.create(3),    //max. computed AIS TPA time in h (otherwise we do not consider this)
        aisWarningCpa: Property.create(500, "Warning-CPA(m)", PropertyType.RANGE, [100, 5000, 10],"if a target has a computed CPA distance below this value (in meters) it matches the warning criteria"), //m for AIS warning (500m)
        aisWarningTpa: Property.create(900, "Warning-TPA(s)", PropertyType.RANGE, [30, 3600, 10],"if the computed TCPA is below this value (in seconds) it matches the warning criteria "), //in s - max time for tpa warning (15min)
        aisTextSize: Property.create(14, "Text Size(px)", PropertyType.RANGE, [8, 24],"size in pixel for the text at AIS targets"), //in px
        aisShowA: Property.create(true,"Show class A",PropertyType.CHECKBOX,undefined,"show class A AIS targets"),
        aisShowB: Property.create(true,"Show class B",PropertyType.CHECKBOX,undefined,"show class B AIS targets"),
        aisShowOther: Property.create(false,"Show other",PropertyType.CHECKBOX,undefined,"show AIS targets that are neither class A nor B - like Atons"),
        aisFirstLabel: Property.create('nameOrmmsi','First label',PropertyType.SELECT,[{label:'--none--',value:undefined}].concat(AisFormatter.getLabels()),"First text for AIS targets on the map"),
        aisSecondLabel: Property.create(undefined,'Second label',PropertyType.SELECT,[{label:'--none--',value:undefined}].concat(AisFormatter.getLabels()),"Second text for AIS targets on the map"),
        aisThirdLabel: Property.create(undefined,'Third label',PropertyType.SELECT,[{label:'--none--',value:undefined}].concat(AisFormatter.getLabels()),"Third text for AIS targets on the map"),
        statusQueryTimeout: Property.create(8000), //ms
        networkTimeout: Property.create(8000,"Network timeout(ms)",PropertyType.RANGE,[1000,20000,100]),
        wpaQueryTimeout: Property.create(10000), //ms
        centerDisplayTimeout: Property.create(45000), //ms - auto hide measure display (0 - no auto hide)
        maxGpsErrors: Property.create(3), //after that much invalid responses/timeouts the GPS is dead
        routingTextSize: Property.create(14, "Text Size(px)", PropertyType.RANGE, [8, 36]), //in px
        fontShadowColor: Property.create('#fff',"Font Shadow Color", PropertyType.COLOR,undefined,"A color for the shadow of text on the map"),
        fontShadowWidth: Property.create(3,"font shadow width(px)",PropertyType.RANGE,[0,10],"the width in pixel for the shadow of text on the map"),
        fontColor: Property.create('#000',"font color",PropertyType.COLOR,undefined,"The color for text on the map"),
        routeCatchRange: Property.create(50,"route point snap distance %", PropertyType.RANGE,[0,100]),
        nightFade: Property.create(50, "NightDim(%)", PropertyType.RANGE, [1, 99],"Value in % to dim the display for night mode"), //in px
        nightChartFade: Property.create(30, "NightChartDim(%)", PropertyType.RANGE, [1, 99],"Value in % to dim the chart display for night mode"), //in %
        dimFade: Property.create(0,"Dim Fade(%)",PropertyType.RANGE,[0,60]),
        showSplitButton: Property.create(true,"Show Split Button", PropertyType.CHECKBOX),
        baseFontSize: Property.create(14, "Base Font(px)", PropertyType.RANGE, [8, 28],"The base font size for all text except for widgets"),
        pageColumnWidth: Property.create(350,"Pages Column Width",PropertyType.RANGE,[200,800],"The minimal width for one columns on pages with multiple columns. Show multiple columns if the window width is n x this width."),
        widgetFontSize: Property.create(14, "Widget Base Font(px)", PropertyType.RANGE, [8, 28],"The base fonst size for widgets. Particular widgets typically define their font sizes relative to this value."),
        allowTwoWidgetRows: Property.create(true, "2 widget rows", PropertyType.CHECKBOX,undefined,"If set the bottom display on map pages will allow for two row of widgets"),
        autoZoom: Property.create(true, "automatic zoom", PropertyType.CHECKBOX,undefined,"If set the map will automatically switch to lower zoom levels if there are no tiles for the selected zoom level."+
            "This only works when the map is locked to the boat and if AvNav could get an info on which tiles are available (like for mbtiles or gemf)."),
        nightMode: Property.create(false, "NightMode", PropertyType.CHECKBOX),
        nightColorDim: Property.create(60, "Night Dim for Colors", PropertyType.RANGE, [5, 100]), //should match @nightModeVale in less
        smallBreak: Property.create(480, "portrait layout below (px)", PropertyType.RANGE, [200, 9999],"If the display with in pixel is below this value the \"small\" flag for the layout is set"),
        dashboardNum: Property.create(5,"number of dashboards",PropertyType.RANGE,[1,10],
            'The maximum number of dashboard pages. Pages are only shown if widgets are assigned during layout editing'),
        mapClickWorkaroundTime: Property.create(300, "time to ignore events map click", PropertyType.RANGE, [0, 1000]),
        wpButtonTimeout: Property.create(30,"time(s) for auto hiding wp buttons",PropertyType.RANGE,[2,3600]),
        hideButtonTime: Property.create(30,"time(s) to hide buttons on enabled pages",PropertyType.RANGE,[2,90]),
        showButtonShade: Property.create(true,"show shade when buttons hidden",PropertyType.CHECKBOX),
        autoHideNavPage: Property.create(false,"auto hide buttons on NavPage",PropertyType.CHECKBOX),
        autoHideGpsPage: Property.create(false,"auto hide buttons on Dashboard Pages",PropertyType.CHECKBOX),
        toastTimeout: Property.create(15,"time(s) to display messages",PropertyType.RANGE,[2,3600]),
        layoutName: SplitProperty.create(DEFAULT_LAYOUT_NAME,"Layout name",PropertyType.LAYOUT),
        mainNavCols: Property.create(3,"main nav columns",PropertyType.LIST,Object.values(MainColumns),
            'number of button columns in the main nav menu when entries are expanded'),
        mainNavExpand: Property.create('none',"main nav expand",PropertyType.LIST,Object.values(MainExpandMode),
            "Which entries of the main nav menu should be expanded when opening.\n" +
            "CURRENT: buttons of current page\n" +
            "NONE: no page\n" +
            "ALL: all pages\n" +
            "NEVER: no page, hide buttons"),
        mainAll: Property.create(true,"show all",PropertyType.CHECKBOX,undefined,'Show all items in main menu. When disabled show only the items really necessary while under way (hide most configuration and settings items).'),
        mobMinZoom: Property.create(16,"minzoom for MOB",PropertyType.RANGE,[8,20],"the zoom that is automatically set when MOB is activated (except if the zoom was already higher)"),
        buttonCols: Property.create(false,"2 button columns",PropertyType.CHECKBOX,undefined,"if set there will always be 2 button columns instead of an overflow button"),
        buttonText: Property.create(true,"text on buttons",PropertyType.CHECKBOX,undefined,"show a small text on normal buttons"),
        mainBtText: Property.create(true,"text on main menu buttons",PropertyType.CHECKBOX,undefined,"show a button text in the main menu"),
        showDimNavPage: Property.create(true,"show dimm on nav page",PropertyType.CHECKBOX,undefined,"show the dimm button on the nav page"),
        showDimGpsPage: Property.create(true,"show dimm on dashboard",PropertyType.CHECKBOX,undefined,"show the dimm button on dashboard pages"),
        buttonTitleTime: Property.create(4,"tooltip time(s)",PropertyType.RANGE,[0,20],'the time for showing the tooltip, 0 to disable'),
        buttonIconSet: Property.create(ButtonIconSet.default,"icon set", PropertyType.SELECT,[ButtonIconSet.default,ButtonIconSet.legacy],
            'Select the icon set to be used for buttons (and at other places)\ndefault: new. modern icon set. Use this also when customizing icons.\nlegacy: AvNav legacy icons'),
        titleIcons: Property.create(true,"red icons in title",PropertyType.CHECKBOX,undefined,"show some red icons in page headers for anchor watch, measure, disconnected mode,..."),
        titleIconsGps: Property.create(true,"title icons on dashboard page",PropertyType.CHECKBOX,undefined,"if set the red icons are also shown on dashboard pages"),
        featureInfo: Property.create(true,"Feature Info on Click",PropertyType.CHECKBOX,undefined,"bring up the feature list when clicking on the map"),
        measureRhumbLine: Property.create(true,"Measure rhumb line (false: great circle)",PropertyType.CHECKBOX,undefined,"if set the measure function will use the rhumb line mode"),
        mapUpZoom: Property.create(6,"zoom up lower layers",PropertyType.RANGE,[0,8],"If a tile fails to load (typically the server does not have one) AvNav will try lower zoom levels and scale up the tiles."+
            "This can impact performance as more network request are made and the scaling will need computation power in the browser."),
        mapOnlineUpZoom: Property.create(4,"zoom up lower layers for online sources",PropertyType.RANGE,[0,6],"If a tile fails to load for an online map (typically the server does not have one) AvNav will try lower zoom levels and scale up the tiles."+
            "This can impact performance as more network request are made and the scaling will need computation power in the browser."),
        mapScale: Property.create(1,"scale the map display",PropertyType.RANGE,[0.3,5],"scale the map display."),
        mapFloat: Property.create(false,"float map behind buttons",PropertyType.CHECKBOX,undefined,"Normally buttons are outside of the map area. If you set this flag the map will float behind buttons."),
        mapLockMode: Property.create('center','lock boat mode',PropertyType.LIST,['center','current','ask'],"How the map should be locked when clicking the lock button"+
            "center: center the boat on the screen, current: keep the boat at the location on the screen, ask: ask the user"),
        mapLockMove: Property.create(true,'allow move when locked',PropertyType.CHECKBOX,undefined,"allow to move the map while locked to the boat position"),
        mapSequenceTime: Property.create(2000,"change check interval(ms)",PropertyType.RANGE,[500,10000,100],"time in ms to check for changes of the map to trigger a reload"),
        mapScaleBarText: Property.create(true,"Show text on scale bar",PropertyType.CHECKBOX),
        mapZoomLock: Property.create(true,"Lock to int zoom levels with buttons", PropertyType.CHECKBOX,undefined,"If set the zoom will always change to an integer value when using the + and - buttons"),
        mapAlwaysCenter: Property.create(true,"Show center cross when locked",PropertyType.CHECKBOX,undefined,"show the cross in the map center also when being locked"),
        mapSaveCenterTimeout: Property.create(10,"Min save center interval(s)",PropertyType.RANGE,[5,100,5]),
        remoteChannelName: SplitProperty.create('0','remote control channel',PropertyType.LIST,['0','1','2','3','4'],"the remote control channel that is used by this AvNav display instance",0),
        remoteChannelRead: SplitProperty.create(false,'read from remote channel',PropertyType.CHECKBOX),
        remoteChannelWrite: SplitProperty.create(false,'write to remote channel',PropertyType.CHECKBOX),
        remoteGuardTime: Property.create(2,'time(s) to switch read/write',PropertyType.RANGE,[1,10],"Time in seconds to automatically switch between read and write on a remote channel. Any remote messages received within this time after an own send are ignored."),
        remoteDimGuard: Property.create(200,'time (ms) before a toggle is accepted from remote',PropertyType.RANGE,[100,1000]),

        style: {
            buttonSize: Property.create(50, "Button Size(px)", PropertyType.RANGE, [35, 100]),
            aisWarningColor: Property.create("#FA584A", "Warning", PropertyType.COLOR),
            aisNormalColor: Property.create("#EBEB55", "Normal", PropertyType.COLOR),
            aisNearestColor: Property.create('#70F3AF', "Nearest", PropertyType.COLOR),
            aisTrackingColor: Property.create('#f8a601', "Tracking", PropertyType.COLOR),
            routeApproachingColor: Property.create('#FA584A', "Approach", PropertyType.COLOR),
            useHdpi: Property.create(true,"Increase Fonts on High Res",PropertyType.CHECKBOX,undefined,"Scale up text, lines and points on the map on high resolution displays",true)
        },
        /**
         * old properties are kept here to avoid warnings on import
         */
        windScaleAngle: Property.create(50, "red/green Angle Wind", PropertyType.DELETED, [5, 90, 1]),
        aisUseRelMotionVector: Property.create(false, "relative motion vectors", PropertyType.DELETED),
        aisUseTurnIndicator: Property.create(false, "turn indicator", PropertyType.DELETED),
        showClock: Property.create(true, "show clock", PropertyType.DELETED),
        showZoom: Property.create(true, "show zoom", PropertyType.DELETED),
        showWind: Property.create(true, "show wind", PropertyType.DELETED),
        showDepth: Property.create(true, "show depth", PropertyType.DELETED),
        windKnots: Property.create(true, "wind knots", PropertyType.DELETED),
        showMeasure: Property.create(true,"Show Measure Button",PropertyType.DELETED),
        emptyFeatureInfo: Property.create(true,"Always Info on Chart Click",PropertyType.DELETED),
        minAISspeed: Property.create(0.1,"",PropertyType.DELETED), //minimal speed in m/s that we consider when computing cpa/tcpa
        navUrl: Property.create("/api","",PropertyType.DELETED),
        lastLoadedName: Property.create('system.default','',PropertyType.DELETED),
        connectedMode: Property.create(true, "connected", PropertyType.DELETED),
        cancelTop: Property.create(false,"Back button top",PropertyType.DELETED),
        showDimButton: Property.create(true,"Show Dim Button",PropertyType.DELETED),
        showFullScreen: Property.create(true,"Show Fullscreen Button",PropertyType.DELETED),
        startNavPage: Property.create(false,"start with last map",PropertyType.DELETED),
        nightModeNavPage: Property.create(true,"show night mode on navpage",PropertyType.DELETED),
        routingServerError: Property.create(true, "ServerError", PropertyType.DELETED), //notify comm errors to server,
        fontBase: Property.create("Verdana","Font Base",PropertyType.DELETED),
    }
} as const;

//replace all leaf values with their path as string
function update_keys(base:Record<string,any>,name?:string){
    for (const k in base){
        const cname=name?(name+"."+k):k;
        const current=base[k];
        if (typeof (current) === 'object'){
            update_keys(current,cname);
            base[k]=new KeyNode(base[k],cname);
        }
        else{
            const description=keyDescriptions[current];
            base[k]=cname;
            if (description){
                if (description.type === 'property'){
                    propertyDescriptions[cname]=description.value;
                }
                if (description.type === 'value'){
                    valueKeys.push(cname);
                }
            }
        }
    }
}

update_keys(keys);


export const KeyHelper = {
    keyNodeToString:(keyNode:KeyNode|any,subKey?:string)=> {
        if (!keyNode) return;
        if (typeof keyNode !== 'object') return;
        if (typeof(keyNode.__path) === "undefined") return;
        if (subKey == null) return keyNode.__path;
        if (! (subKey in keyNode)) throw new Error(`subkey ${subKey} for ${keyNode.__path} does not exist`);
        return keyNode.__path+"."+subKey;
    },
    /**
    * get the default values in a form suitable
    * for calling storeMultiple at the store API
    */
    getDefaultKeyValues:()=> {
        const values:Record<string,PropertyValue> = {};
        for (const k in propertyDescriptions) {
            const description = propertyDescriptions[k];
            if (description.defaultv !== undefined) {
                    values[k] = description.defaultv;
            }
        }
        return values;
    },
    getPropertyDescriptions: ():Record<string, Property> => {
        return propertyDescriptions;
    },
    /**
     * return all the keys as an array of strings
     * the input can be any type that can be used in store functions
     * @param keyObject
     * @param expandKeyNode if false just return the keyNode path
     */
    flattenedKeys:(keyObject:any,expandKeyNode:boolean=true):string[]=>{
        if (typeof keyObject === 'string') return [keyObject]; //fast path
        let rt:string[]=[];
        if (keyObject instanceof Array) {
            for (const kv of keyObject) {
                rt=rt.concat(KeyHelper.flattenedKeys(kv))
            }
            return rt
        }
        if (typeof(keyObject) === 'object'){
            if ('__path' in keyObject && ! expandKeyNode){
                //KeyNode
                rt.push(KeyHelper.keyNodeToString(keyObject))
                return rt;
            }
            for (const kv of Object.values(keyObject)){
                if (typeof kv ==='object'){
                    rt=rt.concat(KeyHelper.flattenedKeys(kv))
                }
                else{
                    rt.push(kv+"");
                }
            }
            return rt;
        }
        return [keyObject as string]

    },
    getValue:(obj:any,path:string,opt_skip?:number)=>{
        const parts=path.split('.');
        let current=obj;
        let rt=undefined;
        for (let i=opt_skip||0;i<parts.length;i++){
            if (typeof(current) !== 'object') return;
            rt=current[parts[i]];
            current=current[parts[i]];
        }
        return rt;
    },
    /**
     * get a list of keys that can be used for the display in si9mple widgets
     * @return {Array}
     */
    getValueKeys:()=>{
        return valueKeys;
    },
    removeNodeInfo:(keys:any)=>{
        if (! (keys instanceof Object)) return keys;
        if (keys.__path !== undefined) {
            const rt={...keys};
            delete rt.__path;
            return rt;
        }
        return keys;
    }
};

export default  keys;
