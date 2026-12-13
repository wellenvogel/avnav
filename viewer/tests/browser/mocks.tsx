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
import {vi} from 'vitest'
import {DialogContext, DialogDisplay} from "@/components/OverlayDialog.tsx";
import {HistoryContext} from "@/components/HistoryProvider.tsx";
import History, {HistoryCallback, HistoryEntry} from '@/util/history.ts'
import {DialogContextImpl} from "@/components/DialogContext.ts";
import {passthrough, RequestHandler} from "msw";
import {http, HttpResponse} from "msw/http";
import {network} from "virtual:msw";
import globalstore from "@/util/globalstore.ts";
import keys, {KeyHelper} from "@/util/keys.ts";
import {DEFAULT_NAVURL} from "@/util/requests.ts";
import {ToastDisplay} from "@/components/Toast.tsx";

export interface TestFrameProps{
    history:History;
    dialogContext: DialogContextImpl;
    children?:React.ReactNode;
}
export const TestFrame=({history,dialogContext,children}:TestFrameProps)=>{
    return <HistoryContext history={history}>
        <ToastDisplay/>
    <DialogContext context={dialogContext} >
    <DialogDisplay/>
        {children}
    </DialogContext>
    </HistoryContext>
}
const DUMMY_PAGE="dummy"
export class TestFrameHolder{
    history:History;
    dialogContext:DialogContextImpl;
    initialPage:string;
    historyCallback:HistoryCallback;
    constructor(initialPage:string=DUMMY_PAGE,contextId:number=1) {
        this.initialPage=initialPage
        this.historyCallback=vi.fn()
        this.history=new History(
            undefined,
            initialPage)
        this.history.setCallback((current,previous)=>this.historyCallback(current,previous))
        this.dialogContext=new DialogContextImpl(contextId)
        this.Render=this.Render.bind(this)
    }
    Render({children}:{children:React.ReactNode}){
        return <TestFrame history={this.history} dialogContext={this.dialogContext}>
            {children}
        </TestFrame>
    }
}
export interface ApiMock{
    parameters: Record<string,any>,
    return: (...args: any[]) => any,
}
const API_BASE="/api"
export function withSearchParams(predicate:(URLSearchParams)=>boolean, resolver) {
    return (args) => {
        const { request } = args
        const url = new URL(request.url)

        if (!predicate(url.searchParams)) {
            return passthrough()
        }

        return resolver(args)
    }
}
export const returnApiOk=<T extends object>(data:T)=>{
    return ()=>HttpResponse.json( {
        status:'OK',
        ...data
    })
}
export const mockApiCalls=(...mocks:ApiMock[]) => {
    const nwmocks:RequestHandler[]=[]
    if (globalstore.getData(keys.gui.global.navUrl) === undefined) {
        const defaultUrl=DEFAULT_NAVURL
        console.log("navUrl not set, setting it to",defaultUrl)
        globalstore.storeData(keys.gui.global.navUrl,defaultUrl)
    }
    for (const mock of mocks) {
        if (! mock.parameters) throw new Error("missing parameters")
        const command=mock.parameters?.command
        if (! command) throw new Error("missing command")
        const atype=mock.parameters?.type
        if (!atype) throw new Error("missing type")
        const url=`${API_BASE}/${atype}/${command}`
        if (Object.keys(mock.parameters).length < 3){
            //only command/type
            nwmocks.push(http.get(url,mock.return))
        }
        else{
            //more parameters
            nwmocks.push(http.get(url,
                withSearchParams(
                    (params:URLSearchParams)=> {
                        for (const k in mock.parameters){
                            if (k == 'type' || k == 'command') continue
                            if (! params.has(k)) return false;
                            if (params.get(k) != mock.parameters[k]) return false;
                        }
                        return true
                    },
                    (mock.return))
                )
            )
        }
    }
    network.use(...nwmocks)
}

export const msg=(message: string,other?:object)=>{
    return {
        message: message,
        ...other
    }
}
 
