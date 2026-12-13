/**
 *###############################################################################
 # Copyright (c) 2012-2025 Andreas Vogel andreas@wellenvogel.net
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

// @ts-ignore
import {Action, createItemActions, FileDialog, ItemActions} from "./FileDialog";
import Helper, {avitem, concatsp, setav} from "../util/helper";
import React, {ReactElement, ReactNode, useCallback, useEffect, useMemo, useRef, useState} from "react";
// @ts-ignore
import {DEFAULT_OVERLAY_CHARTENTRY} from "./EditOverlaysDialog";
import Toast from "./Toast";
import {DBCancel, DialogButtons, DialogFrame, showDialog, showPromiseDialog} from "./OverlayDialog";
import {checkName} from "./ItemNameDialog";
import {EditDialogWithSave, getTemplate} from "./EditDialog";
import Requests from "../util/requests";
import ItemList from "./ItemList";
import UploadHandler from "./UploadHandler";
import Button, {ButtonLongText, buttonVisibleAndDisabled} from "./Button";
import keys from "../util/keys";
import {getItemIconProperties, Item, ItemBaseInfoType, ItemType, listItems} from "../util/itemFunctions";
import {CustomSyntheticEvent, useStateRef, useTimer} from "../util/UiHelper";
import {ListItem, ListMainSlot, ListSlot} from "./ListItems";
import {Icon,iconClasses} from "./Icons";
import {useDialogContext} from "./DialogContext";
import ButtonDefs from "./ButtonDefs";
import {useHistory} from "./HistoryProvider";
import {valueof} from "../api/tshelper";
import {ButtonEvent, ButtonEventHandler} from "./Button.types";
import {IDialogContext} from "./DialogContext.types";

interface SortProps{
    time?:number,
    name?:string
}
const itemSort = (a:SortProps, b:SortProps) => {
    if (a.time !== undefined && b.time !== undefined) {
        return b.time - a.time;
    }
    if (a.name > b.name) return 1;
    if (a.name < b.name) return -1;
    return 0;
};
export const DownloadItemInfoMode={
    NO_INFO:0,
    ICONS:1,
    ALL:2
}

interface DownloadItemProps extends ItemBaseInfoType{
    infoMode:valueof<typeof DownloadItemInfoMode>;
    itemActions:ItemActions;
    className?:string;
    selected?:boolean;
    onClick?:(ev:Event)=>void;
    itemInfoFunction?:(item:ItemBaseInfoType)=>ReactElement;
}

const DownloadItem = (props:DownloadItemProps) => {
    let infoMode=props.infoMode;
    if (infoMode === undefined) infoMode=DownloadItemInfoMode.ALL;
    const actions = props.itemActions;
    const iconProperties=getItemIconProperties(props);
    const Info=props.itemInfoFunction;
    return (
        <ListItem
            className={concatsp(actions.getClassName(props),props.className)}
            selected={props.selected}
            onClick={(ev)=>props.onClick && props.onClick(setav(ev, {action: 'select'}))}
            >
            <ListSlot><Icon {...iconProperties}/></ListSlot>
            <ListMainSlot
                primary={actions.getInfoText(props)}
                secondary={(infoMode === DownloadItemInfoMode.ALL)?
                    actions.getTimeText(props):
                    undefined
                }
            >
                {Info && <Info {...props}/>}
            </ListMainSlot>
            <ListSlot>
                {(infoMode === DownloadItemInfoMode.ALL ||
                        infoMode === DownloadItemInfoMode.ICONS) &&
                    <div className="infoImages">
                        <Icon className={actions.firstIcon(props)}/>
                        <Icon className={actions.canModify(props)?iconClasses.Edit:iconClasses.Empty}/>
                        <Icon className={actions.canView(props)?iconClasses.View:iconClasses.Empty}/>
                    </div>
                }
            </ListSlot>
        </ListItem>
    );
};
export type DownloadItemListProps = {
    type: ItemType;
    selectCallback?:((ev:ButtonEvent)=>boolean)|((ev:ButtonEvent) => Promise<boolean>);
    uploadFile?: File;
    infoMode?: valueof<typeof DownloadItemInfoMode>;
    noExtra?:boolean;
    showCreate?:boolean;
    itemActions?:any;
    autoreload?:number;
    uploadDone?:(done?:boolean|string) => void;
    selectedName?:string;
    immediateSelect?:boolean; //if set and selectedName is set - immediately call the selectCallback if found
    scrollSelected?:number;  //if != 0 scroll selected item, repeat scroll on change
    itemInfoFunction?:(item?:ItemBaseInfoType)=>ReactElement
    className?:string
    triggerCreateSequence?:number; //whenever set to != 0 or changed to !=0 a create dialog is triggered
    sortFunction?:(a:Item,b:Item)=>number;
}

export const DownloadItemList = (
    {type, selectCallback, uploadFile,infoMode,noExtra,showCreate,itemActions,
        autoreload,uploadDone,selectedName,scrollSelected,immediateSelect,itemInfoFunction,className,triggerCreateSequence,
        sortFunction}:DownloadItemListProps) => {
    const [items, setItems] = useState([]);
    const [vselectedName, setVselectedName,vSelectedNameRef] = useStateRef(selectedName);
    const lastSelectedName=useRef(undefined);
    const history = useHistory();
    const dialogContext= useDialogContext();
    const initialSelectedNameRef = useRef((immediateSelect && selectCallback)?selectedName:undefined);
    const readItems = useCallback(async () => {
        const items = await listItems(type);
        setItems(items);
        if (initialSelectedNameRef.current) {
            if (Array.isArray(items)){
                for (const item of items){
                    if (item.name === initialSelectedNameRef.current){
                        initialSelectedNameRef.current=undefined;
                        await selectCallback(setav(new CustomSyntheticEvent('avnav'),
                            {
                                item:item,
                                dialogContext:dialogContext,
                                history:history,
                            }
                        ));
                    }
                }
            }
            initialSelectedNameRef.current=undefined;
        }
    }, [dialogContext, history, selectCallback, type])
    useTimer((seq,handler)=>{
       readItems().then(() => {
           handler.startTimer(seq);
        }, () => {})
    },autoreload,!!autoreload);
    useEffect(() => {
        readItems().then(() => {
        }, (err) => Toast(err));
    }, [type, autoreload, readItems])
    const usedItemActions=useMemo(()=>itemActions || createItemActions(type),[type, itemActions]);
    const item=useCallback((props:ItemBaseInfoType)=>{
        return <DownloadItem {...props} infoMode={infoMode}
                             itemActions={usedItemActions} itemInfoFunction={itemInfoFunction}/>
    },[usedItemActions,infoMode,itemInfoFunction]);
    const createAction=usedItemActions.getCreateAction().copy({
        checkName:(name:string,_itemList:Item[],accessor:(item:ItemBaseInfoType)=>string)=>{
            const rs=usedItemActions.show({name:name,type:type});
            if (rs !== true){
                if (typeof(rs) === 'string'){
                    return {
                        error:rs
                    }
                }
                return {
                    error: 'invalid name for '+type
                }
            }
            if (! name){
                return {
                    error:'must not be empty'
                }
            }
            return checkName(name, items, accessor);
        },
        doneAction:async (_action:Action,name:string,dialogContext?:IDialogContext)=>{
            const template = getTemplate(name);
            if (template) {
                await showPromiseDialog(dialogContext, (dprops) => <EditDialogWithSave
                    {...dprops}
                    type={type}
                    fileName={name}
                    data={template}
                />)
                return readItems();
            } else {
                const data = "";
                try {
                    await Requests.postPlain({
                        command: 'upload',
                        type: type,
                        name: name
                    }, data);
                    return readItems();
                } catch (e) {
                    Toast(e + "");
                    return readItems()
                }
            }
        }
    })
    const uploadAction = usedItemActions.getUploadAction();
    const displayList=[];
    (items||[]).forEach((item) => {
        if (usedItemActions.show(item) === true){
            displayList.push(item);
        }
    });
    if (type === 'chart' && !noExtra) {
        displayList.push(DEFAULT_OVERLAY_CHARTENTRY)
    }
    if (type !== 'plugins') {
        displayList.sort(sortFunction || itemSort);
    }
    if (scrollSelected || vselectedName){
        lastSelectedName.current=vselectedName;
    }
    useEffect(()=>{
        if (selectedName !== vSelectedNameRef.current){
            setVselectedName(selectedName);
        }
    },[selectedName,scrollSelected]);
    useEffect(() => {
        if (triggerCreateSequence){
            createAction.action(dialogContext);
        }
    }, [triggerCreateSequence]);
    return <React.Fragment>
        <ItemList
            keyFunction={(item:ItemBaseInfoType)=>item.name}
            className={Helper.concatsp('DownloadItemList',className)}
            itemClass={item}
            scrollable={true}
            itemList={displayList}
            selectedKey={vselectedName}
            scrollSelected={scrollSelected}
            onItemClick={async (ev:any) => {
                const item = avitem(ev);
                if (scrollSelected) {
                    setVselectedName(item.name);
                }
                setav(ev,{dialogContext:dialogContext});
                if (selectCallback) {
                    if (await selectCallback(ev)) return;
                }
                showDialog(dialogContext, () =>
                    <FileDialog
                        current={item}
                    />, () => {
                    readItems();
                });
            }}
        />
        <UploadHandler
            local={uploadAction.hasLocalAction()}
            type={type}
            doneCallback={async (param) => {
                const rs = await uploadAction.afterUpload();
                const name=uploadAction.nameToServerName(param?.name);
                if (uploadDone) uploadDone(name);
                if (name && scrollSelected) {
                    setVselectedName(name);
                }
                if (rs) return;
                readItems();
            }}
            errorCallback={(err) => {
                if (uploadDone) uploadDone();
                if (err) Toast(err);
                readItems();
            }}
            file={uploadFile}
            checkNameCallback={(file, dialogContext) => uploadAction.checkFile(file, dialogContext)}
        />
        {(type === "user" && showCreate) ?
            <Button
                {...ButtonDefs.CreateFile}
                className="fab"
                onClick={() => {
                    createAction.action(dialogContext);
                }}
                storeKeys={{visible: keys.gui.global.connectedMode}}
            />
            :
            null}
    </React.Fragment>
}

export interface DownloadItemSelectDialogProps{
    type:ItemType,
    className?:string,
    title?:ReactNode,
    selectedName?:string,
    immediateSelect?:boolean,
    resolveFunction:((item:ItemBaseInfoType)=>void)|((item:ItemBaseInfoType)=>Promise<void>)
}

export const DownloadItemSelectDialog = (props:DownloadItemSelectDialogProps)=> {
    const dialogContext = useDialogContext();
    const [hideList,setHideList]=useState(false);
    return <DialogFrame title={props.title || `select ${props.type}`}>

        { ! hideList && <DownloadItemList type={props.type}
                             autoreload={0}
                             noExtra={true}
                             selectedName={props.selectedName}
                             immediateSelect={props.immediateSelect}
                             selectCallback={async (ev: ButtonEvent) => {
                                 const item=avitem(ev);
                                 if (! item) return false;
                                 setHideList(true);
                                 try {
                                     await props.resolveFunction(item);
                                     dialogContext.closeDialog();
                                     return true
                                 }catch(e){
                                     setHideList(false);
                                     throw e;
                                 }
                             }}/> }
        <DialogButtons buttonList={[
            DBCancel()
        ]}/>
    </DialogFrame>
}

interface UploadActionProps {
    onClick: ButtonEventHandler,
    className?: string
    disabled?: boolean
    children?: React.ReactNode
}
const uploadButton={
    ...ButtonDefs.Upload,
    storeKeys: {
        enabled:keys.gui.global.connectedMode,
    },
    updateFunction:(state:any)=>{
        return {
            disabled:!state.enabled
        }
}
}
export const UploadAction = (props: UploadActionProps) => {
    const vd=buttonVisibleAndDisabled(uploadButton);
    return <ListItem className={Helper.concatsp('uploadAction', props.className,vd.disabled?'disabled':undefined)}
                     onClick={(ev:any)=>{
                         if (vd.disabled||props.disabled) return;
                         props.onClick(ev)}
                     }
    >
        <ListMainSlot
            className={vd.disabled?'disabled':''}
        >
            <ButtonLongText {...ButtonDefs.Upload}/>
        </ListMainSlot>
        <ListSlot>
            <Button
                className="smallButton"
                {...uploadButton}
                disabled={props.disabled||vd.disabled}
            />
        </ListSlot>
        {props.children}
    </ListItem>
}