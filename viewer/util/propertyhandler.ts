/**
 * Created by andreas on 03.05.14.
 */

import Toast from '../components/Toast';
import globalStore from './globalstore';
import keys, {KeyHelper, Property} from './keys';
import base from '../base';
import Requests from "./requests";
import LocalStorage, {PREFIX_NAMES, STORAGE_NAMES} from './localStorageManager';
import splitsupport from "./splitsupport";
import {StoreDataType} from "./store";
import Helper from "./helper";
import localStorageManager from "./localStorageManager";
import tinycolor from 'tinycolor2';
import {numericEnumValues} from "../api/tshelper";
import {PropertyType, PropertyValue} from "./keys.types";
import {createOrUpdateStyleSheet, CSSPRIORITIES} from "./windowHelper";
import {ItemType, registerItemHandler} from "./itemFunctions";

export interface SavedSettingsData{
    settingsVersion:number|string;
    properties?: Record<string, PropertyValue>;
}
export interface VerifySettingsResult{
    warnings?:string[]
    data?:SavedSettingsData
}

type UserData=Record<string,any>;

/**
 * a storage handler for properties and userData
 * user Data contain a subset of the properties - the changable ones
 * @param propertyDescriptions - a hierarchy of Property
 * @param properties - a hierarchy of Property (2 level..)
 *                     only for compatibility, if a description is set, this one wins...
 * @constructor
 */
export const SETTINGS_TYPE:ItemType='settings';
class PropertyHandler {
    private propertyDescriptions: Record<string, Property>;
    private propertyPrefix: string;
    private vprefixKeys: string[];
    constructor() {
        this.propertyPrefix=KeyHelper.keyNodeToString(keys.properties)+".";
        this.propertyDescriptions = KeyHelper.getPropertyDescriptions();
        this.getProperties=this.getProperties.bind(this);
        this.saveUserData=this.saveUserData.bind(this);
        this.getColor=this.getColor.bind(this);
        this.getAisColor=this.getAisColor.bind(this);
        this.incrementSequence=this.incrementSequence.bind(this);
        this.dataChanged=this.dataChanged.bind(this);
        this.resetToSaved=this.resetToSaved.bind(this);
        this.vprefixKeys=[];
        for (const k in this.propertyDescriptions){
            const description=this.propertyDescriptions[k];
            if (description.isSplit()){
                this.vprefixKeys.push(k);
            }
        }
        //register at the store for updates of our synced data
        globalStore.registerPrefix(()=>this.dataChanged(),keys.properties);
        if (!LocalStorage.hasStorage()) {
            Toast("local storage is not available, seems that your browser is not HTML5... - application will not work");
            return;
        }
        globalStore.register(()=>{
            this.writeStyles()
        },[keys.gui.global.propertiesLoaded,keys.gui.global.propertySequence]);
        this.incrementSequence();
        splitsupport.subscribe('reloadSettings',()=>{
            this.resetToSaved();
            this.incrementSequence();
        });
        registerItemHandler({
            fetchItem: async (name: string)=> {
                return Requests.getHtmlOrText({
                    type:SETTINGS_TYPE,
                    command:'download',
                    name:name
                })
            },
            getType(): ItemType {
                return SETTINGS_TYPE;
            },
            info: async (name: string)=> {
                const res= await Requests.getJson({
                    type:SETTINGS_TYPE,
                    command:'info',
                    name:name
                })
                if (res?.item){
                    res.item.type=SETTINGS_TYPE;
                    return res.item;
                }
            },
            listItems: async ()=> {
                if ( !globalStore.getData(keys.gui.capabilities.uploadSettings,false)){
                    return Promise.resolve([]);
                }
                const json=await Requests.getJson({
                    command: 'list',
                    type: SETTINGS_TYPE
                });
                return json.items;
            }

        })
    }
    writeStyles(){
        let styles=":root{\n";
        //add any styles computed from properties here
        styles+="}\n"
        createOrUpdateStyleSheet(styles,'avnvaPropertyStyles',CSSPRIORITIES.SYSTEM);
    }
    setPrefixKeys(prefixKeys:string|string[]){
        if (! (prefixKeys instanceof Array)){
            throw new Error("prefix keys must be an array");
        }
        const newPrefixKeys:string[]=[];
        prefixKeys.forEach((key)=>{
            if (key.indexOf(this.propertyPrefix) !== 0) key=this.propertyPrefix+key;
            newPrefixKeys.push(key);
        })
        this.vprefixKeys=newPrefixKeys;
    }

    loadUserData(use_prefix?:boolean):UserData {
        const rt = {};
        if (use_prefix && !LocalStorage.hasPrefix()) return rt;
        const storageName = use_prefix ?
            STORAGE_NAMES.SPLITSETTINGS :
            STORAGE_NAMES.SETTINGS;
        try {
            const rawdata = LocalStorage.getItem(storageName);
            if (rawdata) {
                return JSON.parse(rawdata);
            }
        } catch (e) {
            base.log("unable to load user data from " + storageName)
        }
        return rt;
    }

    incrementSequence(){
        globalStore.storeData(keys.gui.global.propertySequence,
            globalStore.getData(keys.gui.global.propertySequence,0)+1);
    }

    /**
     * get the current active properties
     * @deprecated - expensive!
     * @returns {*}
     */
    getProperties(): Record<string,PropertyValue > {
        return globalStore.getMultiple(keys.properties);
    }

    /**
     * save the current settings
     */
    saveUserData(data:UserData,opt_forPrefix?:boolean) {
        const raw = JSON.stringify(data);
        const name=opt_forPrefix?STORAGE_NAMES.SPLITSETTINGS:STORAGE_NAMES.SETTINGS;
        const old=LocalStorage.getItem(name);
        const changed=old !== raw;
        LocalStorage.setItem(name,undefined, raw);
        this.setChangedFlag(globalStore.getData(keys.gui.global.settingsChanged)||changed);
        splitsupport.sendToFrame('settingsChanged');
    }

    setItem(obj:UserData,path:string,value:PropertyValue,opt_skip?:number) {
        if (! obj) obj={};
        let current=obj;
        const parts=path.split('.');
        for (let i=opt_skip||0; i < parts.length ;i++){
            const pk=parts[i];
            if (i < (parts.length-1)){
                if (typeof(current[pk]) !== 'object') current[pk]={};
                current=current[pk];
                continue;
            }
            current[pk]=value;
        }
        return obj;
    }
    deleteItem(obj:UserData,path:string,opt_skip?:number) {
        if (! obj) return;
        let current=obj;
        const parts=path.split('.');
        for (let i=opt_skip||0; i < parts.length ;i++){
            const pk=parts[i];
            if (i < (parts.length-1)){
                if (typeof(current[pk]) !== 'object') return;
                current=current[pk];
                continue;
            }
            delete current[pk];
        }
        return obj;
    }
    savePrefixedValues(){
        const saveDataSplit:UserData={}
        const hasPrefix=LocalStorage.hasPrefix();
        if (! hasPrefix) return;
        for (const dk in this.propertyDescriptions){
            const v=globalStore.getData(dk);
            if (this.vprefixKeys.indexOf(dk) >= 0){
                //in any case also write default values to prefixed settings
                this.setItem(saveDataSplit,dk,v,1);
            }
        }
        this.saveUserData(saveDataSplit, true);
    }
    dataChanged(){
        const saveDataSplit:UserData={}
        const hasPrefix=LocalStorage.hasPrefix();
        //if we are in split mode we must keep the prefix keys from the current values
        const saveData:UserData=hasPrefix?this.loadUserData():{};
        for (const dk in this.propertyDescriptions){
            const v=globalStore.getData(dk);
            if (this.vprefixKeys.indexOf(dk) >= 0 && hasPrefix){
                //in any case also write default values to prefixed settings
                this.setItem(saveDataSplit,dk,v,1);
            }
            else{
                if (v !== this.propertyDescriptions[dk].defaultv){
                    this.setItem(saveData,dk,v,1);
                }
                else{
                    this.deleteItem(saveData,dk,1);
                }
            }
        }
        this.saveUserData(saveData);
        if (hasPrefix) {
            this.saveUserData(saveDataSplit, true);
        }
        this.incrementSequence();
    }



    getColor(colorName:string, addNightFade?:boolean) {
        const rt = globalStore.getData(KeyHelper.keyNodeToString(keys.properties.style)+"." + colorName);
        if (rt === undefined) return rt;
        if (Helper.unsetorTrue(addNightFade) && globalStore.getData(keys.properties.nightMode)) {
            const nf = globalStore.getData(keys.properties.nightColorDim);
            try {
                const tc=tinycolor(rt);
                let alpha=tc.getAlpha();
                if (isNaN(alpha)) alpha=1;
                tc.setAlpha(alpha*nf/100);
                return tc.toRgbString()
            }catch (e){
                base.error("unable to handle color",rt,e);
            }
        }
        return rt;
    }
    //TODO: use AisItemProps here - but needs to go to a lower place
    getAisColor(currentObject:any) {
        let color = "";
        if ((currentObject.warning && globalStore.getData(keys.properties.aisMarkAllWarning))||
            currentObject.nextWarning) {
            color = this.getColor('aisWarningColor');
        } else {
            if (currentObject.nearest) {
                color = this.getColor('aisNearestColor');
            } else if (currentObject.mmsi === globalStore.getData(keys.nav.ais.trackedMmsi)) {
                color = this.getColor('aisTrackingColor');
            } else {
                color = this.getColor('aisNormalColor');
            }
        }
    return color;
    }


    _getSavedValues(){
        const values=KeyHelper.getDefaultKeyValues();
        try {
            const ndata = this.loadUserData();
            const prefixData = this.loadUserData(true);
            if (ndata) {
                for (const k in this.propertyDescriptions){
                    let v=KeyHelper.getValue(ndata,k,1);
                    if (this.vprefixKeys.indexOf(k) >= 0){
                        const pv=KeyHelper.getValue(prefixData,k,1);
                        if (pv !== undefined) v=pv;
                    }
                    if ( v === undefined) continue;
                    values[k]=v;
                }
            }
        }catch (e){
            base.log("Exception reading user data "+e);
        }
        return values;
    }

    setChangedFlag(v:boolean) {
        globalStore.storeData(keys.gui.global.settingsChanged,v);
        LocalStorage.setItem(PREFIX_NAMES.SETTINGS_CHANGED,undefined,v?"true":"false");
    }
    resetToSaved(){
        const saved=this._getSavedValues()
        globalStore.storeMultiple(saved,undefined,true);
        globalStore.storeData(keys.gui.global.propertiesLoaded,true);
        globalStore.storeData(keys.gui.global.settingsChanged,LocalStorage.getItem(PREFIX_NAMES.SETTINGS_CHANGED)==='true');
    }
    resetToDefaults(){
        this.saveUserData({});
        if (localStorageManager.hasPrefix()) this.saveUserData({},true);
        this.resetToSaved();
        this.setChangedFlag(false);
    }

    firstStart(){
        const changes:Record<string,StoreDataType> = {};
        for (const path in this.propertyDescriptions){
            const pd=this.propertyDescriptions[path];
            if (pd.initialValue !== undefined){
                changes[path]=pd.initialValue;
            }
        }
        globalStore.storeMultiple(changes);
        //set some initial properties
    }


    exportSettings(current?:Record<string,PropertyValue>):SavedSettingsData{
        const descriptions = KeyHelper.getPropertyDescriptions();
        const values:Record<string, PropertyValue> = {};
        if (! current) {
            const keys = Object.keys(descriptions);
            current = globalStore.getMultiple(keys);
        }
        for (const dk in descriptions){
            const des=descriptions[dk];
            let found=false;
            for (const k of numericEnumValues(PropertyType)){
                if (k === des.type && k !== PropertyType.INTERNAL){
                    found=true;
                    break;
                }
            }
            if (! found){
                continue;
            }
            if (current[dk] === des.defaultv) continue;
            const okey=dk.replace(/^properties\./,'');
            values[okey]=current[dk];
        }
        return {settingsVersion:1,properties:values}
    }

    isPrefixProperty(name:string){
        if (! name || ! LocalStorage.hasPrefix()) return false;
        if (name.indexOf(this.propertyPrefix) !== 0){
            return false;
        }
        return this.vprefixKeys.indexOf(name) >= 0;
    }

    /**
     * get a list of property values for splitkeys
     * from the master
     * return them in the flattend structure with the keys being the store keys
     */
    getMasterValues(){
        const masterData=this.loadUserData();
        const rt:Record<string,PropertyValue> = {};
        this.vprefixKeys.forEach((key)=>{
            const v=KeyHelper.getValue(masterData,key,1);
            if ( v!== undefined) rt[key]=v;
            else{
                const description=this.propertyDescriptions[key];
                if (description){
                    rt[key]=description.defaultv;
                }
                else{
                    rt[key]=undefined;
                }
            }
        })
        return rt;
    }


}

export default new PropertyHandler();

