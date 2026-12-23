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

export type CbType<T = null>=(value:T)=>boolean|null|void;
export type CbCondition<CT=null>=(condition:CT)=>boolean
export type CbCleanup= ()=>void
let id=0;
const idGen=()=>{
    id++;
    return id+"";
}
interface CbEntry<T,CT>{
    callback:CbType<T>,
    condition:CT
}
export class CallbackHandler<T=null,CT=null>{
    private callbacks:Record<string,CbEntry<T, CT>> = {}
    clear(){
        this.callbacks={}
    }
    removeById(id:string){
        delete this.callbacks[id];
    }
    removeByCallback(callback:CbType<T>){
        const toRemove:string[]=[]
        for (const idx in this.callbacks){
            if (Object.is(this.callbacks[idx].callback,callback)){
                toRemove.push(idx);
            }
        }
        for (const idx of toRemove){
            delete this.callbacks[idx];
        }
    }
    register(callback:CbType<T>):CbCleanup
    register(callback:CbType<T>,condition:CT):CbCleanup
    register(callback:CbType<T>,condition?:CT):CbCleanup{
        const idx=idGen()
        this.callbacks[idx]={
            callback:callback,
            condition:condition
        }
        return ()=>{
            this.removeById(idx)
        }
    }
    call(value:T,check?:CbCondition<CT>,):boolean{
        let rt=false
        const callbacks:CbType<T>[]=[]
        for (const entry of Object.values(this.callbacks)){
            if (! check || check(entry.condition)){
                callbacks.push(entry.callback)
            }
        }
        callbacks.forEach((cb)=>{
            if (cb(value)) rt=true;
        })
        return rt;
    }
}

/**
 * helper to register multiple callbacks
 * and return a cleanup function that will deregister all
 * @param actions
 */
export function registerMulti(...actions:CbCleanup[]):CbCleanup{
    if (! actions.length) return ()=>{}
    const cleanups:CbCleanup[]=[];
    for (const action of actions){
        cleanups.push(action)
    }
    return ()=>{
        for (const cleanup of cleanups){
            cleanup()
        }
    }
}
export function registerMultiArray(actions:CbCleanup[]):CbCleanup{
    return registerMulti(...actions);
}
