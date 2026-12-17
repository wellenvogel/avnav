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

import type {ReactNode} from "react";
import {FormatterWithUnits} from "./formatter.ts";

export type Properties =Record<string,any>;
export type ScalarValue =string|number|boolean;
export type Value =ScalarValue|ScalarValue[];
export type ValueContainer =Value|Record<string,string>|FormatterWithUnits;
export type Values =Record<string, ValueContainer>;
export type Condition=Value|((value:ValueContainer,values:Values)=>boolean);
export type Conditions =Record<string,Condition>;
export interface ParameterListItem {
    value:ScalarValue;
    label?:ReactNode;
    l?:ReactNode;
    displayName?:ReactNode;
}
export interface SelectListEntry extends Record<string, any>{
    value:any,
    label?:ReactNode,
    selected?:boolean,
}
export type ListEntry=ScalarValue|ParameterListItem;
