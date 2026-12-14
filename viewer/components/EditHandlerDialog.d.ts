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
import React from 'react'
import {IDialogContext} from "./DialogContext.types";

export type DoneFunction=(id:string|number)=>void;
export declare function createAddDialog(
    opt_doneCallback?:DoneFunction,
    dialogCtx?:IDialogContext):void
export declare function createDialog(
    handlerId:string|number,
    opt_child?:string,
    opt_doneCallback?:DoneFunction,
    opt_handlerName?:string):void
export declare function createNewHandlerDialog(
    typeName:string,
    opt_initialParameters?:Record<string,any>,
    opt_doneCallback?:DoneFunction):void
export interface EditHandlerDialogProps{
    title?: string;
    handlerId?: string|number;
    childId?: string;
    handlerName?: string;
    initialValues?: Record<string, any>;
    createdCallback?: (id:string|number) => void;
    addHandler?:boolean
}
export default function EditHandlerDialog(props:EditHandlerDialogProps):React.ReactNode