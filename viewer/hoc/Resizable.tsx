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

import {createContext, useCallback, useContext, useEffect, useRef} from "react";
import React from "react";
// @ts-ignore
import GuiHelpers  from "../util/GuiHelpers";
import base from '../base'

const ResizeableImpl = createContext({
    triggerResize: ()=>{},
    sequence:0
})
export const useResize=()=>{
    return useContext(ResizeableImpl);
}
export interface ResizeFrameProps{
    children:React.ReactNode;
}
export const ResizeContextHolder=({children}:{children:React.ReactNode})=>{
    const [sequence,setSequence]=React.useState(0);
    return <ResizeableImpl.Provider value={{
        triggerResize: ()=>{
            base.log("resize context trigger")
            setSequence((old)=>old + 1);
        },
        sequence:sequence,
    }}>
        {children}
    </ResizeableImpl.Provider>
}
export const ResizeFrame=(props:ResizeFrameProps)=>{
    const frameRef=useRef();
    const resizeFunction=useCallback((src:string='context')=>{
        if (src) base.log("resize triggered from",src,frameRef.current);
        GuiHelpers.resizeElementFont(frameRef.current);
    },[])
    const {sequence} = useResize()
    useEffect(() => {
        resizeFunction(`effect ${sequence}`)
    }, [resizeFunction,sequence]);
    return <div className={'resize'} ref={frameRef}>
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
        for (let k in items){
            if ((items[k]+"").length !== (previous[k]+"").length) return true;
        }
    }catch(e){ //ignore error
    }
    return false;
}
/**
 * return a number that can be used as resizeSequence
 * @param items !!the object must be immutable
 * @param canResize {boolean|Object} - you can simply provide the widget props here
 * @returns {}
 */
export const useStringsChanged=(items:ResizeStrings,canResize:boolean|{mode?:string})=>{
    const previousItemsRef=useRef<ResizeStrings>();
    const resizeContext=useResize()
    let canResizeImpl:boolean=false;
    if (typeof(canResize) === 'object'){
        //we just provided the props here
        canResizeImpl=(canResize.mode === 'gps');
    }
    else{
        canResizeImpl=!!canResize;
    }
    useEffect(()=>{
        if (! canResizeImpl) return;
        const changed=isChanged(previousItemsRef.current,items)
        previousItemsRef.current=items;
        if (changed && resizeContext){
            resizeContext.triggerResize()
        }

    });
}

