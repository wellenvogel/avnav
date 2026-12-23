/*
 # vim: ts=2 sw=2 et
 ###############################################################################
 # Copyright (c) 2014-2020, Andreas Vogel andreas@wellenvogel.net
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

import base from "../base";
import {CallbackHandler, CbType} from "./callbackhandler.ts";
export interface AndroidEvent{
    event:string,
    id:string|number
}
export type AndroidHandlerType=CbType<AndroidEvent>
class AndroidEventHandler{
    private pubsub=new CallbackHandler<AndroidEvent,string>();
    constructor(){

    }
    subscribe(type:string,callback:(data:AndroidEvent,topic:string)=>void){
        return this.pubsub.register((data)=>callback(data,type),type)
    }
    handleEvent(event:string,id:string|number){
        if (! base.hasWindow())return;
        window.setTimeout(()=> {
            this.pubsub.call({event:event,id:id},(v)=>event ==v)
        },0);
    }
}

export default  new AndroidEventHandler();

/**
 * see android JavaScriptApi
 */
export interface AndroidApi{
    acceptEvent:(key:string,num:number)=>void;
    goBack:()=>void;
    applicationStarted:() => void;
    handleUpload:(url:string,data:string)=>string;
    startFileUpload:(type:string,name:string,overwrite:boolean,id:number)=>boolean;
    getFileName:(id:number)=>string|null;
    copyFile:(id:number)=>boolean;
    getFileSize:(id:number)=>number;
    interruptCopy:(id:number)=>boolean;
    showSettings:()=>void;
    externalLink:(url:string,data:string)=>void;
    getVersion:()=>string|null;
    dimScreen:(percent:number)=>boolean;
    launchBrowser:()=>void;
    getAttachedDevice:()=>string|null;
    dialogClosed:()=>void;
    channelOpen:(url:string)=>void;
    readChannelMessage:(id:number)=>string|null;
    sendChannelMessage:(id:number,msg:string)=>void;
    isChannelOpen:(id:number)=>boolean;
    dataDownload:(dataUrl:string, fileName:string, mimeType:string)=>boolean;
}
declare const window: Window & typeof globalThis & {
    avnavAndroid: AndroidApi;
};
export const getAndroidApi:()=>AndroidApi|undefined=()=> {
    if (! window.avnavAndroid) return undefined;
    return window.avnavAndroid as AndroidApi;
};
