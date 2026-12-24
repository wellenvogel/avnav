import {KeyHelper} from './keys';
import shallowCompare from './compare';
import {NestedStringObject} from "../api/api.interface";
import {CallbackHandler, CbCleanup} from "./callbackhandler.ts";

export type StoreDataType=any;
export type StoreKeyType=NestedStringObject|string|string[];
export type DataChangedFunction=(keys:string[])=>void;
export type StoreCallback=DataChangedFunction


export type HasCallback=(key:string)=>boolean;
export type ValueCallback=(key:string)=>StoreDataType;
export interface Provider{
    has:HasCallback;
    getValue:ValueCallback;
}

const NOOP:CbCleanup=()=>{
}
const normalCompare=(keys:string[])=>{
    const keySet=new Set(keys)
    return (cmp:string[])=>{
        for (let i=0;i<cmp.length;i++){
            if (keySet.has(cmp[i])) return true;
        }
        return false;
    }
}
const prefixCompare=(prefix:string)=>{
    return (cmp:string[])=>{
        for (let i=0;i<cmp.length;i++){
            if (cmp[i]?.startsWith(prefix)) return true
        }
        return false;
    }
}

type CallbackOption=(key:string[])=>boolean;
/**
 * @class
 * @constructor
 */
class Store {
    private callbacks=new CallbackHandler<string[],CallbackOption>();
    private data: Record<string, StoreDataType>;
    private provider: Record<number, Provider>;
    private providerId: number;
    // @ts-ignore
    private name: string;
    constructor(name:string) {
        this.data = {};
        this.provider = {}; //data provider for keys (prefixes)
        this.providerId=0;
        this.name=name;
    }

    /**
     *
     * @returns the id to be used for deregister
     * @param hasCallback
     * @param getValueCallback
     */
    registerProvider(hasCallback:HasCallback,getValueCallback:ValueCallback){
        this.providerId++;
        this.provider[this.providerId]={has:hasCallback,getValue:getValueCallback};
        return this.providerId;
    }

    deregisterProvider(providerId:number){
        delete this.provider[providerId];
    }



    /**
     * register a callback handler
     * @param {function} callback
     *        the callback will be called with all keys that have been updated
     *        in the store action. This could be more than the keys the callback was registered for.
     * @param ikeys one key, list of keys, an object with the values being the keys - registering a prefix
     *        Hint: keyNodes are not handled special - they simply register all their children
     */
    register(callback:StoreCallback,...ikeys:StoreKeyType[]):CbCleanup {
        if (!callback) return NOOP;
        const keys=KeyHelper.flattenedKeys(ikeys,false)
        if (keys.length < 1) return NOOP;
        return this.callbacks.register(callback,normalCompare(keys));
    }

    /**
     * register with a keyNode to handle a complete prefix
     * @param callback
     *        the callback will be called with all keys that have been updated
     *        in the store action. This could be more than the keys the callback was registered for.
     * @param prefix a keynode - will throw an error if the provided objec is no keyNode
     */
    registerPrefix(callback:StoreCallback,prefix:NestedStringObject) {
        const prefixPath=KeyHelper.keyNodeToString(prefix)
        if (! prefixPath) throw new Error("invalid prefix, only keynodes")
        return this.callbacks.register(callback,prefixCompare(prefixPath+"."))
    }


    /**
     * fire the callbacks
     * @param keys - an array of keys
     */
    callCallbacks(keys:string[]) {
        this.callbacks.call(keys,(cmpFn)=>cmpFn(keys))
    }

    equalsData(d:any, c:any) {
        return shallowCompare(d, c);
    }

    /**
     * retrieve the data for a certain key
     * if no data is there undefined is returned
     * @param key
     * @param opt_default an optional default value
     * @param opt_ignoreProvider ignore any installed providers
     * @returns {*}
     */
    getData(key:string, opt_default?:StoreDataType,opt_ignoreProvider?:boolean) {
        let rt;
        let ext=false;
        if (! opt_ignoreProvider) {
            for (const k in this.provider) {
                if (this.provider[k].has(key)) {
                    rt = this.provider[k].getValue(key);
                    ext = true;
                    break;
                }
            }
        }
        if (! ext) {
            rt = this.data[key];
        }
        if (rt !== undefined) return rt;
        if (typeof opt_default === 'function') return opt_default();
        return opt_default;
    }

    /**
     * fetch an object containing the keys provided as parameter
     * @param keys single key or array or object (keys used and being translated)
     * @param opt_ignoreProvider
     */
    getMultiple(keys:StoreKeyType,opt_ignoreProvider?:boolean) {
        let storeKeys = keys;
        const rt:Record<string, StoreDataType> = {};
        if (!(storeKeys instanceof Array)) {
            if (storeKeys instanceof Object) {
                for (const k in storeKeys) {
                    let v = undefined;
                    if (typeof (storeKeys[k]) === 'object') {
                        v = this.getMultiple(storeKeys[k],opt_ignoreProvider);
                    } else {
                        v = this.getData(storeKeys[k],undefined,opt_ignoreProvider);
                    }
                    rt[k] = v;
                }
                return rt;
            } else {
                storeKeys = [storeKeys];
            }
        }
        storeKeys.forEach((key:string) => {
            const v = this.getData(key,undefined,opt_ignoreProvider);
            rt[key] = v;
        });
        return rt;
    }


    /**
     * store a data item for a key and trigger the registered callbacks
     * @param key
     * @param data
     * @param opt_noCallbacks
     */
    storeData(key:string, data:StoreDataType, opt_noCallbacks?:boolean) {
        const hasChanged = !this.equalsData(this.data[key], data);
        this.data[key] = data;
        if (hasChanged && !(opt_noCallbacks === true)) this.callCallbacks([key]);
        return hasChanged;
    }


    /**
     * update several values from an object with given translations
     * for the keys
     * @param data
     * @param keyTranslations objectKey:storeKey - can be undefined - no translations
     * @param opt_noCallbacks
     * @param opt_omitUndefined
     */
    storeMultiple(data: Record<string, StoreDataType>,
                  keyTranslations?: Record<string, string>,
                  opt_noCallbacks?:boolean,
                  opt_omitUndefined?:boolean) {
        let changeKeys: string[] = [];
        if (data === undefined && keyTranslations === undefined) return;
        for (const k in (keyTranslations !== undefined) ? keyTranslations : data) {
            const storeKey = (keyTranslations !== undefined) ? keyTranslations[k] : k;
            if (storeKey === undefined) continue;
            const v = (data !== undefined) ? data[k] : undefined;
            if (typeof (storeKey) === 'object') {
                const subChanged = this.storeMultiple(v, storeKey, true, opt_omitUndefined);
                changeKeys = changeKeys.concat(subChanged);
                continue;
            }
            let hasChanged = false;
            if (v !== undefined || opt_omitUndefined !== true)
                hasChanged = this.storeData(storeKey, v, true);
            if (hasChanged) {
                changeKeys.push(storeKey);
            }
        }
        if (changeKeys.length > 0 && (opt_noCallbacks !== true)) {
            this.callCallbacks(changeKeys);
        }
        return changeKeys;
    }


    getKeysByPrefix(prefix:string, opt_simpleValuesOnly?:boolean) {
        const rt:string[]= [];
        if (!prefix) return rt;
        for (const k in this.data) {
            if (k.startsWith(prefix)) {
                if (opt_simpleValuesOnly) {
                    if (typeof (this.data[k]) === 'object') continue;
                }
                rt.push(k);
            }
        }
        return rt;
    }
    deleteByPrefix(prefix:string) {
        for (const k of this.getKeysByPrefix(prefix)) {
            delete this.data[k];
        }
    }
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- used only by tests
    // @ts-ignore
    private clear(includeCallbacks?:boolean) {
        this.data = {};
        this.provider={}
        if (includeCallbacks) {
            this.callbacks.clear()
        }
    }


}

export default Store;
