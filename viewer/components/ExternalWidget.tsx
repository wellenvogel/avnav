/**
 * Created by andreas on 23.02.16.
 */

import React, {useEffect, useRef, useState, useSyncExternalStore} from "react";
import base from '../base.ts';
import {WidgetFrame, WidgetFrameProps} from "./WidgetBase";
import Helper from "../util/helper";
import {ErrorBoundary} from "./ErrorBoundary";
import {UserHtml} from "./UserHtml";
import {WidgetContext} from "../api/api.interface";
import {useResize} from "../hoc/Resizable.tsx";
import {Widget} from "../util/types.ts";

interface ExternalStore<T>{
    getSnapshot: () => T | null;
    getServerSnapshot: () => null;
    subscribe: (onStoreChange: () => void) => () => void;
}
function createExternalContext<T>(
    setup:()=>T,
    teardown:(instance:T)=>void,
):ExternalStore<T>{
    let current:T|null=null;
    return {
        getServerSnapshot(): null {
            return null;
        },
        getSnapshot(): T | null {
            return current;
        },
        subscribe(onStoreChange: () => void): () => void {
            current=setup()
            onStoreChange()
            return ()=>{
                if (current != null){
                    teardown(current)
                    current=null
                }
            }
        }

    }
}

export interface ExternalWidgetProps extends WidgetFrameProps, Record<string, any> {
    renderHtml?: (this:WidgetContext, props:Record<string, any>, context:WidgetContext)=>string|null;
    renderCanvas?: (this:WidgetContext, canvas:HTMLCanvasElement, props:Record<string, any>, context:WidgetContext)=>void;
    initFunction?: (this:WidgetContext, context:WidgetContext, props:Record<string, any>)=>void;
    finalizeFunction?: (this:WidgetContext, context:WidgetContext, props:Record<string, any>)=>void;
    translateFunction?: (props:ExternalWidgetProps)=>Partial<ExternalWidgetProps>;
}
const getProps=(props:ExternalWidgetProps)=>{
    if (props.translateFunction) return {...props,...props.translateFunction({...props})};
    return props;
};
export const ExternalWidget:Widget =(props:ExternalWidgetProps)=>{
    const [,setUpdateCount]=useState(1);
    const {triggerResize}=useResize()
    const [userData]=useState(()=>
        createExternalContext<WidgetContext>(
            //setup called on subscribe
            ()=>{
                const userData: WidgetContext = {
                    eventHandler: {},
                    triggerRedraw: () => {
                        setUpdateCount((previousCount) => previousCount + 1)
                    },
                    triggerResize: () => {
                        triggerResize();
                        setUpdateCount((previousCount) => previousCount + 1)
                    }
                }
                if (typeof (props.initFunction) === 'function') {
                    props.initFunction.call(userData, userData, getProps(props));
                }
                return userData
            },
            //teardown called on unsubsribe
            (instance)=>{
                if (typeof(props.finalizeFunction) === 'function'){
                    props.finalizeFunction.call(instance,instance,getProps(props));
                }
            }
        )
    );
    const canvasRef=useRef<HTMLCanvasElement>(null);
    const resource = useSyncExternalStore(
        userData.subscribe,
        userData.getSnapshot,
        userData.getServerSnapshot
    );
    //called after every render
    useEffect(()=>{
        if (canvasRef.current && props.renderCanvas){
            props.renderCanvas.apply(resource,[canvasRef.current,getProps(props),resource]);
        }
    })
    let hidden=false;
    const convertedProps = getProps(props);
    let innerHtml: string | null = null;
    if (resource == null){
        hidden=true;
    }
    else {
        if (props.renderHtml) {
            try {
                innerHtml = props.renderHtml.apply(resource, [convertedProps, resource]);
            } catch (e) {
                base.log("External Widget: render error " + e);
                innerHtml = "<p>render error </p>";
            }
            if (innerHtml == null) {
                hidden=true;
            }
        }
    }
    return (
            <WidgetFrame hidden={hidden} {...convertedProps} addClass={Helper.concatsp("externalWidget", props.className)}
                         onClick={props.onClick} >
                <ErrorBoundary fallback={"render error in widget"}>
                {props.renderCanvas ? <canvas className='widgetData' ref={canvasRef}></canvas> : null}
                {(innerHtml != null) && <UserHtml
                context={resource}
                userHtml={innerHtml}
                />}
                </ErrorBoundary>
            </WidgetFrame>
    );
}

ExternalWidget.editableParameters={
    caption:true,
    unit:true
};

export default ExternalWidget;

/* to ensure that userjs/plugin updates always create new objects
   this wrapper will be in the widget list for any external widget
   As this is each a new component it will be distinct for any external widget
 */
export const createExternalWidgetWrapper=():Widget=>{
    const rt:Widget=(props:ExternalWidgetProps) => <ExternalWidget {...props}/>
    rt.editableParameters=ExternalWidget.editableParameters
    return rt
}
