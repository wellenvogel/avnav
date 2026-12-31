/**
 * Created by andreas on 24.11.16.
 * a simple handler for overlay dialogs
 * at most one dialog at a time will be visible
 * the component must be rendered exactly once
 * if you remove it and re-render all existing dialogs will be closed
 * the static methods will return promises for simple dialog handling
 */

import React, {forwardRef, ReactNode, SyntheticEvent, useEffect, useRef} from 'react';
import DialogButton, {DialogButtonProps} from './DialogButton';
// @ts-ignore
import MapEventGuard from "../hoc/MapEventGuard";
import Helper, {concatsp} from "../util/helper";
import Headline from "./Headline";
import ButtonDefs from "./ButtonDefs";
import btdef from '../style/button_text.module.less';
import globalstore from "../util/globalstore";
import keys from "../util/keys";
import Store from "../util/store";
import {IDialogContext, ShowDialogOptions} from "./DialogContext.types";
import {getAndroidApi} from "../util/androidInterface.ts";
import {showDialog as newShowDialog} from "./DialogProvider.tsx";

export interface OverlayContainerProps {
    coverClassName?: string;
    children?: React.ReactNode;
    onClick?: (ev: SyntheticEvent) => void;
}


export interface OverlayDialogProps{
    coverClassName?: string;
    children?: React.ReactElement;
}

let displayId= 0;
const nextId=()=>{
    displayId++;
    return displayId;
}
const activeInputs:Record<number,boolean>={}
export const useInputMonitor=(opt_store?:Store)=>{
    const store=opt_store?opt_store:globalstore;
    useEffect(() => {
        const id=nextId();
        activeInputs[id]=true;
        store.storeData(keys.gui.global.hasActiveInputs,Object.keys(activeInputs).length > 0);
        return ()=>{
            delete activeInputs[id];
            store.storeData(keys.gui.global.hasActiveInputs,Object.keys(activeInputs).length > 0);
        }
    }, []);
}

export const showPromiseDialog=<T=any,>(
    dialogContext:IDialogContext|undefined,
    Dialog:React.ElementType,
    args?:Record<string, any>,
    opt_options?:ShowDialogOptions)=>{
    return new Promise<T>((resolve,reject)=>{
        let resolved=false;
        if (dialogContext){
            dialogContext.showDialog(()=><Dialog {...args} resolveFunction={(val:T)=>{
                resolved=true;
                resolve(val)
            }}/>,{
                onClose:()=>window.requestAnimationFrame(()=>{
                    if (!resolved) reject()
                })
            })
            return
        }
        newShowDialog(()=>{
            return <Dialog {...args} resolveFunction={(val:T)=>{
                resolved=true;
                resolve(val);
                return true;
            }} />
        },{
            ...opt_options,
            onClose: ()=>{
            //give the resolve a chance to win
            window.requestAnimationFrame(()=> {
                if (!resolved) reject();
                })
            }
        } );
    })
}
export const showPromiseDialogTrue=<T=any,>(dialogContext:IDialogContext|undefined,
                                    Dialog:React.ElementType,
                                    args?:Record<string, any>,
                                    opt_options?:ShowDialogOptions):Promise<T>=>{
    return showPromiseDialog(dialogContext,Dialog,args,opt_options)
        .then((v:any)=>{
            if (v) return v;
            return true
        },()=>false)
}
export const showDialog=(
    opt_dialogContext:IDialogContext|undefined,
    Dialog:React.ElementType,
    opt_cancelCallback?:()=>void,
    opt_options?:ShowDialogOptions)=>{
    if (opt_dialogContext){
        if (! opt_dialogContext.showDialog){
                opt_dialogContext=undefined;
        }
    }
    if (! opt_dialogContext) {
        const cancel=()=>{
            if (getAndroidApi()?.dialogClosed){
                getAndroidApi().dialogClosed();
            }
            if (opt_cancelCallback) opt_cancelCallback();
        }
        return newShowDialog(()=><Dialog/>,{
            ...opt_options,
            onClose:()=>cancel()
        });
    }
    else return opt_dialogContext.showDialog(()=><Dialog/>,{
        ...opt_options,
        onClose:()=>{if(opt_cancelCallback)opt_cancelCallback()}
    });
}

export interface PromiseResolveHelperProps{
    ok:()=>void
    err?:(e?:any)=>void
}

export const promiseResolveHelper = (
    {ok, err}:PromiseResolveHelperProps,
    resolveFunction:(r:any)=>boolean|void|Promise<void>,
    args:any) => {
    const rt = resolveFunction(args);
    if (rt instanceof Promise) {
        rt.then(() => ok && ok())
            .catch((e) => {
                if(err) err(e)
            })
        return;
    }
    if (rt) if(ok) ok();
    else if(err) err();
}

export interface DialogFrameProps extends Record<string, any>{
    title?:ReactNode;
    className?:string;
    flex?:boolean;
    fullscreen?:boolean;
    children?:React.ReactNode;
}

export const DialogFrame=(props:DialogFrameProps)=>{
    const frameRef=useRef<HTMLDivElement>(null);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const {title,className,flex,children,...fwprops}=props;
    if (props.fullscreen){
        return <div className={Helper.concatsp('dialog',className,'fullscreen')} ref={frameRef}>
            {title &&<Headline title={title}/>}
            {children}
        </div>
    }
    return <div {...fwprops} className={Helper.concatsp('dialog',className)} onClick={(ev)=>ev.stopPropagation()}>
        {(title)?<h3 className="dialogTitle">{title}</h3>:null}
        {children}
    </div>
}

export const DialogFlexInner=(props:DialogTextProps)=>{
    return <div className={Helper.concatsp(props.className,'flexInner')}>
        {props.children}
    </div>

}
export interface DialogTextProps{
    className?:string;
    children?:React.ReactNode;
}
export const DialogText=({className,children}:DialogTextProps)=>{
    return <div className={concatsp(className,"dialogText")}>
        {children}
    </div>
}
export interface DialogRowProps{
    className?:string;
    children?:React.ReactNode;
    onClick?:(ev?:SyntheticEvent)=>void;
}
export const DialogRow=
    forwardRef<HTMLDivElement,React.HTMLProps<HTMLDivElement>>(({className,onClick,children}:DialogRowProps,ref)=>{
    return <div className={concatsp(className,"dialogRow")} ref={ref} onClick={onClick}>
        {children}
    </div>
})
export type DialogButtonDef=DialogButtonProps|((props:any) => React.ReactNode)
export interface DialogButtonListProps extends Record<string, any>{
    className?:string;
    children?:React.ReactNode;
    buttonList?:DialogButtonDef|DialogButtonDef[];
}
export const DialogButtons=(props:DialogButtonListProps)=>{
    const {className,children,buttonList,...fw}=props;
    let buttons=buttonList;
    if (! (buttons instanceof Array)) buttons=[buttons];
    let idx=0
    return <div {...fw} className={Helper.concatsp("dialogButtons",className)}>
        {buttons.map((button:DialogButtonDef)=>{
            idx++;
            if (! button) return null;
            if (typeof(button) === 'function'){
                const El=button;
                return <El key={idx}/>
            }
            let label;
            //temp: fallback to old style handling if no buttondef yet
            if (! button.name || ! btdef[button.name]) {
                label = button.shortText ? button.shortText : button.name.substring(0, 1).toUpperCase() + button.name.substring(1);
            }
            return <DialogButton {...button} key={button.name}>
                {label}
            </DialogButton>
        })}
        {children}
    </div>
}
/**
 * helper for dialogButtonList
 */
export const DBCancel=(props?:Partial<DialogButtonProps>)=>{
    return {close: true,...ButtonDefs.DBCancel,...props};
}
export const DBOk=(onClick?:(ev:SyntheticEvent)=>void,props?:Partial<DialogButtonProps>)=>{
    return {close: true,...ButtonDefs.DBOk ,onClick:onClick,...props};
}
