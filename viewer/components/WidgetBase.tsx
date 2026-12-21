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

import React, {useEffect, useRef} from "react";
import {useKeyEventHandler} from "../util/UiHelper";
import {useAvNavSortable} from "../hoc/Sortable";
// @ts-ignore
import {ResizeContextHolder, ResizeFrame, useResize} from "../hoc/Resizable";
import Helper from "../util/helper";
import {IWidgetProps} from "../util/types";
import {WidgetParameter} from "../api/api.interface";
import {KeyComponents} from "../util/keyhandler";
import base from "../base.ts";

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
}
interface RSize{
    width:number;
    height:number;
}

export const WidgetFrame=(props:WidgetFrameProps)=> {
    useKeyEventHandler(props, KeyComponents.WIDGET);
    const sizeRef=useRef<RSize>(null);
    const frameRef=useRef(null);
    const {triggerResize}=useResize()
    const sortableProps = useAvNavSortable(props.dragId)
    const classes = Helper.concatsp(
        "widget ",
        (props.isAverage)?"average":undefined,
        props.className,
        props.addClass,
        (props.mode === 'horizontal')?"horizontal":undefined);
    const resize=!(props.resize === false) && props.mode === 'gps';
    useEffect(()=> {
        if (! resize) return;
        const el = frameRef.current;
        if (!el) return;
        const observer = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) {
                const newSize: RSize = entry.contentRect
                if (!sizeRef.current || newSize.width != sizeRef.current.width || newSize.height != sizeRef.current.height) {
                    //changed
                    base.log("resize observer changed",el)
                    triggerResize();
                }
                sizeRef.current = newSize;
            }
        });
        observer.observe(el);
        return () => {
            observer.unobserve(el);
        }
    },[triggerResize,resize])
    return <div className={classes}
                onClick={props.onClick} {...sortableProps}
                ref={frameRef}
                style={props.style}>
        <WidgetHead {...props}/>
        {resize &&
            <ResizeFrame>
                {props.children}
            </ResizeFrame>
        }
        {!resize &&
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


