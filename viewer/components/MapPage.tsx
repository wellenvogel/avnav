/**
 * Created by andreas on 02.05.14.
 * a page component that displays a map
 * and widget containers
 */

import Dynamic, {useStore, useStoreState} from '../hoc/Dynamic';
// @ts-ignore
import Visible from '../hoc/Visible';
import {ItemListEntry} from './ItemList';
import globalStore from '../util/globalstore';
import keys from '../util/keys';
import React, {ReactElement, ReactNode, SyntheticEvent, useCallback, useEffect, useRef, useState} from 'react';

import {PageFrame, PageLeft, PageProps} from './Page';
import Toast from './Toast';
import {showPromiseDialog} from './OverlayDialog';
import WidgetFactory from '../components/WidgetFactory';
// @ts-ignore
import mapholder from '../map/mapholder';
import LayoutHandler, {LAYOUT_OPTIONS} from '../util/layouthandler';
// @ts-ignore
import EulaDialog from './EulaDialog';
import Helper, {concatsp} from "../util/helper";
import LocalStorage, {STORAGE_NAMES} from '../util/localStorageManager';
import {DynamicTitleIcons} from "./TitleIcons";
import ButtonList from "./ButtonList";
import base from "../base";
import {PageType} from "../util/pageids";
import Button, {ButtonDef} from "./Button";
import {ChartEntry, MapEvent, MapEventCallback, SHOW_MODE} from "../map/maptypes";
import {useDialogContext} from "./exports";
import {addonViewManager} from "./AddonView";
import {InternalWidgetDefinition} from "../util/types";
import {ChartSelectDialog} from "./ChartsSelectDialog";
import ButtonDefs from "./ButtonDefs";
import {useTimer} from "../util/UiHelper";
import {DynamicButtonProps} from "./Button.types";
import {ItemBaseInfoType} from "../util/itemFunctions";
import {IDialogContext} from "./DialogContext.types";
import {WidgetContainer} from "./WidgetContainer.tsx";

const INFO_TYPES={
    eula:STORAGE_NAMES.EULAS,
    info:STORAGE_NAMES.CHARTINFO
};

const needsToShow=(setName:string,type:string,mode:SHOW_MODE)=>{
    if (mode == SHOW_MODE.never) return false;
    const currentRaw=LocalStorage.getItem(type)||"{}";
    let current:Record<string,number>={};
    try{
        current=JSON.parse(currentRaw);
    }catch (e){
        base.log("unable to read state for "+type);
    }
    const lastShown=current[setName];
    if (lastShown === undefined) return true;
    if (mode == SHOW_MODE.once) return false;
    let lastDate=undefined;
    try{
        lastDate=new Date(lastShown);
    }catch (e){ /* empty */ }
    if (lastDate === undefined) return true;
    const now=new Date();
    return lastDate.getDay() != now.getDay();
};

const setShown=(setName:string,type:string)=>{
    const currentRaw=LocalStorage.getItem(type)||"{}";
    let current:Record<string,number>={};
    try{
        current=JSON.parse(currentRaw);
    }catch (e){
        base.log("unable to read state for "+type);
    }
    current[setName]=(new Date()).getTime();
    LocalStorage.setItem(type,undefined,JSON.stringify(current));
};




const widgetCreator= (widget: InternalWidgetDefinition)=>{
    let rt=WidgetFactory.createWidget(widget);
    if (widget.name=='CenterDisplay'){
        rt=Dynamic(Visible(rt),{
            storeKeys:{
                locked:keys.map.lockPosition,
                editing: keys.gui.global.layoutEditing
            },
            updateFunction:(state)=>{return {visible:!state.locked || state.editing}}
        })
    }
    return rt;
};


interface LayoutPage{
    location:string;
    options:Record<string, any>;
    id:PageType
}
const getLayoutPage=(props:PageProps):LayoutPage=>{
    return {
        location: props.location||props.id,
        options: props.options,
        id:props.id
    }
}
const setBottom=(val:string)=>{
    const el=document.querySelector('.ol-scale-bar')as HTMLElement;
    if (el){
        el.style.bottom=val;
    }
}
interface MapOptions{
    mapClass?: string;
    mapOpacity?:number;
    rightOffset?: number;
}
const Map=({mapClass,mapOpacity,rightOffset}:MapOptions)=>{
    useStoreState(keys.gui.global.chartEntrySequence);
    const dialogContext=useDialogContext();
    if (!mapholder.getCurrentChartEntry()){
        return <div className={"noChart map"}>
        <div className={"text"}>No Chart selected</div>
        <Button
            {...ButtonDefs.NavSelectChart}
            className={"center"}
            onClick={()=>selectChartDialog(dialogContext)}/>
        </div>;
    }
    return <div
        className={mapClass}
        ref={(el)=>{
            mapholder.renderTo(el);
        }}
        style={{opacity:mapOpacity,marginRight:rightOffset?rightOffset+"px":undefined}}>
    </div>;
}

export interface MapPageProps extends PageProps{
    buttonList:         ButtonDef[],
                                                    //and must return {name: panelName, list:widget list}
    onItemClick?:        (ev:SyntheticEvent)=>void;  //like ItemList
    mapEventCallback?:   MapEventCallback,
    id:                 PageType,
    overlayContent?:     ReactElement,               //overlay in the map container
    mapLoadCallback?:    ()=>void,
    hideCallback?:     (hidden:boolean) => void,
    handledLayoutOptions: LAYOUT_OPTIONS[]
}
interface InternalMapPageProps extends MapPageProps{
    widgetFontSize:     number,
    mapFloat?:           boolean,
    reloadSequence: number,
    sequence: number,
}
const EXPAND_CLASS='expand'
const TWOROW_CLASS="twoRows"
const WRAPPER_CLASS='widgetWrapper'
const handledLayoutOptions=[LAYOUT_OPTIONS.SMALL,LAYOUT_OPTIONS.ANCHOR]
const MapPage =(iprops:MapPageProps)=>{
    const sprops:InternalMapPageProps=useStore(iprops,{storeKeys:LayoutHandler.getStoreKeys({
            widgetFontSize:keys.properties.widgetFontSize,
            mapFloat: keys.properties.mapFloat,
            reloadSequence:keys.gui.global.reloadSequence,
            addon:keys.gui.global.addonViewChanged,
            sequence:keys.gui.global.chartEntrySequence
        })});
    //reset map float
    const hasAddon=!!addonViewManager.getPageAddon(iprops.id);
    const [loading,setLoading]=useState<string>(null);
    const [loadingError,setLoadingError]=useState<string>(null);
    const [layerTypes,setLayerTypes]=useState([]);
    const [buttonWidth,setButtonWidth]=useState(undefined);
    const buttonsHidden=useRef(false);
    const bottomRef=useRef<HTMLElement>();
    const leftRef=useRef<HTMLElement>();
    const topRef=useRef<HTMLElement>();
    const maxBottomHeightRef=useRef<number>(0);
    const dialogContext=useDialogContext();
    const layoutPage=getLayoutPage(sprops);
    const mapEventCallback=sprops.mapEventCallback
    const mapEvent=useCallback((evdata:MapEvent)=>{
        if (globalStore.getData(keys.gui.global.layoutEditing)) return;
        if (mapEventCallback) return mapEventCallback(evdata);
    },[mapEventCallback]);
    const alignWidgets=()=>{
        if (!bottomRef.current) {
            maxBottomHeightRef.current=0;
            return;
        }
        if (!bottomRef.current.classList.contains(TWOROW_CLASS)) {
            maxBottomHeightRef.current=0;
            for (const el of Array.from(bottomRef.current.querySelectorAll(`.${WRAPPER_CLASS}.${EXPAND_CLASS}`))){
                el.classList.remove(EXPAND_CLASS);
            }
            return;
        }
        let frames: { element:Element,rect: DOMRect, expand: HTMLElement[] }[] = []
        const children = Array.from(bottomRef.current.children);
        let maxHeight=0;
        let minHeight=undefined
        for (let round=0;round < 2; round++) {
            //check if both containers have the same height
            frames=[]
            for (const c of children) {
                frames.push({
                    element:c,
                    rect: c.getBoundingClientRect(),
                    expand: Array.from(c.querySelectorAll(`.${WRAPPER_CLASS}.${EXPAND_CLASS}`))
                });
            }
            const numExpand=frames.reduce((sum,cur)=>cur.expand.length?sum+1:sum,0)
            if (numExpand > 1 && round == 0){
                //more than one expand makes no sense
                //so remove them and try again
                frames.forEach(frame=>{
                    frame.expand.forEach(expand=>{
                        expand.classList.remove(EXPAND_CLASS);
                    })
                })
                continue
            }
            //check if all frames have the same height
            frames.sort((a,b)=>{
                return a.rect.height - b.rect.height
            })
            let lastHeight=undefined;
            let differ=false;
            for (const frame of frames){
                if (frame.rect.height > maxHeight){
                    maxHeight=frame.rect.height;
                }
                if (minHeight == null || frame.rect.height < minHeight){
                    minHeight=frame.rect.height;
                }
                if (frame.rect.height != lastHeight && lastHeight != null){
                    differ=true;
                }
                lastHeight=frame.rect.height;
            }
            if (! differ){
                return
            }
            //we know that the frames differ
            //now check if there are any expands on frames higher then min
            //this would make no sense - so remove them and try again
            if (round == 0){
                let tryAgain=false;
                for (const frame of frames){
                    if (frame.rect.height > minHeight && frame.expand.length > 0){
                        tryAgain=true;
                        frame.expand.forEach(expand=>{
                            expand.classList.remove(EXPAND_CLASS);
                        })
                    }
                }
                if (tryAgain){
                    continue
                }
            }
            break
        }
        //we only arrive here if the heights differ
        //now we set the expand on the frames with the lowest height
        //they are sorted this way...
        for (const frame of frames){
            if (frame.rect.height > minHeight)break;
            const widgets=Array.from(frame.element.children);
            //must enlarge widget
            widgets[widgets.length-1]?.classList.add("expand");
        }
    }
    useTimer((sequence ,handler)=>{
        alignWidgets();
        handler.startTimer(sequence);
    },1000,true,true)
    const computeMapBorders=useCallback(()=>{
        maxBottomHeightRef.current=0;
        const borders= {
            left:0,
            right:0,
            bottom:0,
            top:0,
            leftTop:0
        };
        if (bottomRef.current && sprops.mapFloat) {
            const rect = bottomRef.current.getBoundingClientRect();
            borders.bottom = rect.height;
        }
        if (leftRef.current) {
            const rect = leftRef.current.getBoundingClientRect();
            borders.left = rect.width;
            borders.leftTop = rect.top;
        }
        if (topRef.current && sprops.mapFloat) {
            const rect = topRef.current.getBoundingClientRect();
            borders.top = rect.height;
        }
        mapholder.setBorders(borders);
        setBottom(borders.bottom+"px");
    },[sprops.mapFloat]);
    const showMap=useCallback((chartEntry:ChartEntry)=>{
        setLoadingError(null);
        setLoading(`loading ${chartEntry.displayName||chartEntry.name}`);
        if (chartEntry.infoMode !== undefined ){
            if (needsToShow(chartEntry.url,INFO_TYPES.info,chartEntry.infoMode)){
                Toast("Chart "+chartEntry.info);
                setShown(chartEntry.url,INFO_TYPES.info);
            }
        }
        mapholder.loadMap().
        then(()=>{
            computeMapBorders();
            setLayerTypes(mapholder.getMapLayerNames());
            setLoading(null);
        }).
        catch((error:any)=>{
            setLoadingError(error);
            Toast(error)}
        );
    },[computeMapBorders]);
    //we rely on map events being only triggered by load map when a promise resolves (i.e. async to this code)
    //this way the order of our effects does not really matter (although the subscribe effect will run AFTER the next one that triggers loadMap) -
    //see https://www.zipy.ai/blog/useeffect-hook-guide#:~:text=React%20determines%20the%20order%20of,they%20appear%20in%20the%20code.
    useEffect(() => {
        return mapholder.subscribe(mapEvent);
    }, [mapEvent]);
    useEffect(() => {
        const chartEntry:ChartEntry=mapholder.getCurrentChartEntry();
        if (! chartEntry) return;
        if (chartEntry.eulaMode !== undefined){
            if (needsToShow(chartEntry.url,INFO_TYPES.eula,chartEntry.eulaMode)){
                showPromiseDialog(dialogContext,(dprops)=><EulaDialog {...dprops} eulaUrl={chartEntry.url+"/eula"} name={chartEntry.name}/>)
                    .then(()=>{
                        setShown(chartEntry.url,INFO_TYPES.eula);
                        showMap(chartEntry);
                    })
                    .catch(()=>{
                        Toast("EULA rejected");
                    });
                return;
            }
        }
        showMap(chartEntry);
    }, [dialogContext, showMap, sprops.sequence]);
    useEffect(() => {
        mapholder.updateSize();
    }, [sprops.mapFloat,hasAddon]);
    useEffect(()=>computeMapBorders());
        const chartEntry=mapholder.getCurrentChartEntry()||{};
        const mapClass=concatsp("map",chartEntry.name?chartEntry.name.replace(/[^a-zA-Z0-9_@]/g,"").replace('@',' '):undefined);
        let mapOpacity=globalStore.getData(keys.properties.nightMode) ?
            globalStore.getData(keys.properties.nightChartFade, 100) / 100:1;
        if (loading || loadingError) mapOpacity=0;
        const className=Helper.concatsp(
            sprops.className,
            "mapPage",
            (sprops.mapFloat&&!hasAddon)?"mapFloat":undefined,
            layerTypes.join(" "));
        const overlay=sprops.overlayContent || null;
        return (
            <PageFrame
                {...sprops}
                className={className}
                hideCallback={(hidden)=>{
                    mapholder.updateSize();
                    buttonsHidden.current=hidden;
                    if (iprops.hideCallback) iprops.hideCallback(hidden);
                }}
                editingChanged={()=>mapholder.updateSize()}
            >
                {sprops.mapFloat?<Map mapClass={mapClass} mapOpacity={mapOpacity} rightOffset={hasAddon?buttonWidth:undefined}/>:null}
                <PageLeft id={sprops.id}>
                        <div className="leftSection" ref={(el)=>{
                            if (! el) return;
                            const ff=window.getComputedStyle(el).fontFamily;
                            globalStore.storeData(keys.gui.global.fontFamily,ff);
                         }}>
                            <WidgetContainer
                                listRef={(el)=>leftRef.current=el}
                                fontSize={sprops.widgetFontSize}
                                panelName="left"
                                mode="vertical"
                                page={layoutPage}
                                itemCreator={widgetCreator}
                                onItemClick={sprops.onItemClick}
                                handledOptions={handledLayoutOptions}
                            />
                            <WidgetContainer
                                listRef={(el)=>topRef.current=el}
                                fontSize={sprops.widgetFontSize}
                                panelName="top"
                                mode="horizontal"
                                page={layoutPage}
                                itemCreator={widgetCreator}
                                onItemClick={sprops.onItemClick}
                                handledOptions={handledLayoutOptions}
                            />
                            {sprops.mapFloat && <DynamicTitleIcons/> }
                            {(!!loading || !! loadingError) && <div className="loading">
                                {!!loading && ! loadingError && <div className={"spinner"}></div>}
                                <div className={"loadingName"}>{loading}</div>
                                {!!loadingError && <div className={"error"}>{loadingError+""}</div>}
                            </div>}
                            <div className={'mapFrame'}>
                            {!sprops.mapFloat && <DynamicTitleIcons className={"absolute"}/> }
                            {!sprops.mapFloat && <Map mapClass={mapClass} mapOpacity={mapOpacity}/>}
                            {overlay}
                            </div>
                        </div>
                        <div ref={(container)=>{
                            bottomRef.current=container;
                            computeMapBorders();
                        }}
                            className={"bottomSection" + (globalStore.getData(keys.properties.allowTwoWidgetRows) ? " twoRows" : "")}>
                            <WidgetContainer
                                reverse={true}
                                fontSize={sprops.widgetFontSize}
                                panelName='bottomLeft'
                                mode="horizontal"
                                page={layoutPage}
                                itemCreator={widgetCreator}
                                onItemClick={sprops.onItemClick}
                                handledOptions={handledLayoutOptions}
                            />
                            <WidgetContainer
                                fontSize={sprops.widgetFontSize}
                                panelName="bottomRight"
                                mode="horizontal"
                                page={layoutPage}
                                itemCreator={widgetCreator}
                                onItemClick={sprops.onItemClick}
                                handledOptions={handledLayoutOptions}
                            />
                        </div>
                </PageLeft>
                <ButtonList
                    page={iprops.id}
                    itemList={iprops.buttonList}
                    widthChanged={(width)=>{
                        setButtonWidth(width);
                        mapholder.updateSize();
                    }}
                    />
            </PageFrame>

        );
}

export const selectChartDialog=(
    dialogCtx:IDialogContext,
    callback?:(chart:ItemListEntry)=>void,
    infoText?:ReactNode
    )=>{
    const current=mapholder.getCurrentChartEntry()||{};
    dialogCtx.showDialog(()=><ChartSelectDialog
        resolveFunction={(chartEntry:ItemBaseInfoType)=>{
            if (! chartEntry) {
                return;
            }
            mapholder.setChartEntry(chartEntry);
            if (callback) callback(chartEntry);
        }}
        selected={current.name}
        additionalButtons={[
            {
                ...ButtonDefs.DBShowOverlays,
                onClick:() => {
                    mapholder.showOverlays()
                },
                disabled: ()=>{
                    const [numOverlays,numDisabled]=mapholder.overlayStatus();
                    return numOverlays === 0 || numDisabled === 0
                }
            },
            {
                ...ButtonDefs.DBHideOverlays,
                onClick:() => {
                    mapholder.hideOverlays();
                },
                disabled: ()=>{
                    const [numOverlays,numDisabled]=mapholder.overlayStatus();
                    return numOverlays === 0 || numDisabled === numOverlays
                }
            }
        ]}
        text={infoText}
    />);
}


MapPage.PANELS=['left','top','bottomLeft','bottomRight'];

export default MapPage;
export interface OverlayButtonDisplayProps {
    buttons?: DynamicButtonProps[]
}
export interface ActiveOverlayButtons {
    kind?:'waypoint'|'measure',
    buttons?: DynamicButtonProps[]
}
export const OverlayButtonDisplay = (props: OverlayButtonDisplayProps) => {
    if (!props.buttons || !props.buttons.length) return null;
    return <ButtonList
        itemList={props.buttons}
        className="overlayContainer"
    />
}
