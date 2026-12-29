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
import globalStore from "../util/globalstore.ts";
import keys from "../util/keys.ts";
import Helper from "../util/helper.ts";

let lastMapClickTime:number=0;
export const allowClickTime=()=>{
    const timeDiff = globalStore.getData(keys.properties.mapClickWorkaroundTime, 300);
    const now=Helper.now();
    if (lastMapClickTime !== undefined){
        const diff=lastMapClickTime+timeDiff-now;
        if (diff <= 0) return;
        return diff;
    }
}

export const isMapDeadTime=()=>{
    const timeDiff = globalStore.getData(keys.properties.mapClickWorkaroundTime, 300);
    if (lastMapClickTime !== undefined) {
        const now = Helper.now();
        if ((now - timeDiff) <= lastMapClickTime) return true;
    }
    return false;
}

export const setMapClick=()=>{
    lastMapClickTime=Helper.now();
}
