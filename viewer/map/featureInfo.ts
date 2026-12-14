/*
# Copyright (c) 2022,2025 Andreas Vogel andreas@wellenvogel.net

#  Permission is hereby granted, free of charge, to any person obtaining a
#  copy of this software and associated documentation files (the "Software"),
#  to deal in the Software without restriction, including without limitation
#  the rights to use, copy, modify, merge, publish, distribute, sublicense,
#  and/or sell copies of the Software, and to permit persons to whom the
#  Software is furnished to do so, subject to the following conditions:
#
#  The above copyright notice and this permission notice shall be included
#  in all copies or substantial portions of the Software.
#
#  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
#  OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
#  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
#  THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
#  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
#  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
#  DEALINGS IN THE SOFTWARE.
*/

import {Point, WayPoint} from "../nav/navobjects";

import {valueof} from "../api/tshelper";
import {IDialogContext} from "../components/DialogContext.types";
import {FeatureInfoKeys, FeatureInfoType} from "../api/api.interface";

export type FiConditionFunction=(fi:FeatureInfo)=>boolean;
export interface IFeatureAction{
    name?:string;
    iconClass?:string;
    onClick?:(fi:FeatureInfo,ctx:IDialogContext) => void;
    condition?:FiConditionFunction;
    close?:boolean;
    toggle?:boolean|FiConditionFunction
    onPreClose?:boolean|FiConditionFunction;
}

export class FeatureAction {
    name?:string;
    iconClass?:string;
    onClickHandler?:(fi:FeatureInfo,ctx:IDialogContext) => void;
    condition?:FiConditionFunction;
    close?:boolean;
    toggleValue?:boolean|FiConditionFunction
    onPreCloseValue:boolean|FiConditionFunction;
    constructor({name,iconClass,onClick,condition,close,toggle,onPreClose}:IFeatureAction) {
        this.name=name;
        this.iconClass=iconClass;
        this.onClickHandler=onClick;
        this.condition=condition;
        this.close=close;
        this.toggleValue=toggle;
        this.onPreCloseValue=onPreClose
    }
    shouldShow(featureInfo:FeatureInfo){
        if (! this.condition) return true;
        return this.condition(featureInfo);
    }
    onClick(featureInfo:FeatureInfo,dialogCtx:IDialogContext){
        if (this.shouldShow(featureInfo) && this.onClickHandler){
            this.onClickHandler(featureInfo,dialogCtx);
        }
    }
    toggle(featureInfo:FeatureInfo){
        if (this.toggleValue === undefined) return false;
        if (typeof this.toggleValue === 'function') return this.toggleValue(featureInfo);
        return this.toggleValue;
    }

    /**
     * called before the feature dialog will close
     * @param featureInfo
     * @returns {*|boolean} return false to threat this as a "cancel" action - i.e. keep the feature list open
     *                      the default is true - i.e. close the feature list when closing the featureinfo
     */
    onPreClose(featureInfo:FeatureInfo){
        if (this.onPreCloseValue !== undefined) {
            if (typeof this.onPreCloseValue === 'function') return this.onPreCloseValue(featureInfo);
            return this.onPreCloseValue;
        }
        return true;
    }
}
export interface FeatureInfoParameters{
    point?:Point,
    isOverlay?:boolean,
    title?:string,
    name?:string
}
export class FeatureInfo{
    static TYPE={
        route:1,
        ais:2,
        boat: 3,
        track: 4,
        overlay: 5,
        chart: 6,
        waypoint: 7,
        base:8,
        measure:9,
        anchor: 10,
        unknown: 0,
        any: 99 //for additional actions
    }
    point: Point;
    title: string;
    isOverlay:boolean=false;
    urlOrKey:string;
    userInfo:Record<string, string>;
    overlaySource:any;
    userIndex?:any; //can be set for distinguishing same keys in multiple sources
    icon?:HTMLImageElement;

    /**
     * get the itemType from the FeatureInfo type
     * @param featureType
     * @returns {string} - undefined for other feature infos
     */
    static featureTypeToItemType(featureType:valueof<typeof FeatureInfo.TYPE>){
        switch(featureType){
            case FeatureInfo.TYPE.route:
                return 'route';
            case FeatureInfo.TYPE.track:
                return 'track';
            case FeatureInfo.TYPE.overlay:
                return 'overlay';
            case FeatureInfo.TYPE.chart:
                return 'chart';
            //TODOD: base??
        }
    }
    constructor(
        {point,isOverlay,title,name}:FeatureInfoParameters) {
        /**
         * goto target
         * @type {Point}
         */
        this.point=point||new Point();
        this.title=title;
        this.isOverlay=isOverlay||false;
        this.urlOrKey=name;
        this.userInfo= {};
        this.overlaySource=undefined;
    }
    getType(){
        return FeatureInfo.TYPE.unknown;
    }
    typeString(){
        let k: keyof typeof FeatureInfo.TYPE;
        for (k in FeatureInfo.TYPE){
            if (this.getType() === FeatureInfo.TYPE[k]) return k;
        }
        return 'unknown';
    }
    getItemType(){
        return FeatureInfo.featureTypeToItemType(this.getType());
    }
    validPoint(){
        return this.point && (this.point instanceof Point) && this.point.valid();
    }

    /**
     * key for lists
     */
    getKey(){
        const rt=this.typeString()+this.urlOrKey;
        if (this.userIndex !== undefined){
            return rt+this.userIndex;
        }
        return rt;
    }

    /**
     * get an item info for download items
     * @return undefined if no download item
     */
    getItemInfo(){
        const type=this.getItemType();
        if (type){
            return {
                type:type,
                name: this.urlOrKey,
            }
        }
    }
}

export class BaseFeatureInfo extends FeatureInfo{
    constructor({point,title}:{point:Point,title:string}) {
        super({point,title});
    }
    getType(){
        return FeatureInfo.TYPE.base;
    }
}

export class OverlayFeatureInfo extends FeatureInfo{
    constructor(
        {title,point,name,userInfo,overlaySource}:
        FeatureInfoParameters &{overlaySource?:any,userInfo?:Record<string, string>}
    ) {
        super({title,point,isOverlay:true,name});
        this.userInfo=userInfo;
        this.overlaySource=overlaySource;
    }
    getType(){
        return FeatureInfo.TYPE.overlay;
    }
}

export class RouteFeatureInfo extends FeatureInfo{
    constructor({point,isOverlay,routeName,title}:
                FeatureInfoParameters & {routeName?:string}) {
        super({point,isOverlay,name:routeName});
        if (! this.urlOrKey){
            if (point instanceof WayPoint){
                this.urlOrKey=point.routeName;
            }
        }
        this.title=title||`Route: ${this.urlOrKey}`
    }
    getType(){
        return FeatureInfo.TYPE.route;
    }

    getItemInfo() {
        const rt=super.getItemInfo();
        if (! rt) return;
        return rt;
    }
}
export class AisFeatureInfo extends FeatureInfo{
    constructor({point,mmsi,title,icon}:
        Pick<FeatureInfoParameters,'point'|'title'> & {mmsi:string,icon?:HTMLImageElement}) {
        super({point});
        this.urlOrKey=mmsi;
        this.title=title||`MMSI: ${mmsi}`
        this.icon=icon;
    }
    getType(){
        return FeatureInfo.TYPE.ais;
    }
}
export class TrackFeatureInfo extends FeatureInfo{
    constructor({point,name,title,isOverlay}:
        Omit<FeatureInfoParameters,'icon'>) {
        super({point,isOverlay,title,name});
    }
    getType(){
        return FeatureInfo.TYPE.track;
    }
}
export class ChartFeatureInfo extends FeatureInfo{
    constructor({point,name,title,isOverlay,overlaySource}:
        FeatureInfoParameters & {overlaySource?:any}) {
        super({point,isOverlay,title,name});
        this.overlaySource=overlaySource
    }
    getType(){
        return FeatureInfo.TYPE.chart;
    }
}

/**
 * active waypoint
 */
export class WpFeatureInfo extends FeatureInfo{
    constructor({point,title}:
                Pick<FeatureInfoParameters,'point'|'title'>) {
        super({point});
        this.title=title;
        if (! this.title && (point instanceof WayPoint)) this.title=`WP ${point.name}`;
    }
    getType(){
        return FeatureInfo.TYPE.waypoint;
    }
}

export class BoatFeatureInfo extends FeatureInfo{
    constructor({point,icon}:
                Pick<FeatureInfoParameters,'point'> & {icon:HTMLImageElement}) {
        super({point,title:'current position'});
        this.icon=icon;
    }
    getType(){
        return FeatureInfo.TYPE.boat;
    }
}
export class AnchorFeatureInfo extends FeatureInfo{
    constructor({point}:
        Pick<FeatureInfoParameters,'point'>) {
        super({point,title:'anchor'});
    }
    getType(){
        return FeatureInfo.TYPE.anchor;
    }
}
export class MeasureFeatureInfo extends FeatureInfo{
    constructor({point}:
        Pick<FeatureInfoParameters,'point'>) {
        super({point,title:'measure'});
    }
    getType(){
        return FeatureInfo.TYPE.measure;
    }
} //update this whenever the FeatureInfoType changes
//otherwise compilation will fail - so it should be easy
const KeyHelper: Required<FeatureInfoType> = {
    buoy: "",
    description: "",
    htmlInfo: "",
    icon: "",
    light: "",
    link: "",
    name: "",
    position: undefined,
    symbol: "",
    time: 0,
    top: ""
}
export const getFeatureInfoKeys = (): FeatureInfoKeys => Object.keys(KeyHelper) as FeatureInfoKeys;