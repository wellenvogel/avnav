/**
 *###############################################################################
 # Copyright (c) 2012-2020 Andreas Vogel andreas@wellenvogel.net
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
 ###############################################################################
 */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import Button from "./Button";
import Requests, {prepareUrl} from "../util/requests";
import AndroidEventHandler, {AndroidEvent, AndroidHandlerType} from "../util/androidEventHandler";
import {useDialogContext} from "./DialogContext";
import base from "../base";
// @ts-ignore
import {createItemActions} from './FileDialog';
import {ItemType} from "../util/itemFunctions";
import Toast from "./Toast";
import ButtonDefs from "./ButtonDefs";
import {ButtonEventHandler} from "./Button.types";
import {IDialogContext} from "./DialogContext.types";
import {registerMultiArray} from "../util/callbackhandler.ts";


const MAXUPLOADSIZE=100000;

export const readTextFile=async (file:File) => {
    if (file.size) {
        if (file.size > MAXUPLOADSIZE) {
            return Promise.reject("file is to big, max allowed: " + MAXUPLOADSIZE);
        }
    }
    if (!window.FileReader) {
        return Promise.reject("your browser does not support FileReader, cannot upload");
    }
    return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const content = reader.result;
            if (!content) {
                reject("unable to load file " + file.name);
                return;
            }
            resolve(content);
        };
        reader.onerror = (e) => {
            reject(e);
        }
        reader.readAsText(file);
    });
};
const FI_ID="___uploadInput";
export type UploadEvent=Event & {target:HTMLInputElement}
export const uploadClick=(callback:(e:UploadEvent)=>void,type?:string)=>{
    let fi=document.getElementById(FI_ID);
    if (fi) {
        fi.remove();
    }
    fi = document.createElement('input');
    fi.setAttribute('type', 'file');
    fi.setAttribute('id',FI_ID);
    if (type) {
        fi.setAttribute('accept', type);
    }
    document.body.appendChild(fi);
    fi.addEventListener('change', (e:Event) => {
        callback(e as UploadEvent);
    })
    fi.click();
}
export const extensionListToAccept=(extList?:string[])=>{
    if (! extList) return;
    let rt="";
    for (let ext of extList){
        if (! ext.startsWith('.')){ext="."+ext;}
        if (rt) rt+=","+ext;
        else rt=ext;
    }
    return rt;
}
export interface CheckNameReturn{
    error?:string;
    name?:string;
    options?:Record<string, string>;
    file?:File;
    type?:string;
}
export interface UploadDoneCallbackParam{name:string,data?:any,options?:Record<string, any>}
export interface UploadHandlerProps{
   doneCallback?: (p?:UploadDoneCallbackParam)=>void,
   errorCallback?:(e:any) => void;
   checkNameCallback?:(file:File,dialogContext?:IDialogContext) => (Promise<CheckNameReturn>|CheckNameReturn);
   type:string;
   local?:boolean;
   file?:File
}
export interface UploadProgressProps{
    loaded?:number;
    total?:number;
    userData?:any;
    percentComplete?:number;
    onCancel?: (userData:UploadProgressProps) => void;
    heading?:string|React.ReactElement;
}
export const UploadProgress=(props:UploadProgressProps) => {
    const doneStyle = {
        width: props.percentComplete + "%"
    };
    return <div className="downloadProgress">
        <div className="progressContainer">
            {props.heading && <div className="title">{props.heading}</div>}
            <div className="progressInfo">{(props.loaded || 0) + "/" + (props.total || 0)}</div>
            <div className="progressDisplay">
                <div className="progressDone" style={doneStyle}></div>
            </div>
        </div>
        <Button
            {...ButtonDefs.CancelOperation}
            onClick={() => {
                if (props.onCancel) {
                    props.onCancel(props);
                }
            }}
        />
    </div>
}
interface UploadState{
    xhdr?:Partial<XMLHttpRequest>,
    loaded?:number;
    loadedPercent?:boolean;
    total?:number;
}
const cleanUpload=(old:UploadState):UploadState=>{
    if (old.xhdr){
        base.log("abort upload",old)
        old.xhdr.abort()
    }
    return {}
}
const UploadHandler = (props:UploadHandlerProps) => {
    const dialogContext=useDialogContext();
    const {doneCallback,checkNameCallback,errorCallback,file,local,type}=props;
    //const xhdrRef = useRef<Partial<XMLHttpRequest>>();
    const androidSequence = useRef(0);
    const androidCopyParam=useRef<Record<string, string>>();
    const uploadSequenceRef = useRef(0);
    const [stateHelper, setStateHelper] = useState<UploadState>({});
    const error = useCallback((err:any) => {
        if(errorCallback) errorCallback(err);
        setStateHelper(cleanUpload);
    }, [errorCallback]);

    const uploadServer = useCallback((
        file:File,
        name:string,
        type:string,
        opt_options?:Record<string,any>) => {
        const url = prepareUrl({
            ...opt_options,
            type:type,
            command:'upload',
            name:name
        })
        const currentSequence = uploadSequenceRef.current;
        Requests.uploadFile(url, file, {
            starthandler: (_param:any, xhdr:XMLHttpRequest)=> {
                if (uploadSequenceRef.current !== currentSequence) {
                    if (xhdr) xhdr.abort();
                    return;
                }
                //xhdrRef.current=xhdr;
                setStateHelper({total:0,xhdr:xhdr});
            },
            errorhandler: function (_param:any, err:any) {
                if (uploadSequenceRef.current !== currentSequence) return;
                error(err);
            },
            progresshandler: function (_param:any, ev:ProgressEvent) {
                if (uploadSequenceRef.current !== currentSequence) return;
                if (ev.lengthComputable) {
                    setStateHelper((old)=>{return {...old, total: ev.total, loaded: ev.loaded}})
                }
            },
            okhandler: function () {
                if (uploadSequenceRef.current !== currentSequence) return;
                setStateHelper({});
                if (doneCallback) {
                    doneCallback({
                        name:name
                    });
                }
            }
        });
    }, [doneCallback, error]);
    useEffect(() => {
        base.log("retrigger upload");
        if (! file) {
            window.requestAnimationFrame(() => {
                setStateHelper(cleanUpload);
            })
            return;
        }
        uploadSequenceRef.current = uploadSequenceRef.current+1;
        base.log("start upload",file,uploadSequenceRef.current);
        window.requestAnimationFrame(()=>{
            setStateHelper(cleanUpload);
            if (!file || !type) return;
            const checkName= async (file:File):Promise<CheckNameReturn>=>{
                if (! checkNameCallback){
                    return {
                        name:file.name,
                        file: file
                    }
                }
                const rt=await checkNameCallback(file,dialogContext);
                if (rt && rt.error) return Promise.reject(rt.error);
                return rt;
            }
            checkName(file)
                .then((res) => {
                    if (res) {
                        if (!local) {
                            // @ts-ignore
                            if (window.avnavAndroid) {
                                androidSequence.current = (new Date()).getTime();
                                const overwrite=(res.options||{}).overwrite;
                                // @ts-ignore
                                if (window.avnavAndroid.startFileUpload(res.type || type,res.name,!!overwrite,androidSequence.current)){
                                    const xhdr= {
                                        abort: () => {
                                            // @ts-ignore
                                            window.avnavAndroid.interruptCopy(androidSequence.current);
                                        }
                                    };
                                    androidCopyParam.current = {
                                        name: res.name
                                    }
                                    const copyInfo = {
                                        // @ts-ignore
                                        total: window.avnavAndroid.getFileSize(androidSequence.current),
                                        loaded: 0,
                                        loadedPercent: true
                                    };
                                    setStateHelper((old) => {
                                        return {...old, ...copyInfo,xhdr:xhdr}
                                    });
                                }
                                else{
                                    throw new Error("internal Error: upload not ready on Android")
                                }
                            }
                            else {
                                uploadServer(file, res.name, res.type || type, res.options)
                            }
                        } else {
                            return readTextFile(file)
                                .then((data) => {
                                    if (doneCallback) {
                                        doneCallback({
                                            name: res.name,
                                            data: data,
                                            options: res.options
                                        })
                                    }
                                })
                        }
                    }
                    else{
                        if (doneCallback){
                            doneCallback();
                        }
                    }
                })
                .catch((err) => {
                    error(err);
                });
        })
    },[file, type, local, doneCallback, checkNameCallback, dialogContext, uploadServer, error]);

    const androidEventHandler = (eventData: AndroidEvent) => {
        const {event, id} = eventData;
        if (event === "fileCopyPercent") {
            if (!androidCopyParam.current) return;
            setStateHelper((old) => {
                return {...old, loaded: id as number};
            });
        } else {
            //done, error already reported from java side
            setStateHelper({});
            if (props.doneCallback) props.doneCallback({name: androidCopyParam.current.name});
            androidCopyParam.current = undefined;
        }
    }

    const androidHandlers=useRef<Record<string,AndroidHandlerType>>({
        fileCopyPercent:androidEventHandler,
        fileCopyDone:androidEventHandler,
    });
    useEffect(() => {
        return registerMultiArray(
            Object.entries(androidHandlers.current).map(([key,value])=>AndroidEventHandler.subscribe(key,value))
        )
    }, []);

    if (!stateHelper.xhdr) return null;
    let loaded = stateHelper.loaded;
    let percentComplete = stateHelper.total ? 100 * loaded / stateHelper.total : 0;
    if (stateHelper.loadedPercent) {
        percentComplete = stateHelper.loaded || 0;
        loaded = (stateHelper.loaded * stateHelper.total) / 100;
    }
    return (
        <React.Fragment>
            {loaded !== undefined &&
                <UploadProgress
                    loaded={loaded}
                    total={stateHelper.total}
                    percentComplete={percentComplete}
                    onCancel={() => {
                        setStateHelper(cleanUpload);
                        error("cancelled");
                    }}/>
                }
        </React.Fragment>
    );
}

export interface UploadPropsList{
    type: ItemType,
    uploadFile: File,
    uploadDone: (name?:string) => void
}
export interface UploadPropsHandler{
    type: ItemType,
    file: File,
    doneCallback: (name?:string) => void
}

export const useUploadHelperHandler =(
    type?: ItemType,
    doneCallback?: (name?:string) => void
): [
    UploadPropsHandler,
    ButtonEventHandler,
    (file?: File) => void
] => {
    const actions = createItemActions(type);
    const [uploadFile, setUploadFile] = useState(undefined);
    const clickHandler = async () => {
        const allowed = extensionListToAccept(await actions.getAllowedExtensions());
        uploadClick((ev: UploadEvent) => {
            ev.preventDefault();
            setUploadFile(ev.target.files[0]);
        }, allowed);
    };
        return [
            {
                type: type,
                file: uploadFile,
                doneCallback: (param?:{name?:string}|string) => {
                    setUploadFile(undefined);
                    let name=param;
                    if (name && typeof name === 'object'){
                        name=name.name;
                    }
                    if (doneCallback) doneCallback(name as string);
                }
            },
            clickHandler,
            setUploadFile
        ]
}

export const useUploadHelper=
        (type?: ItemType,
         doneCallback?: (name?:string) => void):
        [UploadPropsList,
        ButtonEventHandler,
        (file?: File) => void] =>{
    const [props,action,setUploadFile]=useUploadHelperHandler(type,doneCallback);
    return [
        {
            type: type,
            uploadFile:props.file,
            uploadDone:props.doneCallback
        },
        action,
        setUploadFile,
    ]

}

export interface UploadHandlerWithActionProps{
    type: ItemType;
    itemAction?:any;
    file:File,
    doneCallback?: (name?:string,rs?:any) => void;
    errorCallback?: (error?:string) => void;
}

export const UploadHandlerWithActions=(props: UploadHandlerWithActionProps) => {
    const itemActions=props.itemAction||createItemActions(props.type);
    if (! itemActions) {
        return null
    }
    const uploadAction=itemActions.getUploadAction();
    return <UploadHandler
        type={props.type}
        doneCallback={async (param) => {
            const rs = await uploadAction.afterUpload();
            if (props.doneCallback) props.doneCallback(param?param.name:undefined,rs);
        }}
        errorCallback={(err) => {
            if (props.doneCallback) props.doneCallback();
            if (err) Toast(err);
        }}
        file={props.file}
        checkNameCallback={(file, dialogContext) => uploadAction.checkFile(file, dialogContext)}

    />
}

export default UploadHandler;

