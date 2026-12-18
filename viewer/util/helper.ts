/**
 * Created by andreas on 04.05.14.

 */

import compare from './compare';
import {UserButtonBase} from "../api/api.interface";


/**
 *
 * @constructor
 */
const Helper=function(){};



Helper.endsWith=function(str:string, suffix:string) {
    return str.indexOf(suffix, str.length - suffix.length) !== -1;
};

Helper.startsWith=function(str:string, prefix:string) {
    if (! str) return false;
    return (str.indexOf(prefix, 0) === 0);
};

Helper.addEntryToListItem=function(list:any[],keyname:string ,keyvalue:any,key:string,value:any){
  list.forEach(function(item){
      if(item[keyname] === keyvalue){
          item[key]=value;
      }
  })
};

/**
 * helper for shouldComponentUpdate
 * @param oldVals
 * @param newVals
 * @param keyObject
 * @returns {boolean} true if properties differ
 */

Helper.compareProperties=function(oldVals:Record<string, any>,newVals:Record<string, any>,keyObject:Record<string, any>){
    if (! oldVals !== ! newVals) return true;
    for (let k in keyObject){
        if ( ! compare(oldVals[k],newVals[k])) return true;
    }
    return false;
};

Helper.entityMap = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': '&quot;',
    "'": '&#39;',
    "/": '&#x2F;'
} as Record<string,string>;

Helper.escapeHtml=function(string:any) {
    return String(string).replace(/[&<>"'\/]/g, function (s) {
        return Helper.entityMap[s];
    });
};


Helper.getExt=(name:string|undefined)=>{
    if (!name) return;
    const rt=name.replace(/.*\./,'').toLocaleLowerCase();
    return rt;
};

Helper.filteredAssign=(...fargs:any[])=>{
    const args = Array.prototype.slice.call(fargs);
    const filter=args.shift();
    const filterKeys=Object.keys(filter);
    const rt:Record<string, any> = {};
    for (const k in args){
        const o=args[k];
        if (! o) continue;
        for (const ok of Object.keys(o)){
            if (filterKeys.includes(ok) ) rt[ok]=o[ok];
        }
    }
    return rt;
};

Helper.blackListAssign=(...fargs:any[]    )=>{
    const args = Array.prototype.slice.call(fargs);
    const filter=args.shift();
    const filterKeys=Object.keys(filter);
    const rt:Record<string, any> = {};
    for (const k in args){
        const o=args[k];
        if (! o) continue;
        for (const ok of Object.keys(o)){
            if (! filterKeys.includes(ok) ) rt[ok]=o[ok];
        }
    }
    return rt;
};

/**
 * replace any ${name} with the values of the replacement object
 * e.g. templateReplace("test${a} test${zzz}",{a:"Hello",zzz:"World"})
 * will return: "testHello testWorld"
 * @param tstring
 * @param replacements
 * @returns {string}
 */
Helper.templateReplace=function(tstring:string,replacements:Record<string, string>){
    if (typeof(replacements) !== 'object') return tstring;
    for (const k in replacements){
        tstring=tstring.replace("${"+k+"}",replacements[k]);
    }
    return tstring;
};

Helper.keysToStr=(dict:Record<string, any>)=>{
    const rt:Record<string, any> = {};
    for (const k in dict){
        rt[k]=k+"";
    }
    return rt;
};

class IdGen{
    private value:number;
    constructor(opt_iv?:number) {
        this.value=opt_iv||0;
    }
    next(){
        this.value++;
        return this.value;
    }
}
Helper.idGen=IdGen;
export const concat=(...args:any[])=>{
    let rt="";
    args.forEach((a)=>{
        if (a !== undefined) rt+=a;
    });
    return rt;
}
export const concatsp=(...args:any[])=>args.filter(i=>i!=null).join(' ');

export const unsetOrTrue=(item:any)=>{
    return !!(item === undefined || item);
}
export const isset=(item:any,opt_empty?:boolean)=>{
    if (item === undefined) return false;
    if (! opt_empty) return true;
    if (item !== '') return true;
    return false;
}
export const now=()=>{
    return (new Date()).getTime();
}
export const iterate=(object: any ,callback:(v:any,key:any)=>void)=>{
    if (object instanceof Array){
        object.forEach((item,index)=>callback(item,index));
        return;
    }
    if (object instanceof Object && object.constructor === Object){
        //just for plain objects
        for (const k in object){
            if (typeof object[k] !== 'function') {
                callback(object[k], k);
            }
        }
        return;
    }
    callback(object,undefined);
}
export const getNameAndExt=(fn:any)=>{
    if (typeof(fn) !== 'string' || ! fn) return [fn+'',''];
    const x=fn.lastIndexOf('.');
    if (x >= 0){
        return [fn.substring(0,x),fn.substring(x+1)]
    }
    return [fn,''];
}
export const injectDateIntoUrl=(oldurl:URL,opt_date?:number)=>{
    let url=oldurl.protocol+"//"+oldurl.host+oldurl.pathname;
    const newTag='_='+encodeURIComponent(opt_date||(new Date).getTime());
    if (oldurl.search){
        let hasReplaced=false;
        let add=oldurl.search.replace(/[?&]_=[^&#]*/,(m)=>{
            hasReplaced=true;
            return m.replace(/_=.*/,newTag);
        })
        if (! hasReplaced){
            add+="&"+newTag;
        }
        url+=add;
    }
    else{
        url+="?"+newTag;
    }
    if (oldurl.hash){
        url+=oldurl.hash;
    }
    return url;
}
export const isObject = (value:any) => {
    return typeof value === 'object'
        && value !== null
        && !Array.isArray(value)
        && !(value instanceof RegExp)
        && !(value instanceof Date)
        && !(value instanceof Set)
        && !(value instanceof Map)
}
const avnavKey=Symbol();
export const injectav=(obj:any)=>{
    if (obj === undefined){ obj={};}
    if (! isObject(obj)){ throw new Error("expecting an object or undefined for injectav, found "+typeof(obj)+ ": "+obj);}
    if (obj[avnavKey] === undefined){
        Object.defineProperty(obj,avnavKey,{value:{},writable:true});
    }
    if (! isObject(obj[avnavKey])){ throw new Error("injectav: avnav exists, no object: "+typeof(obj[avnavKey])) ;}
    return obj;
}
export const getav=(obj:any)=>{
    const av=injectav(obj);
    return av[avnavKey];
}
export const avitem=(obj:any,itemName='item',defaultv={})=>{
    const rt=getav(obj)[itemName];
    if (rt === undefined){ return defaultv;}
    return rt
}
export const setav=(obj:any,avdata:Record<string, any>)=>{
    if (! isObject(avdata)){ throw new Error("setav: expecting an object as data, got "+typeof(avdata)+": "+avdata);}
    const av=injectav(obj);
    av[avnavKey]={...av[avnavKey],...avdata};
    return av;
}

export const toBoolean=(obj:any)=>{
    if (obj == undefined) return false;
    if (typeof(obj) == "string") return obj.toLowerCase() === "true";
    return !!obj;
}

Helper.concat=concat;
Helper.concatsp=concatsp;
Helper.unsetorTrue=unsetOrTrue;
Helper.now=now;
Helper.iterate=iterate;
Helper.getNameAndExt=getNameAndExt;
Helper.isObject=isObject;
Helper.injectav=injectav;
Helper.avitem=avitem;
Helper.setav=setav;
Helper.isset=isset;
Helper.toBoolean=toBoolean;


export default Helper;


export function Index<T>(p: T, k: string) {
    return p[k as keyof T];
}

export const buildButtonStyles = (button: UserButtonBase, name?: string, title?: string): string => {
    if (!name) name = button.name;
    const label = (button?.shortText as string) || title;
    let style = "";
    if (button?.longText) {
        style += `.button.longText.${name}::after{\ncontent:"${button.longText}";\n}\n`;
    }
    if (label) {
        style += `.button.${name}::after{\ncontent:"${label.substring(0, 7)}";\n}\n`;
    }
    if (button?.icon) {
        style += `.button.${name} .icon{\nbackground-image: url("${button.icon}");\n}\n`;
    }
    return style;
}
