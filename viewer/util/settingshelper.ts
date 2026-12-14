/**
 * # Copyright (c) 2012-2025 Andreas Vogel andreas@wellenvogel.net
 #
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
 #  THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHERtime
 #  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 #  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 #  DEALINGS IN THE SOFTWARE.
 #
 */

import keys, { KeyHelper } from "./keys";
import propertyhandler, {SavedSettingsData, VerifySettingsResult} from "./propertyhandler";
import {PropertyType, PropertyValue} from "./keys.types";
import {fetchItem} from "./itemFunctions";
import globalStore from "./globalstore";
import Requests from "./requests";
import {numericEnumValues} from "../api/tshelper";
import LayoutHandler, {layoutLoader} from "./layouthandler";


/**
 * verify the property data we have loaded from a file
 * raise an exception if invalid
 * the input expects the following form:
 * {
 *     "settingsVersion":nnn
 *     "properties": {
 *         "layers.ais":true,
 *         ...
 *     }
 * }
 * With the keys below the properties are the flattened keys
 * without the leading "keys.properties"
 * @param dataIn
 * @param opt_checkValues if set - reject on invalid values, otherwise correct them
 * @param opt_errorNonExistent treat non existing properties as error
 * @param opt_replacements an object with key/value, keys will be used for a $key$ replacement
 * @return the checked (and potentially corrected) flattend properties
 */
export const verifySettingsData=(dataIn:SavedSettingsData|string,
    opt_checkValues?:boolean,
    opt_errorNonExistent?:boolean,
    opt_replacements?:Record<string,string>):Promise<VerifySettingsResult> =>{

    return new Promise((resolve, reject) => {
        const warnings:string[]=[];
        const eHandler=(txt:string,nonExistant?:boolean)=>{
            if ((nonExistant && opt_errorNonExistent) || (! nonExistant && opt_checkValues)){
                reject(txt);
                return true;
            }
            warnings.push(txt);
        }
        let data:SavedSettingsData;
        if (typeof (dataIn) === 'string') {
            try {
                data = JSON.parse(dataIn);
            }catch (e){
                reject("unable to parse json: "+e);
                return;
            }
        }
        else{
            data = dataIn;
        }
        const version=data.settingsVersion;
        if (version === undefined) {
            reject("no settings version found");
            return;
        }
        if (typeof (data.properties) !== 'object') {
            reject("no properties found");
            return;
        }
        const prefix = "properties.";
        const rt:Record<string,PropertyValue> = {};
        const descriptions = KeyHelper.getPropertyDescriptions();
        const promises=[];
        for (const dk in data.properties) {
            const key = prefix + dk;
            if (!(key in descriptions)) {
                if (eHandler(dk+" is no existing property",true)) return;
                continue; //silently ignore non existing
                //throw new Error("no property dk is defined")
            }
            const des = descriptions[key];
            let v = data.properties[dk];
            if (opt_replacements && typeof(v) === 'string'){
                for (const rk in opt_replacements){
                    v=v.replace('$'+rk+'$',opt_replacements[rk]);
                }
            }
            let ov=v;
            switch (des.type) {
                case PropertyType.MULTICHECKBOX:
                    if (typeof(v) !== 'object'){
                        if (eHandler("invalid type "+typeof(v)+" for "+dk)) return;
                    }
                    rt[dk]=v;
                    break;
                case PropertyType.CHECKBOX:
                    if (typeof (v) !== 'boolean') {
                        if (typeof (v) === 'string') v = v.toLowerCase() === 'true';
                        else v = !!v;
                    }
                    rt[dk] = v;
                    break;
                case PropertyType.RANGE:
                    if (typeof (v) !== 'number') {
                        v = parseFloat(v as string);
                        if (isNaN(v)) {
                            v = des.values[0] as any;
                            if (eHandler("nan " + ov + "(=>"+v+") for " + dk)) return;
                        }
                    }
                    if (v > des.values[1]) {
                        ov=v;
                        v = des.values[1] as any;
                        if (eHandler(ov + " to big (=>"+v+") for " + dk)) return;
                    }
                    if (v < des.values[0]) {
                        ov=v;
                        v = des.values[0] as any;
                        if (eHandler(ov + " to small (=>"+v+") for " + dk)) return;
                    }
                    rt[dk] = v;
                    break;
                case PropertyType.COLOR:
                    if (typeof (v) !== 'string') {
                        v = v + "";
                        if (eHandler("invalid color " + ov + "(=>"+v+") for " + dk)) return;
                    }
                    rt[dk] = v;
                    break;
                case PropertyType.LIST:
                case PropertyType.SELECT: {
                    let found = false;
                    des.values.forEach((le) => {
                        if (le instanceof Object) {
                            if (le.value === v) found = true;
                        } else {
                            if (le === v) found = true;
                        }
                    })
                    if (!found) {
                        v = des.values[0] as string;
                        if (eHandler(ov + " is not a valid value (=>" + v + ") for " + dk)) return;
                    }
                    rt[dk] = v;
                }
                    break;
                case PropertyType.LAYOUT:
                    promises.push(
                        fetchItem({name:v as string,type:'layout'})
                            .then(() => {
                                    const rt:Record<string,any> = {};
                                    rt[dk] = v;
                                    return rt;
                                },
                                (error:string) => {
                                    const e=dk + ": " + v + ": " + error;
                                    if (opt_checkValues) {
                                        return Promise.reject(e);
                                    } else {
                                        warnings.push(e);
                                        return {};
                                    }
                                })
                    );
                    break;
                case PropertyType.DELETED:
                    warnings.push(dk+" is not used any more");
                    break;
                case PropertyType.STRING:
                    rt[dk]=v;
                    break;
                default:
                    if (eHandler(dk+": cannot be set",true)) return;
                    break;
            }
        }
        Promise.all(promises)
            .then((values)=>{
                values.forEach((v:PropertyValue[])=>{
                    for (const k in v){
                        rt[k]=v[k];
                    }
                })
                resolve({warnings:warnings,data: {settingsVersion:version,properties:rt}});
            })
            .catch((error)=>reject(error));
    })

}


/**
 * upload settings to the server
 * @param data the settings data
 * @param fileName
 * @param opt_check check values before
 * @param opt_overwrite overwrite on server
 * @return {Promise<* | void>}
 */
export const uploadSettingsData=(fileName:string,
    data:SavedSettingsData|string,
    opt_check?:boolean,
    opt_overwrite?:boolean,)=>{
    if (!globalStore.getData(keys.gui.global.connectedMode,false)){
        return Promise.reject("not in connected mode, cannot upload");
    }
    const upload=(data:SavedSettingsData|string)=>{
        if (typeof(data) !== 'string'){
            data=JSON.stringify(data,undefined,2);
        }
        return Requests.postPlain({
            request:'api',
            command:'upload',
            type:'settings',
            name: fileName,
            overwrite: !!opt_overwrite
        },data);
    }
    if (opt_check) {
        return verifySettingsData(data, true, true)
            .then((result) => {
                return upload(result.data);
            })
    }
    else{
        return upload(data);
    }
}

/**
 * get the properties as they have been saved
 * and store them to the global store
 * will reset the settingsChanged flag
 * @param propertyData
 * @param resetChanged
 */
export const importSettings=async (propertyData: SavedSettingsData,resetChanged:boolean=true)=> {
    if (propertyData.settingsVersion === undefined) {
        return Promise.reject("missing settingsVersion");
    }
    if (typeof (propertyData.properties) !== 'object') {
        return Promise.reject("missing or invalid properties");
    }
    const newValues = propertyData.properties;
    const descriptions = KeyHelper.getPropertyDescriptions();
    const values = globalStore.getMultiple(Object.keys(descriptions));
    let newLayout: string;
    for (const dk in descriptions) {
        const des = descriptions[dk];
        let found = false;
        for (const pk of numericEnumValues(PropertyType)) {
            if (pk === des.type && des.type !== PropertyType.INTERNAL) {
                found = true;
                break;
            }
        }
        if (!found) {
            continue;
        }
        const okey = dk.replace(/^properties\./, '');
        if (okey in newValues) {
            values[dk] = newValues[okey];
            if (des.type === PropertyType.LAYOUT) newLayout = values[dk] as string;
        } else {
            values[dk] = des.defaultv;
            if (des.type === PropertyType.LAYOUT) newLayout = values[dk] as string;
        }

    }
    if (newLayout) {
        const layout = await layoutLoader.loadLayout(newLayout)
        LayoutHandler.setLayoutAndName(layout, newLayout,true);
    }
    globalStore.storeMultiple(values);
    if (resetChanged) {
        propertyhandler.setChangedFlag(false);
    }
}
