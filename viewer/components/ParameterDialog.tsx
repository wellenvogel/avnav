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
import React, {SyntheticEvent, useCallback, useRef,} from "react";
import {DialogFrame, DialogRow, DialogButtons, DBOk} from "./OverlayDialog";
import Helper, {getav, setav} from "../util/helper";
import EditableParameterUIFactory,{EditableParameterListUI, EditableParameterUI} from './EditableParameterUI';
import {ErrorBoundary} from "./ErrorBoundary";
import {
    DialogConfig,
    IDialogButton,
    ParametersWithName,
    WidgetParameterValues
} from '../api/api.interface';
import {UserHtml} from "./UserHtml";
import Headline from "./Headline";
import {iconClasses} from './Icons';
import {shallowEqual} from "shallow-equal";
import {EditableParameter} from "../util/EditableParameter";
import ButtonDefs from "./ButtonDefs";
import {IDialogContext} from "./DialogContext.types";
import {DynamicTitleIcons} from "./TitleIcons.tsx";
import {showDialog, useDialogContext} from "./DialogProvider.tsx";

export type TEditableParameterUI=EditableParameterUI;
export interface TParameterDialog extends Omit<DialogConfig, "parameters"> {
    parameters?: TEditableParameterUI[];
}
const findButtonDef=(name:string)=>{
    if (! name) return;
    for (const bt of Object.values(ButtonDefs)){
        if (bt.name === name) return bt;
    }
}
export const ParameterDialog = (props:TParameterDialog) => {
    const [values, setValues] = React.useState(props.values||{});
    const dialogContext=useDialogContext();
    const className=Helper.concatsp("ParameterDialog",props.className)
    const changeValues=useCallback((newValues:any)=>{
        if (! (newValues instanceof Object) || ! props.parameters) return;
        const changedValues:WidgetParameterValues={};
        for (const parameter of props.parameters) {
            const key=parameter.name;
            if (! key) continue;
            if (key in newValues){
                changedValues[key]=newValues[key];
            }
        }
        if (Object.keys(changedValues).length > 0) {
            setValues({...values,...changedValues});
        }
    },[props.values,props.parameters]);
    const buttons:IDialogButton[]=[];
    if (props.buttons) {
        props.buttons.forEach((button:IDialogButton) => {
            buttons.push({
                ...button,
                onClick: (ev:Event) => {
                    setav(ev, {dialogContext: dialogContext,currentValues:values});
                    if (button.onClick) {
                        const res=button.onClick(ev, values, dialogContext.closeDialog);
                        if (res instanceof Promise) {
                            res.then((nv)=>changeValues(nv));
                        }
                        else {
                            changeValues(res);
                        }
                    }
                }
            })
        })
    }
    let dataValid=true;
    if (props.parameters) {
        props.parameters.forEach((parameter) => {
            if (!parameter.checkConditions(values,props.parameters)) return;
            if (parameter.hasError(values || {})) {
                dataValid = false;
            }
        })
    }
    if (! dataValid){
        buttons.forEach(button => {
            if (button.name === DBOk().name && button.disabled === undefined){
                button.disabled = true;
            }
        })
    }
    let text;
    if (props.text){
        const tt=typeof props.text;
        if (tt !== "string") {
            text=`invalid type ${tt} for text, expected string`
        }
        else{
            text=props.text;
        }
    }
    return<ErrorBoundary>
    <DialogFrame fullscreen={props.fullscreen} title={props.fullscreen?undefined:props.title} className={className}>
        {(props.fullscreen && props.title) && <Headline title={props.title}>
            <DynamicTitleIcons/>
        </Headline>}
        {text && <DialogRow>{text}</DialogRow>}
        <UserHtml userHtml={props.html} context={props.context}/>
        {props.parameters && <EditableParameterListUI
            values={values}
            parameters={props.parameters}
            initialValues={props.values||{}}
            onChange={(nv:any)=>{
                if (props.onChange) changeValues(props.onChange(setav({},{dialogContext:dialogContext}),nv));
                setValues({...values,...nv});
            }}
            />
            }
        <DialogButtons buttonList={buttons}/>

    </DialogFrame>
    </ErrorBoundary>

}
interface DialogParameter extends ParametersWithName {
    onClick?: (ev:Event) => void;
}
interface DialogEditableParameter extends EditableParameter {
    onClick?: ((ev:SyntheticEvent) => void)|((ev:Event) => void);
}
export type ParameterType=DialogParameter|DialogEditableParameter;
interface ParameterCacheEntry{
    plain: ParameterType,
    ui: TEditableParameterUI,
}
type ParameterCache=Record<string, ParameterCacheEntry>;
export interface PlainParameterDialogProps extends Omit<DialogConfig, "parameters"> {
    parameters?: ParameterType[];
}
export const PlainParameterDialog=(props:PlainParameterDialogProps)=>{
    const renderParam=useRef<ParameterCache>({})
    if (Array.isArray(props.parameters)){
        let idx=0;
        props.parameters.forEach(item=>{
            if (! item.name) return;
            const itemKey=item.name+idx;
            idx++;
            const existing=renderParam.current[itemKey];
            if (existing) {
                if (!shallowEqual(item, existing.plain)) {
                    existing.ui = EditableParameterUIFactory.createEditableParameterUI(item);
                    existing.plain = item;
                }
            }
            else{
                renderParam.current[itemKey]={
                    ui: EditableParameterUIFactory.createEditableParameterUI(item),
                    plain: item,
                }
            }
        })
    }
    else{
        if (props.parameters){
            throw new Error("config.parameters must be an array");
        }
    }
    return <ParameterDialog {...props} parameters={Object.values(renderParam.current).map(entry=>entry.ui)}/>
}
/**
 *
 * @param config {DialogConfig}
 * @param dialogContext
 * @param opt_cancelCb
 */
const defaultIconClasses:Record<string,string>={
    ok:iconClasses.Ok,
    cancel:iconClasses.Cancel,
}
export const showParameterDialog = (dialogContext: IDialogContext ,
                                    config: DialogConfig,
                                    opt_cancelCb?:()=>void ) => {
    if (dialogContext) {
        if (! dialogContext.showDialog) {
                const evctx=getav(dialogContext).dialogContext;
                if (evctx && evctx.showDialog) {
                    dialogContext=evctx;
                }
        }
        else{
            dialogContext=undefined
        }
    }
    const buttons:IDialogButton[]=[];
    if (config.buttons) {
        if (! Array.isArray(config.buttons)) {
            throw new Error("config.buttons must be an array");
        }
        for (const button of config.buttons) {
            const iconClass=defaultIconClasses[button.name];
            const knownButton=findButtonDef(button?.name);
            buttons.push({iconClass:iconClass,...knownButton,...button});
        }
    }
    let cancel=undefined;
    if (opt_cancelCb || config.onClose){
        cancel=()=>{
            if (opt_cancelCb){opt_cancelCb()}
            if (config.onClose){config.onClose()}
        }
    }
    if (dialogContext){
        return dialogContext.showDialog(()=><PlainParameterDialog {...config} buttons={buttons}/>,
            {onClose:cancel})
    }
    return showDialog(
        ()=><PlainParameterDialog {...config} buttons={buttons}/>,
        {onClose:cancel});
}
