/*
# Copyright (c) 2025, Andreas Vogel andreas@wellenvogel.net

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
*/

import {createContext, useCallback, useContext, useEffect, useRef, useState} from "react";
import React from "react";
import {resizeElementFont} from "../util/UiHelper";
import base from '../base'
import {CallbackHandler} from "../util/callbackhandler.ts";
import globalstore from "../util/globalstore.ts";
import keys from "../util/keys.ts";

const buildResizeContext=(active?:boolean)=>{
    const callbacks=new CallbackHandler()
    return {
        register:(cb:()=>void)=>callbacks.register(cb),
        triggerResize: ()=>{
            callbacks.call(null)
        },
        isActive:():boolean=>!!active,
    }
}
const ResizeableImpl = createContext(buildResizeContext(false));
export const useResize=()=>{
    return useContext(ResizeableImpl);
}
export interface ResizeFrameProps{
    children:React.ReactNode;
}
export interface ResizeContextHolderProps{
    children:React.ReactNode,
}
export const ResizeContextHolder=({children}:ResizeContextHolderProps)=>{
    const [contextValue]=useState(()=>buildResizeContext(true));
    return <ResizeableImpl.Provider value={contextValue}>
        {children}
    </ResizeableImpl.Provider>
}
export const ResizeFrame=(props:ResizeFrameProps)=>{
    const frameRef=useRef();
    const resizeFunction=useCallback((src:string='context')=>{
        if (src) base.log("resize triggered from",src,frameRef.current);
        resizeElementFont(frameRef.current);
    },[])
    const {isActive,register} = useResize()
    useEffect(() => {
        if (!isActive()) return;
        resizeFunction('initial')
        return register(()=>resizeFunction(`effect`))
    }, [resizeFunction,register,isActive]);
    useEffect(()=>{
        return globalstore.register(()=>window.requestAnimationFrame(()=>resizeFunction('store')),
                [keys.gui.global.layoutSequence,
                keys.gui.global.propertySequence,
                keys.gui.global.reloadSequence,
                keys.gui.global.windowDimensions])
    },[resizeFunction])
    const className=isActive()?'resize':'noresize'
    return <div className={className} ref={frameRef}>
            {props.children}
    </div>
}

export type ResizeStrings=Record<string,string|number>;
const isChanged=(previous:ResizeStrings,items:ResizeStrings)=>{
    try {
        if (previous === undefined && items !== undefined) return true;
        if (items === undefined && previous !== undefined) return true;
        if (items === undefined) return false;
        if (Object.keys(previous).length !== Object.keys(items).length) return true;
        for (const k in items){
            if ((items[k]+"").length !== (previous[k]+"").length) return true;
        }
    }catch(e){ //ignore error
    }
    return false;
}
/**
 * return a number that can be used as resizeSequence
 * @param items !!the object must be immutable
 * @returns {}
 */
export const useStringsChanged=(items:ResizeStrings)=>{
    const previousItemsRef=useRef<ResizeStrings>();
    const resizeContext=useResize()
    const canResizeImpl:boolean=resizeContext?.isActive();
    useEffect(()=>{
        if (! canResizeImpl) return;
        const changed=isChanged(previousItemsRef.current,items)
        previousItemsRef.current=items;
        if (changed && resizeContext){
            resizeContext.triggerResize()
        }

    });
}
