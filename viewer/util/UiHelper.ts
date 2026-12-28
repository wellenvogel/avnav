import {SyntheticEvent, useEffect, useMemo, useRef, useState} from "react";
import shallowcompare from './compare';
import KeyHandler from './keyhandler';
// @ts-ignore
import cloneDeep from "clone-deep";
import globalstore from "./globalstore";
import {DataChangedFunction, StoreKeyType} from "./store";
import tinycolor from "tinycolor2";
import {CbCleanup} from "./callbackhandler.ts";

export type TimerCallback=(sequence:number,timer:Timer|null)=>void
export interface Timer{
    startTimer:(sequence?:number)=>void;
    stopTimer:(sequence?:number)=>void;
    setTimeout:(newInterval:number,opt_stop?:boolean)=>void;
    currentSequence:()=>number;
    guardedCall:(sequence:number,callback:TimerCallback)=>void;
    restart:(witCallback?:boolean)=>void;
}
/**
 *
 * @param timercallback
 * @param interval
 * @param [opt_autostart]
 * @param opt_immediate
 * @returns Timer
 */
export const useTimer=(
    timercallback:TimerCallback,
    interval:number,
    opt_autostart?:boolean,
    opt_immediate?:boolean): Timer=>{
    const timer=useRef(undefined);
    const currentSequence=useRef(0);
    const currentInterval=useRef(interval);
    const timerApiRef=useRef<Timer|null>(null);
    //we must wrap this into a ref to ensure that always the current callback
    //with an up to date closure is called
    const callbackHandler=useRef(timercallback);
    callbackHandler.current=timercallback;
    const startTimer=(sequence?:number)=>{
        if (sequence !== undefined && sequence !== currentSequence.current) return false;
        if (timer.current !== undefined){
            currentSequence.current++;
            window.clearTimeout(timer.current);
        }
        const startSequence=currentSequence.current;
        timer.current=window.setTimeout(()=>{
            if (currentSequence.current !== startSequence) return;
            timer.current=undefined;
            callbackHandler.current(startSequence,timerApiRef.current);
        },currentInterval.current);
        return true;
    }
    const stopTimer=(sequence?:number)=>{
        if (sequence !== undefined && sequence !== currentSequence.current) return false;
        if (timer.current !== undefined){
            currentSequence.current++;
            window.clearTimeout(timer.current);
            timer.current=undefined;
        }
    }
    const timerApi=useMemo<Timer>(()=>({
        startTimer:(sequence?:number)=>startTimer(sequence),
        stopTimer:(sequence?:number)=>stopTimer(sequence),
        setTimeout:(newInterval:number,opt_stop?:boolean)=>{
            if (opt_stop) stopTimer();
            currentInterval.current=newInterval;
        },
        currentSequence:()=>currentSequence.current,
        guardedCall:(sequence:number,callback:TimerCallback)=>{
            if (sequence !== undefined && sequence !== currentSequence.current) return false;
            callback(currentSequence.current,timerApiRef.current);
            return true;
        },
        restart(opt_withCallback?:boolean){
            stopTimer(currentSequence.current);
            if (opt_withCallback){
                const sequence=currentSequence.current;
                window.setTimeout(()=>{
                    if (currentSequence.current !== sequence) return;
                    callbackHandler.current(currentSequence.current,timerApiRef.current);
                },0)
            }
            else{
                startTimer(currentSequence.current);
            }
        }
    }),[]);
    timerApiRef.current=timerApi;
    useEffect(() => {
        if (opt_immediate && currentSequence.current ===0 ){
            callbackHandler.current(currentSequence.current,timerApiRef.current);
        }
        if (opt_autostart){
            startTimer(); //we are symmetrical - stop when done, start here
        }
        return ()=>{
            stopTimer();
        }
    }, [opt_autostart,opt_immediate]);
    return timerApi;
}

export enum ScrollType{
    none=0,
    top=1,
    bottom=2,
    left=3,
    right=4
}
export enum ScrollExeMode{
    none=0,
    vertical=1,
    horizontal=2,
    all=3
}

const computeFactor=(scrollDim:number,clientDim:number)=>{
    if (scrollDim == null || scrollDim == 0 || isNaN(scrollDim)) return 1;
    if (clientDim == null || clientDim == 0 || isNaN(clientDim)) return 1;
    return 1+(scrollDim-clientDim)/scrollDim;
}

const getElementFactor=(element:HTMLElement)=>{
    const height=computeFactor(element.scrollHeight,element.clientHeight);
    const width=computeFactor(element.scrollWidth,element.clientWidth);
    return Math.max(height,width);
}

export const resizeElementFont=(element:HTMLElement)=>{
    const max=250;
    const min=10;
    if (!element) return;
    let size=max;
    element.style.fontSize=size+"%";
    let factor=getElementFactor(element);
    while (factor > 1) {
        if (factor < 1.1) factor=1.1;
        size=size/factor;
        element.style.fontSize=Math.max(size,min)+"%";
        if (size < min) return;
        factor=getElementFactor(element);
    }
}

export const resizeByQuerySelector=(querySelector:string)=>{
    const elements=document.querySelectorAll<HTMLElement>(querySelector);
    elements.forEach((element)=>{
        resizeElementFont(element);
    });
}

/**
 *
 * @param parent
 * @param element
 * @param opt_execute 0-no, 1- vert, 2-horiz , 3 -all
 * @returns {number|boolean}
 //from https://stackoverflow.com/questions/487073/how-to-check-if-element-is-visible-after-scrolling
 //returns:
 //0 - no scroll
 //1 - scrollTop
 //2 - scrollBottom
 //3 - left
 //4 - right
 */
export const scrollInContainer=(
    parent:HTMLElement,
    element:HTMLElement,
    opt_execute?:ScrollExeMode)=> {
    if (!parent || ! element) return 0;
    const parentRect = parent.getBoundingClientRect();
    const elRect = element.getBoundingClientRect();
    let rt=0;
    if (elRect.top < parentRect.top) rt= 1;
    if (elRect.bottom > parentRect.bottom) rt= 2;
    if (elRect.left < parentRect.left) rt= 3;
    if (elRect.right > parentRect.right) rt= 4;
    if (opt_execute){
        if (((rt === 1 || rt === 2) && (opt_execute & 1))||
            (rt === 3 || rt === 4) && (opt_execute & 2))
            element.scrollIntoView(rt === 1);
    }
    return rt;
};

export interface KeyEventHandlerProps{
    name?:string,
    onClick?:(event?:SyntheticEvent) => void,
}
export type KeyCallback=(component:string, action:string)=>void

export const useKeyEventHandler=(
    props:KeyEventHandlerProps,
    component: string,
    opt_callback?:KeyCallback)=>{
    const callbackRef=useRef(null);
    callbackRef.current=opt_callback;
    return useEffect(()=>{
        if (! props.name || ! (props.onClick|| opt_callback)) return;
        const handler=(
            cbComponent:string,
            cbAction:string)=>{
            if (cbComponent === component && cbAction === props.name){
                if (callbackRef.current) callbackRef.current(cbComponent,cbAction);
                else props.onClick();
            }
        };
        KeyHandler.registerHandler(handler,component,props.name);
        return ()=>{
            KeyHandler.deregisterHandler(handler);
        }
    },[])
}
export const useKeyEventHandlerPlain=(
    name:string|string[],
    component:string,
    callback:KeyCallback)=>{
    return useEffect(()=>{
        const handler=(cbComp:string,cbAction:string)=>{
            callback(cbComp,cbAction);
        }
        KeyHandler.registerHandler(handler,component,name);
        return ()=>{
            KeyHandler.deregisterHandler(handler);
        }
    })
}


/**
 * helper for the react callback issue
 * you can use the stateRef in callbacks to obtain the current value of the state
 * @param initial
 * @return {[unknown,(value: unknown) => void,React.MutableRefObject<unknown>]}
 */
export const useStateRef=(initial:any)=>{
    const [state,setState]=useState(initial);
    const stateRef=useRef(initial);
    stateRef.current=state;
    return [state,setState,stateRef];
}

interface StateObjectType extends Record<string,any>{}
/**
 * replacement for stateHelper
 * @param initialValues
 * @param opt_deepCopy use deep copy
 */
export const useStateObject=(
    initialValues:StateObjectType,
    opt_deepCopy?:boolean)=>{
    const copy=opt_deepCopy?(v:StateObjectType)=>cloneDeep(v):(v:StateObjectType)=>{return {...v}};
    let innerInitial=copy(initialValues||{});
    const [,setCurrent,ref]=useStateRef(innerInitial);
    return {
        setValue:(key:string,value:any)=>{
            if (ref.current[key]==value) return;
            setCurrent((old:StateObjectType)=>{
                const values=copy(old);
                values[key]=value;
                return values;
            })
        },
        deleteValue:(key:string)=>{
            if (! (key in ref.current)) return;
            setCurrent((old:StateObjectType)=>{
                const values=copy(old);
                delete values[key];
                return values;
            })
        },
        setState:(partialState:StateObjectType,opt_overwrite?:boolean)=>{
            if (! opt_overwrite) {
                setCurrent((old:StateObjectType)=> {
                    const v = copy(old);
                    Object.assign(v, partialState);
                    return v
                });
            }
            else {
                setCurrent(()=>{
                    return partialState;
                });
            }
        },
        isChanged(){
            return !shallowcompare(ref.current,innerInitial);
        },
        isItemChanged(name:string){
            return ! shallowcompare(ref.current[name],initialValues[name]);
        },
        reset(opt_newInitial?:StateObjectType){
            if (opt_newInitial){
                innerInitial=copy(opt_newInitial)
                setCurrent(innerInitial);
            }
            else {
                setCurrent(copy(innerInitial));
            }
        },
        getState(opt_copy?:boolean){
            if (opt_copy){
                return copy(ref.current);
            }
            return ref.current;
        },
        getValue(key:string,opt_default?:any){
            let v=ref.current[key];
            if (v === undefined && opt_default !== undefined){
                v=opt_default;
            }
            return v;
        },
        initialValues(opt_copy?:boolean){
            if (! opt_copy){ return innerInitial}
            return copy(innerInitial);
        }
    }
}

export const useStoreHelper=(callback:DataChangedFunction,storeKeys:StoreKeyType,callImmediate?:boolean,beforeRender?:boolean)=>{
    const setter=useRef<CbCleanup>();
    if (beforeRender){
        if (!setter.current) setter.current=globalstore.register(callback,storeKeys);
    }
    useEffect(() => {
        if (! beforeRender){
            setter.current=globalstore.register(callback,storeKeys);
        }
        return setter.current;

    }, [beforeRender, callback, storeKeys]);
    if (callImmediate) callback([]);
}

export class CustomSyntheticEvent implements SyntheticEvent {
    bubbles: boolean;
    cancelable: boolean;
    currentTarget: EventTarget & Element=null;
    defaultPrevented: boolean=false;
    eventPhase: number;
    isTrusted: boolean;
    nativeEvent: Event;
    target: EventTarget=null;
    timeStamp: number;
    type: string;
    private propagationStopped:boolean=false;

    constructor(name:string,options?:Partial<SyntheticEvent>) {
        this.nativeEvent=new Event(name);
        this.bubbles=options?.bubbles;
        this.cancelable=options?.cancelable;
        this.defaultPrevented=options?.defaultPrevented;
        this.eventPhase=options?.eventPhase;
        this.isTrusted=options?.isTrusted;
        this.type=options?.type||name;
        this.timeStamp=options?.timeStamp||(new Date).getTime();
    }

    isDefaultPrevented(): boolean {
        return this.defaultPrevented;
    }

    isPropagationStopped(): boolean {
        return this.propagationStopped;
    }

    persist(): void {
    }

    preventDefault(): void {
        this.defaultPrevented=true;
        if (this.nativeEvent) {this.nativeEvent.preventDefault()}
    }

    stopPropagation(): void {
        this.propagationStopped = true;
        if (this.nativeEvent) {this.nativeEvent.stopPropagation()}
    }

}

export const getColor = (element: HTMLElement,
                         defaultv?: string,
                         omitOpacity?: boolean) => {
    if (!element) return defaultv;
    const color = window.getComputedStyle(element).color;
    if (omitOpacity) return color;
    const opacity = window.getComputedStyle(element).opacity;
    if (opacity == '') return color;
    const onumber = Number(opacity);
    if (onumber == 1) return color;
    const cv = tinycolor(color);
    const newAlpha = cv.getAlpha() * onumber;
    cv.setAlpha(newAlpha);
    if (newAlpha == 1) return cv.toHexString();
    return cv.toRgbString();
}

export function isPointerEvent<T = Element>(
    e: React.SyntheticEvent<T>
): e is React.PointerEvent<T> {
    return (
        (typeof PointerEvent !== 'undefined' && e.nativeEvent instanceof PointerEvent) ||
        'pointerId' in e
    );
}
