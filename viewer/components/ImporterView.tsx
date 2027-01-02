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
 
import React, {SyntheticEvent, useCallback, useRef, useState} from 'react';
import globalstore from "../util/globalstore";
import keys from "../util/keys";
import {ChildStatus, ChildStatusProps, StatusItem, statusTextToImageUrl} from "./StatusItems";
import {ListItem, ListMainSlot, ListSlot, useDialogContext} from "./exports";
import {DialogButtons, DialogFrame, showDialog} from "./OverlayDialog";
import DB from './DialogButton';
import Requests, {prepareUrl} from "../util/requests";
import Toast from "./Toast";
import DownloadButton from "./DownloadButton";
import LogDialog from "./LogDialog";
import ItemList from "./ItemList";
import {useTimer} from "../util/UiHelper";
import EditHandlerDialog from "../components/EditHandlerDialog";
//import Helper from "../util/helper";
import {iconClasses} from './Icons';
import ButtonDefs from "./ButtonDefs";
import {StatusIcon} from "./Icons";
import {getav} from "../util/helper.ts";

const HANDLER_NAME='AVNImporter';
interface MainStatusProps{
    converter?:ChildStatusProps
    main?:ChildStatusProps;

}
const MainStatus=(props:MainStatusProps)=>{
    const canEdit=globalstore.getData(keys.gui.global.connectedMode);
    const dialogContext=useDialogContext()
    return <ListItem className="status" >
        <StatusItem name={'Converter'}
                    canEdit={true}
                    allowEdit={true}
                    connected={canEdit}
                    showEditDialog={()=>showDialog(
                        dialogContext,
                        ()=><EditHandlerDialog
                            handlerName={HANDLER_NAME}
                            title={"Edit Importer Settings"}
                        />)
                    }
        />
        {props.main && <ChildStatus
            {...props.main}
            name='scanner'
            forceEdit={true}
            sub={false}
            showEditDialog={()=>showDialog(dialogContext,
                ()=><ScannerDialog {...(props.main as ScannerDialogProps)}/>)}
        />}
        {props.converter && <ChildStatus
            {...props.converter}
            connected={true}
            forceEdit={canEdit}
            showEditDialog={()=>showDialog(dialogContext,
            ()=><ConverterDialog {...(props.main as ConverterDialogProps)}/>)}
            sub={false}
        />}
    </ListItem>
}
interface ImporterProps extends ChildStatusProps{
    name:string,
    basename:string,
    realname?:string,
    converter?:string
    className?:string
    selected?:boolean
    onClick?:(ev:SyntheticEvent) => void,
}
const ImporterItem=(props:ImporterProps)=>{
    const canEdit=globalstore.getData(keys.gui.global.connectedMode);
    const dialogContext=useDialogContext();
    const showEditDialog=useCallback(()=> {
                showDialog(dialogContext, () => <ImportStatusDialog
                    {...props}
                />);
    },[]);
    if (!props.name || !props.name.match(/^conv:/)) return null;
    return <ListItem selected={props.selected} className={props.className} onClick={(ev)=> {
        if (props.onClick) props.onClick(ev)
        showEditDialog()
    }}>
        <ListSlot>
            <StatusIcon type={statusTextToImageUrl(props.status)}></StatusIcon>
        </ListSlot>
        <ListMainSlot primary={props.name.replace(/^conv:/,'')}
                      secondary={props.info}
        >
            {props.converter &&
                <div className="itemInfo">
                    <span className="label">converter:</span>
                    <span className="value">{props.converter}</span>
                </div>
            }
            {(props.realname !== undefined) &&
                <div className="itemInfo">
                    <span className="label">linked name:</span>
                    <span className="value">{props.realname}</span>
                </div>

            }
        </ListMainSlot>
        <ListSlot icon={{className:canEdit?iconClasses.Edit:undefined}}></ListSlot>
    </ListItem>
    /*
    <div className={Helper.concatsp("status",props.className,props.selected?'activeEntry':undefined)} >
        <ChildStatus
            showEditDialog={showEditDialog}
            {...props}
            forceEdit={canEdit}
            connected={true}
            id={props.name}
            name={props.name.replace(/^conv:/,'')}
        />
        <div className="itemInfo">{props.basename}</div>
        {props.converter &&
            <div className="itemInfo">
                <span className="label">converter:</span>
                <span className="value">{props.converter}</span>
            </div>
        }
        {(props.realname !== undefined) &&
            <div className="itemInfo">
                <span className="label">linked name:</span>
                <span className="value">{props.realname}</span>
            </div>

        }
    </div>
     */
};

interface ImporterStatusDialogProps{
    name:string;
    status:string;
    info?:string;
    basename:string;
    converter?:string;
    canDownload?:boolean;
    hasLog?:boolean;
}
export const ImportStatusDialog=(props:ImporterStatusDialogProps)=>{
    const dialogContext=useDialogContext();
    const isRunning=props.status === 'NMEA';
    return <DialogFrame className="importStatusDialog" title={props.name}>
        <div className="dialogRow">
            <span className="inputLabel"></span>
            <span className="itemInfo">{props.info}</span>
        </div>
        <div className="dialogRow">
            <span className="inputLabel">file</span>
            <span className="itemInfo">{props.basename}</span>
        </div>
        {props.converter &&
            <div className="dialogRow">
                <span className="inputLabel">converter:</span>
                <span className="itemInfo">{props.converter}</span>
            </div>
        }
        <DialogButtons >
            <DB {...ButtonDefs.DBDelete}
                onClick={() => {
                    Requests.getJson({
                        request:'api',
                        type:'import',
                        command:'delete',
                        name:props.name
                    })
                        .then(()=>{
                            dialogContext.closeDialog()
                        })
                        .catch((e:any)=>Toast("unable to delete "+e,5000));
                }}
                close={false}
            />
            {!isRunning && <DB {...ButtonDefs.DBDisable}
                               onClick={() => {
                                   Requests.getJson({
                                       type:'import',
                                       request:'api',
                                       command:'disable',
                                       name: props.name
                                   })
                                       .then(()=>{
                                           dialogContext.closeDialog()
                                       })
                                       .catch((e:any)=>Toast("unable to disable "+e,5000));
                               }}
                               close={false}
            />}
            {isRunning && <DB {...ButtonDefs.DBStop}
                              onClick={() => {
                                  Requests.getJson({
                                      type:'import',
                                      request:'api',
                                      command:'cancel',
                                      name: props.name
                                  })
                                      .then(()=>{
                                          dialogContext.closeDialog()
                                      })
                                      .catch((e:any)=>Toast("unable to stop "+e,5000));
                              }}
                              close={false}
            />}
            {!isRunning && <DB {...ButtonDefs.DBRestart}
                               onClick={() => {
                                   Requests.getJson({
                                       type:'import',
                                       request:'api',
                                       command:'restart',
                                       name: props.name
                                   })
                                       .then(()=>{
                                           dialogContext.closeDialog()
                                       })
                                       .catch((e:any)=>Toast("unable to restart "+e,5000));
                               }}
                               close={false}
            />}
            {props.canDownload && <DownloadButton
                                                  close={false}
                                                  useDialogButton={true}
                                                  url={prepareUrl({
                                                      type:'import',
                                                      command:'download',
                                                      name: props.name
                                                  })}
            ></DownloadButton>
            }
            {props.hasLog &&
                <DB {...ButtonDefs.DBLog}
                    onClick={() => {
                        const url= prepareUrl({
                            type: 'import',
                            command:'getlog',
                            name:props.name
                        });
                        dialogContext.replaceDialog(()=>{
                            return <LogDialog
                                baseUrl={url}
                                title={props.name}
                            />
                        })
                    }}
                    close={false}
                />
            }
            <DB {...ButtonDefs.DBCancel}/>
        </DialogButtons>
    </DialogFrame>
}

interface ConverterDialogProps {
    status:string;
    info:string;
}

const ConverterDialog=(props:ConverterDialogProps)=>{
    const dialogContext=useDialogContext();
    const isRunning=props.status === 'NMEA';
    return <DialogFrame className="importConverterDialog" title={'Converter'}>
        <div className="dialogRow childStatus">
            <StatusIcon type={statusTextToImageUrl(props.status)}/>
            <span className="itemInfo">{props.info}</span>
        </div>

        <div className="dialogButtons">
            {isRunning && <DB {...ButtonDefs.DBStop}
                              onClick={() => {
                                  Requests.getJson({
                                      type:'import',
                                      request:'api',
                                      command:'cancel'
                                  })
                                      .then(()=>{
                                          dialogContext.closeDialog();
                                      })
                                      .catch((e:any)=>Toast("unable to stop "+e,5000));
                              }}
                              close={false}
            >
            </DB>}
            {isRunning &&
                <DB {...ButtonDefs.DBLog}
                    onClick={() => {
                        const url= prepareUrl({
                            type:'import',
                            command:'getlog',
                            name:'_current'
                        });
                        dialogContext.replaceDialog(()=>{
                            return <LogDialog
                                baseUrl={url}
                                title={"Converter"}
                            />
                        })
                    }}
                    close={false}
                ></DB>
            }
            <DB {...ButtonDefs.DBCancel}/>
        </div>
    </DialogFrame>
}
interface ScannerDialogProps{
    status:string;
    info:string
}
const ScannerDialog=(props:ScannerDialogProps)=>{
    const dialogContext=useDialogContext();
    return <DialogFrame className="importScannerDialog" title={'Scanner'}>
        <div className="dialogRow childStatus">
            <StatusIcon type={statusTextToImageUrl(props.status)}/>
            <span className="itemInfo">{props.info}</span>
        </div>

        <DialogButtons >
            <DB {...ButtonDefs.DBReload}
                onClick={()=>{
                    Requests.getJson({
                        type:'import',
                        request:'api',
                        command:'rescan'
                    })
                        .then(()=>{
                            dialogContext.closeDialog()
                        })
                        .catch((e:any)=>Toast("unable to trigger rescan "+e,5000));
                }}
                close={false}
            />
            <DB {...ButtonDefs.DBCancel}/>
        </DialogButtons>
    </DialogFrame>
}

export interface ImporterViewProps {
    changeActive?:(b:boolean) => void;
    selected?:string;
}

export const ImporterView = (props:ImporterViewProps) => {
    useDialogContext();
    const [items,setItems]=useState([]);
    const [disabled, setDisabled] = useState(true);
    const [selected,setSelected]=useState(props.selected);
    const [mainStatus,setMainStatus]=useState<Record<string,any>>({});
    const [scroll,setScroll]=useState(1);
    const lastActive=useRef(false);
    const handleStatus=(items:any[],error?:boolean)=>{
    const mainStatusr:Record<string,any> = {};
    (items || []).forEach((st) => {
        if (st.name === 'main' || st.name === 'converter') {
            mainStatusr[st.name] = st;
        }
        st.onClick=(ev:SyntheticEvent)=>{
            const av=getav(ev);
            if (av.item?.basename){
                setSelected(av.item.basename)
                setScroll((old)=>old+1)
            }
        }
    })
    setItems(items||[]);
    setMainStatus(mainStatusr);
    setDisabled(error)
    const isActive=!error && !!mainStatusr.main;
    if (isActive !== lastActive.current){
        if (props.changeActive) props.changeActive(isActive);
        lastActive.current=isActive;
    }
}
useTimer((seq,handler) => {
    Requests.getJson({
        request:'api',
        command: 'list',
        type: 'import'
    }).then((json:Record<string,any>) => {
        handleStatus(json.items);
        handler.startTimer(seq);
    })
        .catch(() => {
            handleStatus(undefined,true);
            handler.startTimer(seq)
        })
}, 1000, true);

const isActive=!disabled && !!(mainStatus.main);
return <div className="importerView">
    <MainStatus
        {...mainStatus}
    />
    { !isActive?<div className="importerInfo">Importer inactive</div>:
    <ItemList
        keyFunction={(item)=>item.basename}
        scrollable={true}
        itemList={items}
        selectedKey={selected}
        scrollSelected={scroll}
        itemClass={ImporterItem}
    />
    }
</div>
}
