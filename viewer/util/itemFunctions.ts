/**
 *###############################################################################
 # Copyright (c) 2012-2025 Andreas Vogel andreas@wellenvogel.net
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
 ###############################################################################
 */

import Requests from "./requests";
import {SelectListEntry} from "./EditableParameter.types";
import Helper from "./helper";
import base from "../base";
import iconClasses from '../style/icons.module.less';
import {injectBaseUrl} from "./windowHelper";
import globalStore from "./globalstore.ts";
import keys from "./keys.ts";

export type ItemType='chart'|'track'|'route'|'layout'|'settings'|'overlay'|'images'|'user'|'plugins';
export interface ItemBaseInfoType extends Record<string, any> {
    type:ItemType;
    name:string;
    server?:boolean;
}
export type ItemInfoType = ItemBaseInfoType
export type Item=string
export interface ItemHandler{
    getType:()=>ItemType;
    listItems:()=>Promise<ItemBaseInfoType[]>;
    fetchItem:(name:string)=>Promise<Item>;
    info:(name:string)=>Promise<ItemInfoType>;
}
const itemHandler:Partial<Record<ItemType,ItemHandler>> = {
}
export const KNOWN_OVERLAY_EXTENSIONS = ['gpx', 'kml', 'kmz', 'geojson'];
export const IMAGES = ['png', 'jpg', 'jpeg', 'svg', 'bmp', 'tiff', 'gif'];

const fixedExtensionMap:Partial<Record<ItemType,string>> = {
    route:'gpx',
    layout:'json',
    settings:'json',
}
const allowedExtensionMap:Partial<Record<ItemType, string[]>> = {
    chart: ['gemf','mbtiles','xml','pmtiles'],
    track: ['gpx'],
    images: IMAGES,
    plugins: ['zip']
}

export const getFixedExtension=(type:ItemType)=>{
    return fixedExtensionMap[type];
}
export const getAllowedExtensions=(type:ItemType):string[]=>{
    const rt=allowedExtensionMap[type];
    return rt;
}
export interface ImportExtension{
    ext:string,
    sub?:boolean
}
export const readImportExtensions=async ():Promise<ImportExtension[]|undefined>=>{
        if (!globalStore.getData(keys.gui.capabilities.uploadImport)) return;
        return Requests.getJson({
            request:'api',
            type:'import',
            command:'extensions'
        })
            .then((data)=>{
                return data.items as ImportExtension[];
            })
            .catch(():undefined=>{
                return undefined;
            });
}
export const getExtensionsForUpload=async (type:ItemType)=>{
    const fixed=getFixedExtension(type);
    if (fixed) return [fixed]
    const allowed=getAllowedExtensions(type);
    if (type !== 'chart'){
        return allowed
    }
    const importExt:string[]=(await readImportExtensions()).map(
        (ie)=>ie.ext?.replace(/^\./,'')
    )
    if (! allowed) return importExt
    return allowed.concat(importExt)
}
const getDefaultHandler=(type:ItemType):ItemHandler=>{
    return  {
        getType: () => undefined,
        listItems: async ()=> {
            const items = (await Requests.getJson({
                type: type,
                command: 'list'
            })).items || [];
            items.forEach((item:ItemBaseInfoType) => {
                if (!item) return;
                item.type=type;
                item.server = true;
            })
            return items;
        },
        fetchItem: async (name: string): Promise<Item> =>{
            const data = (await Requests.getHtmlOrText({
                type: type,
                command: 'download',
                name:name
            }));
            return data ;
        },
        info: async (name: string): Promise<ItemInfoType> =>{
            const res = await Requests.getJson({
                type: type,
                command: 'info',
                name: name
            })
            const rt=res.item;
            if (rt) rt.type=type;
            return rt;
        }
    }
}

export const registerItemHandler=(handler:ItemHandler)=>{
    itemHandler[handler.getType()]=handler;
}

const findItemHandler=(type:ItemType)=>{
    const handler=itemHandler[type];
    if (handler) return handler;
    return getDefaultHandler(type);
}
export const listItems = async (type:ItemType) => {
    const items=await findItemHandler(type).listItems();
    if (! items) return [];
    const rt:ItemBaseInfoType[]=[];
    if (items){
        for (const i in items){
            if (!items[i]) continue;
            items[i].type=type;
            rt.push(items[i]);
        }
    }
    return rt;
}
export const fetchItem = async (item:ItemBaseInfoType) => {
    if (!item?.type) throw new Error("no item def in fetch");
    if (item.type === 'chart') throw new Error("fetch not supported for charts")
    const data= await findItemHandler(item.type).fetchItem(item.name);
    return data;
}
export const fetchItemInfo = async (item:ItemBaseInfoType) => {
    if (!item?.type || ! item?.name) return;
    try {
        const rt = await findItemHandler(item.type).info(item.name);
        if (rt) rt.type=item.type;
        return rt;
    }catch (e){
        base.log("unable to fetch item info",item,e);
    }

}
export const itemListToSelectList = (itemList:ItemBaseInfoType[], opt_selected?:string,opt_filter?:(item:ItemBaseInfoType)=>boolean) => {
    const rt:SelectListEntry[] = [];
    if (!itemList) return rt;
    itemList.forEach(item => {
        if (opt_filter) {
            if (!opt_filter(item)) return;
        }
        const sitem:SelectListEntry = {...item,
            value: item.name,
            key: item.name,
            label: item.displayName || item.name,
        };
        if (opt_selected && item.name === opt_selected) {
            sitem.selected = true;
        }
        rt.push(sitem);
    });
    return rt;
}
export const getUrlWithBase=(item:Record<string, any>,element='url')=>{
    if (!item) return;
    const url=item[element];
    return injectBaseUrl(url,item.baseUrl);
}


const ICONCLASS_TYPES:Record<string,string>= {
    chart: iconClasses.Charts,
    route: iconClasses.Route,
    track: iconClasses.Track,
    layout: iconClasses.Layout,
    settings: iconClasses.Settings,
    user: iconClasses.User,
    images: iconClasses.Images,
    overlay: iconClasses.Overlays,
    plugins: iconClasses.Plugins,
    'user special': iconClasses.ITUserSpecial,
    html: iconClasses.ITHtml,
    text: iconClasses.ITText,
    directory: iconClasses.ITDirectory,
    other: iconClasses.ITOther,
}

export const getItemIconProperties=(item:Record<string, any>)=>{
    const icon=getUrlWithBase(item,'icon');
    if (icon){
        return {
            className:'icon',
            icon:icon
        }
    }
    let typeClass=item.isDirectory?'directory':item.type;
    if (item.type === 'overlay'){
        const [,ext]=Helper.getNameAndExt(item.name);
        if (KNOWN_OVERLAY_EXTENSIONS.indexOf(ext) < 0) typeClass="other"
    }
    else if (item.type === 'track'){
        const [,ext]=Helper.getNameAndExt(item.name);
        if (ext !== 'gpx') typeClass="other"
    }
    else if (item.type === 'user'){
        const specialNames=['user.mjs','user.mjs','user.css','keys.json','splitkeys.json','images.json'];
        if (specialNames.indexOf(item.name) >= 0){
            typeClass= 'user special';
        }
        else {
            const [, ext] = Helper.getNameAndExt(item.name);
            if (IMAGES.indexOf(ext) >= 0) {
                typeClass= 'images';
            }
            else if (ext === 'html') {
                typeClass= 'html'
            }
            else if (ext === 'txt') {
                typeClass= 'text';
            }
            else  typeClass= 'other';
        }
    }
    if (! typeClass) return;
    const iconClass=ICONCLASS_TYPES[typeClass];
    if (!iconClass) return;
    return {
        className: Helper.concatsp('icon',iconClass),
    }
}

export const getExtensionForView=(item:ItemBaseInfoType)=>{
    if (!item) return;
    const fixed=getFixedExtension(item?.type)
    if (fixed) return fixed
    if (item.extension) return item.extension.replace(/^\./,'');
    return Helper.getExt(item.name);
}
