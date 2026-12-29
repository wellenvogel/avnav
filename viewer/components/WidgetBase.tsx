/**
 *###############################################################################
 # Copyright (c) 2012-2020 Andreas Vogel andreas@wellenvogel.net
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
 #  THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 #  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 #  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 #  DEALINGS IN THE SOFTWARE.
 #
 ###############################################################################
 Widget Base data
 */

import React, {useRef} from "react";
import {useKeyEventHandler} from "../util/UiHelper";
import {useAvNavSortable} from "../hoc/Sortable";
import {ResizeFrame} from "../hoc/Resizable";
import Helper, {concatsp} from "../util/helper";
import {IWidgetProps} from "../util/types";
import {WidgetParameter} from "../api/api.interface";
import {KeyComponents} from "../util/keyhandler";
import {useStoreState} from "../hoc/Dynamic.tsx";
import keys from "../util/keys.ts";

export interface WidgetHeadProps{
    unit?: string,
    caption?: string,
    infoMiddle?: React.ReactNode,
    disconnect?: boolean,
}
export const WidgetHead=(props:WidgetHeadProps)=> {
    if (! Helper.isset(props.unit,true) &&
        ! Helper.isset(props.caption,true)
        && ! Helper.isset(props.infoMiddle,true))return null;
    const infoMiddle = (Helper.isset(props.infoMiddle,true)) ? props.infoMiddle : props.disconnect ?
        <div className={'disconnectedIcon'}/>
        :undefined;
    return (
        <div className="widgetHead">
            {Helper.isset(props.caption, true) && <div className='infoLeft'>{props.caption}</div>}
            {infoMiddle !== undefined && <div className={'infoMiddle'}>{infoMiddle}</div>}
            {Helper.isset(props.unit,true) ?
                <div className='infoRight'>{props.unit}</div>
                : <div className='infoRight'></div>
            }
        </div>
    )
}

export interface WidgetFrameProps extends IWidgetProps,WidgetHeadProps{
    resize?: boolean,
    addClass?: string
    isAverage?:boolean,
    children?:React.ReactNode,
    hidden?: boolean,
}
export const WidgetFrame=(props:WidgetFrameProps)=> {
    useKeyEventHandler(props, KeyComponents.WIDGET);
    const [editing]=useStoreState(keys.gui.global.layoutEditing)
    const frameRef=useRef(null);
    const sortableProps = useAvNavSortable(props.dragId)
    const resize=!(props.resize === false) && props.mode === 'gps';
    const hidden=!!props.hidden;
    if (hidden && ! editing) return null;
    const hiddenText=hidden?props.name||props.className:''
    const ovlClass=concatsp('editOverlay')
    const classes = Helper.concatsp(
        "widget",
        (props.isAverage)?"average":undefined,
        props.className,
        props.addClass,
        (props.mode === 'horizontal')?"horizontal":undefined,
        hidden?'empty':undefined);
    return <div className={classes}
                onClick={props.onClick} {...sortableProps}
                ref={frameRef}
                style={props.style}>
        {editing && <div className={ovlClass} onClick={props.onClick}>{hiddenText}</div>}
        {! hidden && <WidgetHead {...props}/>}
        {! hidden && resize &&
            <ResizeFrame>
                {props.children}
            </ResizeFrame>
        }
        {! hidden && !resize &&
            <div className="noresize">
                {props.children}
            </div>
        }
    </div>
}
export interface IWidgetPredefined extends Record<string,any>{
    storeKeys?:Record<string,string>,
    formatter?:string|any, //TODO: common base for formatter
    caption?:string,
    unit?:string,
    editableParameters?:Record<string, boolean|WidgetParameter>,
}
export interface IWidgetBase{
    (props:IWidgetProps):React.ReactNode;
    editableParameters?:Record<string, boolean|WidgetParameter>;
    predefined?: IWidgetPredefined;
}


