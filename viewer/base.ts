/*
 # vim: ts=2 sw=2 et
 ###############################################################################
 # Copyright (c) 2014, Andreas Vogel andreas@wellenvogel.net
 # parts of software from movable-type
 # http://www.movable-type.co.uk/
 # for their license see the file latlon.js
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
 ###############################################################################
*/

/**
 * the base for our namespace
 * @type {{}}
 */
const hasWindow=()=>typeof window !== 'undefined';



const logOn=()=>{
    if (! hasWindow()) return false;
    // @ts-ignore
    const avnav=window.avnav;
    if (! avnav || ! avnav.debugMode) return false;
    return true;
}
const base= {
    log : (...param: any[]) => {
        if (!logOn()) return;
        try {
            console.log(...param);
        } catch (e) {
        }
    },
    warning: (...param: any[]) => {
        console.warn(...param);
    },
    error:(...param: any[]) => {
        console.error(...param);
    },

    /**
     * inherit (or better: proto delegation)
     * @param child
     * @param parent
     */
    inherits: (child: typeof Object, parent: typeof Object)=> {
        if (parent === undefined) {
            throw ("parent is undefined for inherit to " + child);
        }
        // @ts-ignore
        child.prototype = Object.create(parent.prototype);
        // @ts-ignore
        child.prototype.super_ = parent.prototype;
        // @ts-ignore
        child.prototype.base_ = parent;
    },
    hasWindow:hasWindow
}


export default   base;
