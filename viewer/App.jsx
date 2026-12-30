//avnav (C) wellenvogel 2019

import React, {createRef, useCallback, useEffect, useRef, useState} from 'react';
import History from './util/history';
import Dynamic from './hoc/Dynamic';
import keys, {ButtonFontSizeFactor} from './util/keys';
import InfoPage from './gui/InfoPage';
import GpsPage from './gui/GpsPage';
import AisPage from './gui/AisPage';
import AddOnPage from './gui/AddOnPage';
import AddressPage from './gui/AddressPage';
import ServerPage from './gui/ServerPage';
import WpaPage from './gui/WpaPage';
import SettingsPage from './gui/SettingsPage';
import NavPage from './gui/NavPage';
import EditRoutePage from './gui/EditRoutePage';
import WarningPage from './gui/WarningPage';
import AddonConfigPage from './gui/AddOnConfigPage';
import {
    DialogContext, DialogDisplay,
    showPromiseDialog
} from './components/OverlayDialog';
import globalStore from './util/globalstore.ts';
import Requests from './util/requests';
import SoundHandler from './components/SoundHandler.jsx';
import Toast,{ToastDisplay} from './components/Toast.tsx';
import KeyHandler, {KeyComponents} from './util/keyhandler.ts';
import LayoutHandler from './util/layouthandler.ts';
import AlarmHandler, {LOCAL_TYPES} from './nav/alarmhandler.ts';
import {useKeyEventHandlerPlain} from './util/UiHelper';
import Mob from './components/Mob.ts';
import Dimmer from './util/dimhandler';
import Button from './components/Button.tsx';
import LeaveHandler from './util/leavehandler';
import {createNewHandlerDialog} from "./components/EditHandlerDialog";
import AndroidEventHandler, {getAndroidApi} from './util/androidInterface.ts';
import remotechannel, {COMMANDS} from "./util/remotechannel";
import base from "./base";
import propertyHandler from "./util/propertyhandler";
import MapHolder from "./map/mapholder";
import NavData from './nav/navdata';
import alarmhandler from "./nav/alarmhandler.ts";
import LocalStorage, {STORAGE_NAMES} from './util/localStorageManager';
import splitsupport from "./util/splitsupport"
import leavehandler from "./util/leavehandler"; //triggers querySplitMode
import fullscreen from "./util/Fullscreen";
import mapholder from "./map/mapholder";
import 'drag-drop-touch';
import {ConfirmDialog} from "./components/BasicDialogs";
import PropTypes from "prop-types";
import Helper from "./util/helper";
import {HistoryContext, useHistory} from "./components/HistoryProvider";
import {RouteSyncDialog} from "./components/RouteInfoHelper";
import {PAGEIDS} from "./util/pageids";
import {useDialogContext} from "./components/DialogContext";
import ChannelsPage from "./gui/ChannelsPage";
import RoutesPage from "./gui/RoutesPage";
import TracksPage from "./gui/TracksPage";
import AisCfgPage from "./gui/AisCfgPage";
import LayoutsPage from "./gui/LayoutsPage";
import ChartsPage from "./gui/ChartsPage";
import addons from "./util/Addons";
import {addonViewManager} from "./components/AddonView";
import {PluginsPage} from "./gui/PluginsPage";
import {RemotePage} from "./gui/RemotePage";
import LoadingPage from "./gui/LoadingPage";
import {CL_BUTTON_TEXT, CL_MAINBT_TEXT} from "./components/ButtonDefs";
import {pageButtons} from "./gui/GpsPageButtons";
import avNavVersion from "./util/avnavVersion";
import imageConfigUrl from './static/images.json?url';
import keyConfigUrl from './static/keys.json?url';
import {reloadPage} from "./util/windowHelper";
import {registerMulti} from "./util/callbackhandler.ts";
import {DialogRoot,showDialog as showNewDialog,useDialog as useNewDialog} from "./components/DialogProvider.tsx";
import DB from './components/DialogButton.tsx'

const DynamicSound=Dynamic(SoundHandler);

//to feed the sound with the alarm sound we have
const alarmStoreKeys={alarms:keys.nav.alarms.all,
    enabled:keys.properties.localAlarmSound,
    gui: keys.gui.global.soundEnabled};
const computeAlarmSound=(state)=> {
    let off = {src: undefined, repeat: undefined};
    if (!state.enabled || !state.gui) return {enabled: false, ...off};
    if (!state.alarms) return {enabled: true, ...off};
    let alarms = AlarmHandler.sortedActiveAlarms(state.alarms);
    if (alarms.length > 0) {
    //only use the first alarm
        return alarmhandler.getAlarmSound(alarms[0]);
    }
    return {enabled:true,...off};
}
//legacy support - hand over to the "old" gui handler
const Other=(props)=>{
        return <React.Fragment>
            <h1>Unknown page {'"'+props.id+'"'}</h1>
            <Button
                name={'main'}
                onClick={()=>props.history.replace(PAGEIDS.NAV)}
            >Main</Button>
        </React.Fragment>
}



const pages={
    [PAGEIDS.INFO]: InfoPage,
    [PAGEIDS.GPS]: GpsPage,
    [PAGEIDS.AIS]: AisPage,
    [PAGEIDS.ADDON]:AddOnPage,
    [PAGEIDS.ADDR]:AddressPage,
    [PAGEIDS.SERVER]:ServerPage,
    [PAGEIDS.WPA]:WpaPage,
    [PAGEIDS.SETTINGS]:SettingsPage,
    [PAGEIDS.NAV]: NavPage,
    [PAGEIDS.ROUTE]:EditRoutePage,
    [PAGEIDS.WARNING]:WarningPage,
    [PAGEIDS.ADDCFG]: AddonConfigPage,
    [PAGEIDS.CHANNELS]: ChannelsPage,
    [PAGEIDS.NROUTE]: RoutesPage,
    [PAGEIDS.TRACKS]: TracksPage,
    [PAGEIDS.AISCFG]: AisCfgPage,
    [PAGEIDS.LAYOUT]: LayoutsPage,
    [PAGEIDS.CHARTS]: ChartsPage,
    [PAGEIDS.PLUGINS]:PluginsPage,
    [PAGEIDS.REMOTE]:RemotePage
};
const Router = (props) => {
    const [location,setLocation]=useState(props.history.currentLocation(true));
    useEffect(()=>{
        return props.history.setCallback((current,lastEntry)=>{
            setLocation(current)
            if (lastEntry) addonViewManager.setPageAddon(lastEntry.location);
        });
    },[props.history])
    const dialogContext = useDialogContext();
    const connectedMode=useRef(true);
    const checkRoutes=useCallback(()=>{
        const current=globalStore.getData(keys.gui.global.connectedMode);
        if (current != connectedMode.current){
            if (current){
                dialogContext.showDialog(()=><RouteSyncDialog
                    deleteLocal={false}
                />)
            }
            connectedMode.current=current;
        }
    })
    useEffect(()=>{
        return globalStore.register(checkRoutes,keys.gui.global.connectedMode);
    })
    useEffect(()=>{
        checkRoutes();
    })
    let Page = location?.location?pages[location.location]:LoadingPage;
    if (Page === undefined) {
        Page = Other;
    }
    let className = Helper.concatsp("pageFrame",
        props.nightMode ? "nightMode" : undefined,
        props.btText? CL_BUTTON_TEXT:undefined,
        props.mainBtText?CL_MAINBT_TEXT:undefined,
        "icon-"+props.iconSet
        );
    let style = {};
    if (props.nightMode) style['opacity'] = globalStore.getData(keys.properties.nightFade) / 100;
    let dimStyle = {opacity: 0.5};
    let nCol=1;
    if (props.windowDimensions && props.buttonWidth && props.fontSize){
        const width=props.windowDimensions.width - props.buttonWidth;
        const limit=props.pageColumnWidth*props.fontSize/14;
        nCol=Math.floor(width/limit);
    }
    return <div className={className}>
        {props.dim ?
            <div
                className="dimm"
                style={dimStyle}
                onClick={() => Dimmer.trigger()}
            />
            : null}
        <Page
            id={location?.location}
            style={style}
            options={location?.options}
            location={location?.location}
            small={props.smallDisplay}
            isEditing={props.isEditing}
            windowDimensions={props.windowDimensions}
            pageColumns={nCol}
        />
    </div>
}
Router.propTypes = {
    history: PropTypes.instanceOf(History).isRequired,
    isEditing: PropTypes.bool,
    windowDimensions: PropTypes.object,
    dim: PropTypes.bool,
    nightMode: PropTypes.bool,
    smallDisplay: PropTypes.bool,
    pageColumnWidth: PropTypes.number,
    buttonWidth: PropTypes.number,
    fontSize: PropTypes.number,
    btText: PropTypes.bool,
    mainBtText: PropTypes.bool,
    iconSet: PropTypes.string
}

const DynamicRouter=Dynamic(Router);
//show one button (unscaled) to be able to compute button sizes
const ButtonSizer=(props)=>{
        let fontSize=props.fontSize/ButtonFontSizeFactor; //unscaled button font size
        let style={fontSize:fontSize+"px"};
        return(
            <div className="buttonSizer" style={style} ref={props.refFunction}>
                <Button name={"dummy"}/>
            </div>
        )};


let lastError={
};


const MainBody = ({ history, nightMode}) => {
    return (
        <HistoryContext history={history}>
        <DialogContext>
            <DialogDisplay name={'app'}/>
            <DynamicRouter
                storeKeys={{
                    sequence: keys.gui.global.propertySequence,
                    reloadSequence: keys.gui.global.reloadSequence,
                    addonsChanged: keys.gui.global.addonsChanged,
                    windowDimensions: keys.gui.global.windowDimensions,
                    dim: keys.gui.global.dimActive,
                    isEditing: keys.gui.global.layoutEditing,
                    layoutSequence: keys.gui.global.layoutSequence,
                    smallDisplay: keys.gui.global.smallDisplay,
                    pageColumnWidth: keys.properties.pageColumnWidth,
                    buttonWidth:keys.gui.global.computedButtonWidth,
                    fontSize: keys.properties.baseFontSize,
                    btText: keys.properties.buttonText,
                    mainBtText: keys.properties.mainBtText,
                    iconSet: keys.properties.buttonIconSet,
                    ...keys.gui.capabilities
                }}
                history={history}
                nightMode={nightMode}
            />
        </DialogContext>
        </HistoryContext>
    )
};
MainBody.propTypes = {
    history: PropTypes.instanceOf(History),
    nightMode: PropTypes.bool,
}

const hideSplash=()=>{
    const spe=document.querySelector("#splash");
    if (spe){
        //spe.style.display="none";
        spe.classList.add('splashHidden');
    }
}
const getAddonButtons=()=>{
    const rt=addons.getAddonButtonNames();
    return rt;
}
const useKeyHelper=(callback,component,action)=>{
    return useKeyEventHandlerPlain(action,component,callback);
}
const HandlerHelper=({history})=>{
    useKeyEventHandlerPlain('mobon','global',()=>{
        Mob.controlMob(true);
    })
    useKeyEventHandlerPlain('mobon','global',()=>{
        Mob.controlMob(true);
    });
    useKeyHelper(()=>{
        Mob.controlMob(false);
    },'global','moboff');
    useKeyHelper(()=>{
        Mob.toggleMob();
    },'global','mobtoggle');
    useKeyHelper(()=>{
        NavData.getRoutingHandler().anchorOn(undefined,undefined,true);
    },'global','anchoron');
    useKeyHelper(()=>{
        NavData.getRoutingHandler().anchorOff();
    },'global','anchoroff');
    useKeyHelper((component,action)=>{
        Dimmer.toggle();
    },KeyComponents.GLOBAL,'toggledimm')
    useKeyHelper((component,action)=>{
        Dimmer.activate();
    },KeyComponents.GLOBAL,'dimmon');
    useKeyHelper((component,action)=>{
        Dimmer.trigger();
    },KeyComponents.GLOBAL,'dimmoff');
    useKeyHelper((component,action)=>{
            if (Object.values(PAGEIDS).indexOf(action) >=0){
                history.push(action);
            }
        },
        KeyComponents.VIEW,Object.values(PAGEIDS));
    useKeyHelper((component,action)=>{
            if (history.isPrevious(PAGEIDS.GPS)){
                history.replace(PAGEIDS.GPS);
            }
            else{
                history.pop();
            }
        },
        KeyComponents.VIEW,'Cancel');
    useKeyHelper((component,action)=>{
            if (! action) return;
            const [page,button]=action.split(':');
            if (!page || ! button) return;
            if (Object.values(PAGEIDS).indexOf(page) >=0){
                history.push(action,{button:button});
            }
        },
        KeyComponents.VIEW,pageButtons.map(v=>PAGEIDS.GPS+":"+v.name));

    //an action to ensure keys are grabbed away even if not really used
    useKeyHelper(()=>{},KeyComponents.GLOBAL,'dummy');
    useEffect(()=>{
        const addonKeyHandler=(component,action)=>{
            const page = addons.findPageForAddon(action);
            if (!page) return;
            if (history.currentLocation() === page) {
                KeyHandler.callHandler(KeyComponents.BUTTON, action);
            } else {
                history.push(page, {button: action});
            }
        }
        KeyHandler.registerHandler(addonKeyHandler,KeyComponents.ADDON,getAddonButtons());
        const cleanup=globalStore.register(()=>{
            KeyHandler.registerHandler(addonKeyHandler,KeyComponents.ADDON,getAddonButtons());
        },keys.gui.global.addonsChanged)
        return ()=>{
            cleanup();
            KeyHandler.deregisterHandler(addonKeyHandler);
        }
    },[history])
    return null
}

function NestedDialog(){
    const {close,closeAll}=useNewDialog()
    return <div className={"newDialog"}>
        <h2>Nested Dialog</h2>
        <DB onClick={close}>Close</DB>
        <DB onClick={closeAll}>CloseAll</DB>
    </div>
}

function TestDialog(){
    const {close,showDialog}=useNewDialog()
    const [remaining, setRemaining] = useState(10);
    useEffect(()=>{
        const iv=window.setInterval(()=>{
            setRemaining(old=>{
                return old-1
            });
        },1000)
        return ()=>window.clearInterval(iv)
    },[])
    useEffect(()=>{
        //if (remaining <=0) close();
    },[remaining])
    return <div className={"newDialog"}>
        <h2>TestDialog</h2>
        <p>Remain: <span>{remaining}</span></p>
        <DB onClick={()=>{
            showDialog(()=><NestedDialog/>,{
                onClose:()=>{
                    console.log("nested closed")
                }
            })
        }}>Nested</DB>
        <DB onClick={()=>{close()}}>Close</DB>
    </div>
}
function DialogShell({children, onBackdropClick}){
    return <div className={"overlay_cover_active"} onClick={()=>onBackdropClick()}>
        <div className={"dialog"} onClick={(ev)=>ev.stopPropagation()}>
            {children}
        </div>
    </div>
}
class App extends React.Component {
    appRef=createRef();
    constructor(props) {
        super(props);
        this.checkSizes=this.checkSizes.bind(this);
        this.keyDown=this.keyDown.bind(this);
        this.state={
            error:0
        };
        this.history=new History();
        this.buttonSizer=null;
        this.serverVersion=globalStore.getData(keys.nav.gps.version); //maybe we should start with the compiled version
        globalStore.storeData(keys.gui.global.onAndroid,false);
        const androidApi=getAndroidApi();
        if (androidApi) {
            base.log("android integration enabled");
            globalStore.storeData(keys.gui.global.onAndroid, true, );
            globalStore.storeData(keys.gui.global.routingServerError, false);
            globalStore.storeData(keys.gui.global.connectedMode, true);
            const receiveAndroidEvent = (key, id) => {
                try {
                    //inform the android part that we noticed the event
                    androidApi.acceptEvent(key, id);
                } catch (e) {
                }
                if (key == 'backPressed') {
                    if (! globalStore.getData(keys.gui.global.ignoreAndroidBack)) {
                        let currentPage = this.history.currentLocation()
                        if (currentPage == PAGEIDS.NAV) {
                            androidApi.goBack();
                            return;
                        }
                        this.history.pop();
                    }
                }
                if (key == 'propertyChange') {
                    globalStore.storeData(keys.gui.global.propertySequence,
                        globalStore.getData(keys.gui.global.propertySequence, 0) + 1);
                }
                if (key == "reloadData") {
                    globalStore.storeData(keys.gui.global.reloadSequence,
                        globalStore.getData(keys.gui.global.reloadSequence, 0) + 1);
                }
                AndroidEventHandler.handleEvent(key, id);
            };
            androidApi.receiveEvent = receiveAndroidEvent;
            splitsupport.subscribe('android', (ev) => {
                receiveAndroidEvent(ev.key, ev.param);
            })
        }

        fullscreen.init();
        Dimmer.init();
        let startpage=PAGEIDS.WARNING;
        let firstStart=true;
        if (LocalStorage.hasStorage()){
            if (LocalStorage.getItem(STORAGE_NAMES.LICENSE) === 'true'){
                startpage=PAGEIDS.NAV;
                firstStart=false;
            }
        }
        if (firstStart){
            propertyHandler.firstStart();
        }

        NavData.startQuery();
        this.pendingActions=[];
        this.pendingActions.push(Requests.getJson(imageConfigUrl, {useNavUrl: false, checkOk: false})
            .then((data) => {
                MapHolder.setImageStyles(data);
            })
            .catch((error) => {
                Toast("unable to load image definitions");
            })
            .then(() => Requests.getJson("/user/viewer/images.json", {useNavUrl: false, checkOk: false})
                .then((data) => {
                    MapHolder.setImageStyles(data);
                })
                .catch((error) => {
                    const canConnect=globalStore.getData(keys.gui.capabilities.canConnect);
                    if (canConnect !== false) Toast("unable to load user image definitions: " + error);
                }))
        );
        this.pendingActions.push(Requests.getJson(keyConfigUrl, {useNavUrl: false, checkOk: false})
            .then(
                (json) => {
                    KeyHandler.registerMappings(json);
                })
            .catch((error) => {
                Toast("unable to load key mappings: " + error);
            })
            .then(() =>
                Requests.getJson("/user/viewer/keys.json", {useNavUrl: false, checkOk: false}).then(
                    (json) => {
                        KeyHandler.mergeMappings(2, json);
                    },
                    (error) => {
                    }
                )
            )
        );
        this.pendingActions.push(Requests.getJson("/user/viewer/splitkeys.json",{useNavUrl:false,checkOk:false}).then(
            (json)=>{
                if (json.version === undefined){
                    throw new Error("missing version");
                }
                if (json.keys === undefined){
                    throw new Error("missing keys");
                }
                propertyHandler.setPrefixKeys(json.keys);
                propertyHandler.resetToSaved();
                propertyHandler.incrementSequence();
            })
            .catch((error)=>{
                console.log("splitkeys.json: "+error);
            }
        ));
        //ensure addonreader before layouthandler
        //to have layout css after addoncss
        this.addonReader=new addons.QueryHandler();
        this.addonReader.start();
        this.pendingActions.push(
            new Promise(resolve => {
                const action=()=>LayoutHandler.loadStoredLayout(true)
                    .then((layout)=>{
                        return(layout);
                    })
                    .catch((error)=>{Toast(error);})
                if (globalStore.getData(keys.gui.global.pluginLoadingDone) ){
                    action().then((data)=>{resolve(data)});
                }
                else{
                        const cleanup=globalStore.register(()=>{
                            cleanup()
                            action().then((rs)=>resolve(rs));
                        },keys.gui.global.pluginLoadingDone);
                    }
                })
        );
        const delayedStart=()=>{
            this.history.push(startpage,{initial:true});
            hideSplash();
            if (androidApi){
                androidApi.applicationStarted();
            }
        }
        Promise.all(this.pendingActions)
             .then(()=>delayedStart(),()=>delayedStart());

        this.newDeviceHandler=this.newDeviceHandler.bind(this);
        this.remoteChannel=remotechannel;
        this.remoteChannel.start();
        this.subscriptions = registerMulti(
            splitsupport.subscribe('stopLeave',()=>{
                if (! globalStore.getData(keys.gui.global.layoutEditing)) {
                    leavehandler.stop();
                }
            }),
            AndroidEventHandler.subscribe('deviceAdded', this.newDeviceHandler),
            this.remoteChannel.subscribe(COMMANDS.setPage, (msg) => {
                let parts = msg.split(/  */);
                try {
                    let location = parts[0];
                    let options = {};
                    if (parts.length > 1) {
                        options = JSON.parse(parts[1]);
                    }
                    if (pages[location] === undefined) {
                        return;
                    }
                    this.history.setFromRemote(location, options);
                } catch (e) {
                }
            }),
            globalStore.register((data) => {
                let lost = data.connectionLost;
                if (lost) {
                    if (globalStore.getData(keys.properties.connectionLostAlarm)) {
                        alarmhandler.startLocalAlarm(LOCAL_TYPES.connectionLost, "Server connection lost");
                    }
                } else alarmhandler.stopAlarm(LOCAL_TYPES.connectionLost);
            }, {connectionLost: keys.nav.gps.connectionLost}),
            globalStore.register((data) => {
                this.checkReload();
            }, [keys.nav.gps.version])
        )
        this.titleSet=false;
    }
    newDeviceHandler(){
        try{
            let devData=getAndroidApi()?.getAttachedDevice();
            if (! devData) return;
            let config=JSON.parse(devData);
            if (config.typeName && config.initialParameters){
                createNewHandlerDialog(config.typeName,config.initialParameters);
            }
        }catch(e){}
    }
    static getDerivedStateFromError(error) {
        lastError.error=error;
        lastError.stack=(error||{}).stack;
        // Update state so the next render will show the fallback UI.
        return { error: 1 };
    }
    componentDidCatch(error,errorInfo){
        lastError.componentStack=(errorInfo||{}).componentStack;
        this.setState({error:2});
    }
    checkSizes(){
        if (globalStore.getData(keys.gui.global.hasActiveInputs,false)) return;
        if (! this.appRef.current) return;
        let current=this.appRef.current.getBoundingClientRect();
        if (! current) return;
        this.computeButtonSizes();
        const dimensions={width:current.width,height:current.height};
        globalStore.storeData(keys.gui.global.windowDimForce,dimensions);
        if (globalStore.getData(keys.gui.global.preventSizeChange,false)) return;
        let small = dimensions.width <globalStore.getData(keys.properties.smallBreak);
        globalStore.storeData(keys.gui.global.smallDisplay,small); //set small before we change dimensions...
        globalStore.storeData(keys.gui.global.windowDimensions,dimensions);

    }
    computeButtonSizes(){
        if (! this.buttonSizer) return;
        let rect=this.buttonSizer.getBoundingClientRect();
        globalStore.storeMultiple(
            {height:rect.height,width:rect.width},
            {height: keys.gui.global.computedButtonHeight,width:keys.gui.global.computedButtonWidth}
        );
    }
    componentDidMount(){
        document.addEventListener("keydown",this.keyDown);
        let iv=window.setInterval(this.checkSizes,1000);
        this.checkSizes();
        this.setState({interval:iv});
        window.addEventListener('resize',this.checkSizes);
        AlarmHandler.start();
        this.newDeviceHandler();

    }
    componentWillUnmount(){
        this.subscriptions();
        document.removeEventListener("keydown",this.keyDown);
        window.removeEventListener('resize',this.checkSizes);
        if (this.state.interval){
            window.clearInterval(this.state.interval);
        }
    }
    keyDown(evt){
        let inDialog=globalStore.getData(keys.gui.global.hasActiveInputs,false);
        KeyHandler.handleKeyEvent(evt,inDialog);
    }

    checkReload(){
        let newVersion=globalStore.getData(keys.nav.gps.version);
        if (newVersion === undefined || newVersion === '') return;
        if (this.serverVersion === undefined){
            //first query
            this.serverVersion=newVersion;
            return;
        }
        if (this.serverVersion === newVersion)return;
        showPromiseDialog(undefined,(props)=><ConfirmDialog {...props} text={"The server version has changed from "+
            this.serverVersion+
            " to "+newVersion+". Would you like to reload?"} title={"Server version change"}/>)
            .then(()=>{
                LeaveHandler.stop();
                reloadPage();
            })
            .catch(()=>this.serverVersion=newVersion);
    }
    render(){
        if (this.state.error){
            LeaveHandler.stop();
            let version=avNavVersion();
            let etext=`VERSION:${version}\nERROR:${lastError.error}\n${lastError.stack}\n${lastError.componentStack}`;
            let etextData='data:text/plain;charset=utf-8,'+encodeURIComponent(etext);
            return <div className="errorDisplay">
                <h1>Internal Error</h1>
                <button
                    className="button"
                    onClick={()=>reloadPage()}
                    >
                    Reload App
                </button>
                <a className="errorDownload button"
                   href={etextData}
                   download="AvNavError"
                    >
                    Download Error
                </a>
                <div className="errorInfo">
                    {etext}
                </div>
                </div>
        };
        let appClass="app";
        let layoutClass=(this.props.layoutName||"").replace(/[^0-9a-zA-Z]/g,'_');
        appClass+=" "+layoutClass;
        if (this.props.smallDisplay) appClass+=" smallDisplay";
        if (this.props.nightMode) appClass+=" nightMode";
        let location=this.history.currentLocation();
        if (location && location !== PAGEIDS.WARNING) {
            if (! this.titleSet) {
                document.title = "AVNav-Web";
                this.titleSet=true;
            }
            globalStore.storeData(keys.gui.global.soundEnabled,true); //onec we hit the firts "normal page" show the enable sound toast
        }
        else{
            document.title = "AVNav-Warning";
        }
        const hasAlarmSounds=! (getAndroidApi() ||
            globalStore.getData(keys.gui.global.preventAlarms) ||
            globalStore.getData(keys.gui.global.preventAlarmSound)
        ) && globalStore.getData(keys.properties.localAlarmSound)
        return <DialogRoot Shell={DialogShell}><div
            className={appClass}
            ref={this.appRef}
            style={{fontSize: this.props.fontSize+"px"}}
            tabIndex="0"
            >
            <HandlerHelper history={this.history}/>
            <MainBody
                history={this.history}
                nightMode={this.props.nightMode}
                />
            { hasAlarmSounds?<DynamicSound
                storeKeys={alarmStoreKeys}
                updateFunction={computeAlarmSound}
                />:
                null}
            <ToastDisplay/>
            <ButtonSizer
                sequence={this.props.sequence}
                fontSize={this.props.buttonFontSize}
                refFunction={(el)=>{
                this.buttonSizer=el;
                this.computeButtonSizes();
            }}/>
            <Button onClick={()=>{
                showNewDialog(()=><TestDialog/>,{
                    onClose:()=>{console.log("TestDialog closed")}
                })
            }} className={'TestButton'}>Test</Button>
        </div>
        </DialogRoot>
    };
}
export default   Dynamic(App,{
  storeKeys:{
      buttonFontSize: keys.properties.style.buttonSize,
      fontSize: keys.properties.baseFontSize,
      smallDisplay: keys.gui.global.smallDisplay,
      nightMode: keys.properties.nightMode,
      layoutName: keys.properties.layoutName,
      sequence: keys.gui.global.propertySequence
  }
});
