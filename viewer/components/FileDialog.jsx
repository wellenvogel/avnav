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
import React, {useCallback, useEffect, useState} from "react";
import keys from '../util/keys.ts';
import {InputReadOnly, InputSelect, Radio} from "./Inputs";
import DB from "./DialogButton";
import Requests, {prepareUrl} from "../util/requests";
import Toast from "./Toast";
import EditOverlaysDialog, {DEFAULT_OVERLAY_CHARTENTRY} from "./EditOverlaysDialog";
import {
    DBCancel,
    DBOk,
    DialogButtons,
    DialogFrame,
    DialogRow,
    showDialog,
    showPromiseDialog,
    showPromiseDialogTrue
} from "./OverlayDialog";
import layouthandler, {layoutLoader} from "../util/layouthandler";
import NavHandler from "../nav/navdata";
import Helper from '../util/helper';
import UserAppDialog, {
    getAddonsByPluginName,
    getAddonsByUrl,
    selectAddonForEdit,
    selectAddonForPlugin
} from "./UserAppDialog";
import DownloadButton from "./DownloadButton";
import {getTrackInfo, INFO_ROWS as TRACK_INFO_ROWS, TrackConvertDialog} from "./TrackConvertDialog";
import {getRouteInfo, INFO_ROWS as ROUTE_INFO_ROWS} from "./RouteInfoHelper";
import RouteEdit from "../nav/routeeditor";
import mapholder from "../map/mapholder";
import LogDialog from "./LogDialog";
import Formatter from '../util/formatter';
import PropertyHandler from "../util/propertyhandler";
import {ConfirmDialog, InfoItem} from "./BasicDialogs";
import {checkName, ItemNameDialog, safeName} from "./ItemNameDialog";
import {DEFAULT_OVERLAY_CONFIG, removeItemsFromOverlays, renameItemInOverlays} from "../map/overlayconfig";
import {useHistory} from "./HistoryProvider";
import globalStore from '../util/globalstore';
import {readTextFile} from "./UploadHandler";
import routeobjects from "../nav/routeobjects";
import ImportDialog, {checkExt, getAcceptedExtensions, readImportExtensions} from "./ImportDialog";
import PropTypes from "prop-types";
import {BlobReader, ZipReader} from "@zip.js/zip.js";
import {fetchItem, IMAGES, KNOWN_OVERLAY_EXTENSIONS, listItems} from "../util/itemFunctions";
import {EDITABLES, EditDialog, EditDialogWithSaveAndDownload, MAXEDITSIZE, VIEWABLES} from "./EditDialog";
import EditHandlerDialog from "./EditHandlerDialog";
import {statusTextToImageUrl} from "./StatusItems";
import {FileSource, PMTiles, TileType, tileTypeExt} from "pmtiles";
import base from "../base";
import {useDialogContext} from "./DialogContext";
import {CopyAware} from "../util/CopyAware";
import {LoadSettingsDialog} from "./Settings";
import {ViewDialog} from "./ViewDialog";
import ButtonDefs from "./ButtonDefs";
import {StatusIcon,iconClasses} from "./Icons";
import {uploadSettingsData} from "../util/settingshelper";


const RouteHandler=NavHandler.getRoutingHandler();

const getExtensionForView=(item)=>{
    if (item.extension) return item.extension.replace(/^\./,'');
    return Helper.getExt(item.name);
}

const plainNameForCheck=(item)=>{
    if (! item) return;
    return item.name;
}
const scopedNameForCheck=(item)=>{
    if (! item || ! item.name) return;
    if (item.checkPrefix === undefined) return;
    return item.name.substring(item.checkPrefix.length);
}
/**
 * handler for uploads based on file type
 */
class UploadAction extends CopyAware{
    constructor({type,accessor}){
        super();
        this.type=type;
        this.checkAccessor=accessor||((item)=>item.name);
        this.preCheck=undefined; //a function that returns an object with name and potentially error, final
                                 //leaving name unset will cancel
        this.postCheck=undefined;//same as pre check
        this.withDialog=true;
        this.localAction=undefined;//if set you can consume the file. Return undefined
        this.doneAction=undefined; //called when the upload is finished
        this.userData=undefined;
        this.fixedPrefix=false;
        this.checkName=undefined;
    }
    copy(updates){
        const rt=super.copy(updates);
        rt.userData=undefined;
        return rt;
    }

    /**
     * check a file name
     * @param file
     * @param dialogContext
     * @returns {Promise<{proposal: *, error: string}|*>}
     */
    async _check(file,dialogContext){
        const checkRes=(res,completeResult)=>{
            if (! res) {
                delete completeResult.name;
                return true;
            }
            if (res.error){
                throw new Error(rs.error)
            }
            Object.assign(completeResult,res);
            if (! res.name){
                delete completeResult.name;
            }
            if (res.final){
                if (this.userData && completeResult.name){
                    this.userData.name=completeResult.name;
                }
                return true;
            }
            return false;
        }
        let rs={name:file.name};
        this.userData={};
        if (this.preCheck){
            if (checkRes(await this.preCheck(this.userData,file.name,file,dialogContext),rs)) return rs;
        }
        const existing = await listItems(rs.type||this.type);
        const accessor=(data)=>this.checkAccessor(data);
        if (this.withDialog){
            if (checkRes(await uploadCheckNameDialog({
                dialogContext,
                name:rs.name,
                keepExtension: true,
                nameForCheck: accessor,
                itemList:existing,
                checkFirst:true,
                fixedPrefix: this.fixedPrefix,
                nameCheckFunction:this.checkName?(...args)=>this.checkName(...args):checkName
            }),rs)) return rs;
        }
        else {
                const oname=rs.name;
                let crs = checkName(rs.name, existing, accessor);
                if (! crs){
                    crs={name:oname}
                }
                if (checkRes(crs,rs)) return rs;
        }
        if (this.postCheck) {
            if (checkRes(await this.postCheck(this.userData, rs.name, file, dialogContext,existing, accessor),rs)) return rs;
        }
        this.userData.name=rs.name;
        if (this.localAction){
            return await this.localAction(this.userData,rs.name,file)
        }
        return rs;
    }
    /**
     * check a file when being opened by a file input
     * will reject if it does not match
     * @param file
     * @param dialogContext
     * @returns {{}}
     */
    async checkFile(file,dialogContext){
        const nameCheck=await this._check(file,dialogContext);
        if (! nameCheck || ! nameCheck.name){
            return ;
        }
        if (nameCheck.error){
            return Promise.reject(nameCheck.error);
        }
        return {
            ...nameCheck,
            file:file
        }
    }
    hasLocalAction(){
        return !!this.localAction;
    }
    async afterUpload(){
        if (this.doneAction){
            return await this.doneAction(this.userData);
        }
        return false;
    }
    nameToServerNameImpl(name){
        if (! name) return name;
        if (! this.fixedPrefix) return name;
        return this.fixedPrefix+name;
    }
    nameToServerName(name){
        return this.nameToServerNameImpl(name,this.userData)
    }
}

class CreateAction extends CopyAware{
    constructor({type,accessor,fixedExtension}) {
        super();
        this.type=type;
        this.accessor=accessor;
        this.title="Create new "+this.type;
        this.proposal=undefined;
        this.doneAction=undefined;
        this.keepExtension=true;
        this.fixedExtension=fixedExtension;
        this.checkName=undefined;
    }
    async action(dialogContext){
        const accessor=this.accessor?(item)=>this.accessor(item):(item)=>item.name;
        const itemList=await listItems(this.type);
        const fixedExtension=this._fhelper('fixedExtension');
        const lcheckName=this.checkName?(name)=>this.checkName(name,itemList,accessor):checkName(name,itemList,accessor);
        const res=await showPromiseDialog(dialogContext,(dp)=><ItemNameDialog
            {...dp}
            iname={this._fhelper('proposal')||''}
            keepExtension={(!!this._fhelper('keepExtension') && ! this.fixedExtension)}
            checkName={lcheckName}
            fixedExt={fixedExtension}
            title={this._fhelper('title')}
            />
        )
        if (! res || ! res.name) return;
        if (! this.doneAction) return res.name;
        return await this.doneAction(this,res.name,dialogContext);
    }
}
class Action extends CopyAware{
    constructor({iconClass,name,action,visible,close,disabled,fixedExtension,hasScope}) {
        super();
        this.iconClass=iconClass;
        this.action=action;
        this.visible=visible;
        this.name=name;
        this.close=close;
        this.disabled=disabled;
        this.fixedExtension=fixedExtension;
        this.hasScope=hasScope||false;
    }

    /**
     * helper that calls the action function
     * @param ev
     * @param item the item
     * @returns {Promise<void>} resolves to undefined on success
     * @private
     */
    async _ahelper(ev, item,dialogContext,history){
        if (typeof this.action === 'function') {
            let rs = this.action(this,item,dialogContext,history);
            if (rs instanceof Promise) {
                rs=await rs;
            }
            if (rs && dialogContext && Helper.unsetorTrue(this.close)) {
                dialogContext.closeDialog();
            }
            return rs;
        }
    }
    async runAction(item,dialogContext,history){
        return this._ahelper({},item,dialogContext,history);

    }
    isVisible(item){
       return  this._fhelper('visible',item)
    }
    getButton(item){
        if (! this.isVisible(item)) return null;
        return this.getButtonImpl(item);
    }
    getButtonImpl(item){
        return (props)=> {
            const history=useHistory();
            return <DB
            name={this.name}
            visible={ this._fhelper('visible',item)}
            iconClass={this.iconClass}
            onClick={ async (ev, dialogContext) => {
                try {
                    await this._ahelper(ev, item, dialogContext, history);
                }catch (e){
                    if (e) Toast(e+"");
                }
            }}
            close= {false}
            disabled={this._fhelper('disabled',item)}
            />}
    }

}

class DownloadAction extends Action{
    constructor({url,localData,fileName,...values}) {
        super(values);
        this.url=url;
        this.localData=localData;
        this.fileName=fileName;
    }

    getButtonImpl(item) {
        // eslint-disable-next-line react/display-name
        return (props)=>{
            return <DownloadButton
                {...props}
                fileName={this._fhelper('fileName',item)}
                url={this._fhelper('url',item)}
                localData={this.localData}
                useDialogButton={true}
            ></DownloadButton>;
        }
    }
}
//-------------------- action helper ---------------------
const SchemeDialog = ({item, resolveFunction}) => {
    const [scheme, setScheme] = useState(item.scheme);
    return <DialogFrame title={`Change scheme for ${item.displayName}`}>
        {item.originalScheme && <DialogRow className="userAction">
                    <span className="inputLabel">
                        original
                    </span>
            <span className="value">
                        {item.originalScheme}
                    </span>

        </DialogRow>
        }
        <Radio
            label="scheme"
            value={scheme}
            onChange={(v) => {
                setScheme(v)
            }}
            itemList={[{label: "xyz", value: "xyz"}, {label: "tms", value: "tms"}]}
            className="mbtilesType"/>
        <DialogButtons
            buttonList={[
                DBCancel(),
                DBOk(() => {
                    resolveFunction(scheme)
                }, {
                    disabled: scheme === item.scheme
                })
            ]}
        />
    </DialogFrame>
}

const deleteItemQuery=async(item,dialogContext)=>{
    try {
        await showPromiseDialog(dialogContext, (dprops) => <ConfirmDialog
                                                                          {...dprops} text={"delete " + (item.displayName || item.name) + "?"}
        />);
        return true
    }catch (pe) {
        return false;
    }
}
const deleteRequest=async(item)=>{
    return await Requests.getJson({
        type: item.type,
        command:'delete',
        name:item.name
    })
}
const renameRequest=async(item,newName)=>{
    await Requests.getJson({
        type: item.type,
        command:'rename',
        name:item.name,
        newName:newName
    })
    return true;
}
const removeItemFromOverlays=async(item)=>{
    if (! item || ! item.name) return;
    await removeItemsFromOverlays(undefined,[item]);
}

export const deleteItem=async (item,dialogContext,opt_omitQuery)=> {
    if (! opt_omitQuery) {
        if (!await deleteItemQuery(item, dialogContext)) return;
    }
    await deleteRequest(item);
    await removeItemFromOverlays(item);
    return true;
};

export const uploadCheckNameDialog=async ({dialogContext, type,name,keepExtension,nameForCheck,itemList,checkFirst,fixedPrefix, nameCheckFunction})=>{
    if (! itemList){
        if (type) {
            itemList = await listItems(type);
        }
        else{
            itemList=[];
        }
    }
    if (! nameForCheck) nameForCheck=(item)=>item.name;
    if (!nameCheckFunction) nameCheckFunction=checkName;
    if (checkFirst){
        let rf=nameCheckFunction(name); //check for allowed name
        if (rf.error){
            return Promise.reject(rf.error);
        }
        rf=nameCheckFunction(name,itemList,nameForCheck);
        if (! rf.error){
            return {name:name};
        }
    }
    try{
        const res=await showPromiseDialog(dialogContext,(dprops)=><ItemNameDialog
            title={`${name} already exists, select new name`}
            {...dprops}
            iname={name}
            keepExtension={keepExtension}
            fixedPrefix={fixedPrefix}
            checkName={(name)=>{
                const [fn,ext]=Helper.getNameAndExt(name);
                if (! name || (keepExtension && ! fn)){
                    return {
                        error: 'must not be empty',
                        proposal: name
                    }
                }
                return checkName(name,itemList,nameForCheck);
            }}
        />);
        return {name:res.name}
    } catch (e){
        return;
    }
}
/**
 * run a rename dialog
 * @param item
 * @param dialogContext
 * @param hasScope when set it will expect "checkPrefix" being set on the item (throws an error otherwise)
 *                 it will run the dialog only for the part after the checkPrefix and will resolve to
 *                 the new name prepended with checkPrefix
 * @param nameForCheck accessor function for the item list (see checkName)
 *                     if unset scopedNameForCheck/plainNameForCheck will be used
 * @param keepExtension if set an existing extension will be kept (not part of the dialog)
 * @param list the item list for checkName. If unset listItems(item.type) will be used to fill it
 * @param title dialog title
 * @param preCheck if set run this additional name check before the nromal checks. Same return like nameCheck.
 * @return {Promise<*>} resolves to the new name
 */

const renameDialog=async({item,dialogContext,hasScope,nameForCheck,keepExtension,list,title,preCheck})=>{
    let fixedPrefix=undefined;
    let dname=item.name;
    if (hasScope){
        fixedPrefix=item.checkPrefix;
        if (fixedPrefix===undefined) throw new Error("can only rename user items");
        dname=dname.substr(fixedPrefix.length);
    }
    let itemList=list;
    if (! itemList){
        itemList=await listItems(item.type);
    }
    if (! nameForCheck) nameForCheck=hasScope?scopedNameForCheck:plainNameForCheck;
    try{
        const res=await showPromiseDialog(dialogContext,(dprops)=><ItemNameDialog
            title={title||`Rename ${item.displayName||item.name}`}
            {...dprops}
            iname={dname}
            fixedPrefix={fixedPrefix}
            keepExtension={keepExtension}
            checkName={(name)=>{
                if (preCheck){
                    const rs=preCheck(name);
                    if (rs && rs.error) return rs;
                }
                const [fn,ext]=Helper.getNameAndExt(name);
                if (! name || (keepExtension && ! fn)){
                    return {
                        error: 'must not be empty',
                        proposal: dname
                    }
                }
                return checkName(name,itemList,nameForCheck);
            }}
            mandatory={true}
        />);
        return fixedPrefix?fixedPrefix+res.name:res.name;
    } catch (e){
        console.error(e);
        return;
    }
}

const checkForPlugin=async (file)=>{
    const pluginfiles = ['plugin.py', 'plugin.js', 'plugin.css', 'plugin.json'];
    const forbiddenBaseChars = new RegExp('[^0-9a-zA-Z_-]');
    const zipFileReader = new BlobReader(file);
    const zipReader = new ZipReader(zipFileReader);
    let foundName;
    const entries = await zipReader.getEntries()
    let hasFiles = false;
    entries.forEach(entry => {
        if (!entry.filename) {
            throw new Error("invalid entry in zip without filename")
        }
        const parts = entry.filename.split("/");
        if (parts.length < 1) {
            throw new Error( "invalid entry in zip without filename")
        }
        if (!entry.directory && parts.length < 2) {
            throw new Error(`files must be located in a sub directory in the zip: ${entry.filename}`)
        }
        if (!parts[0]){
            throw new Error(`first part in a filename must not be empty: ${entry.filename}`);
        }
        parts.forEach(part => {
            if (part === '') return;
            const sname = safeName(part);
            if (sname !== part || part === '.' || part === '..') {
                throw new Error( `invalid characters in file name ${entry.filename} (${part})`)
            }
        })
        if (foundName) {
            if (parts[0] !== foundName) {
                throw new Error(`all files in zip must be under one sub directory ${foundName} : ${entry.filename}`)
            }
        } else {
            foundName = parts[0];
            if (forbiddenBaseChars.test(foundName)) {
                throw new Error(`the plugin directory contains forbidden characters ${foundName}`)
            }
        }
        if (!entry.directory) {
            if (parts.length === 2 && pluginfiles.indexOf(parts[1]) >= 0) {
                hasFiles = true;
            }
        }
    })
    if (!hasFiles) {
        throw new Error( "no plugin files in zip")
    }
    return foundName;
}
export const standardActions={
    delete: new Action({
            ...ButtonDefs.DBDelete,
            action: async (action,item,dialogContext)=>{
                return await deleteItem(item,dialogContext)
            }
        }),
    /**
     * rename action
     * normally you should override the (async) execute method that will receive
     * (item,newName).
     * The execute method should return true on success.
     * For scoped items the "hasScope" must be set at the action.
     * newName will include the scope in this case.
     * The default execute is to run a serverRequest for rename.
     * You can add a preCheck to the action to do some additional name checks before the normal ones.
     */
    rename: new Action({
        ...ButtonDefs.DBRename,
        action: async (action, item, dialogContext) => {
            let newName = await renameDialog({
                item,
                dialogContext,
                hasScope: action.hasScope,
                keepExtension: action.keepExtension,
                nameForCheck: action.nameForCheck,
                title:action.title,
                preCheck: action.preCheck
            });
            if (!newName) return;
            const rs=await action.execute(item, newName);
            if (rs) {
                await renameItemInOverlays(undefined, item, newName)
            }
            return rs;
        }
    }).copy({
        execute: async (item, newName) => {
            await renameRequest(item, newName);
            return true;
        }
    }),
    copy: new Action({
        ...ButtonDefs.DBCopy,
        action: async (action, item, dialogContext) => {
            let dname=item.name;
            if (action.nameToBaseName){
                dname=action.nameToBaseName(dname);
            }
            const itemList=await listItems(item.type);
            const accessor=action.hasScope?scopedNameForCheck:plainNameForCheck;
            let res= await showPromiseDialog(dialogContext,(dprops)=><ItemNameDialog
                {...dprops}
                iname={dname}
                fixedExtension={action.fixedExtension}
                fixedPrefix={action.fixedPrefix}
                title={"Copy to..."}
                mandatory={true}
                checkName={(name)=>{
                    return checkName(name,itemList,accessor);
                }}
            />);
            if (!res || ! res.name) return;
            const rs=await action.execute(item, res.name);
            return rs;
        }
    }).copy({
        execute: async (item, newName) => {
            const data=await Requests.getHtmlOrText({
                type: item.type,
                command: 'download',
                name: item.name
            });
            await Requests.postPlain({
                type: item.type,
                command: 'upload',
                name: newName,
            },data);
            return true;
        }
    }),
    view: new Action({
        ...ButtonDefs.DBView,
        action: async (action,item,dialogContext,history)=>{
            dialogContext.replaceDialog(()=><ViewDialog
                type={item.type}
                name={item.name}
                ext={action.fixedExtension||getExtensionForView(item)}
            />)
            return false;
        },
        visible: (action,item)=>{
            let ext=action.fixedExtension||getExtensionForView(item);
            return VIEWABLES.indexOf(ext)>=0;
        }
    }),
    download:new DownloadAction({
        ...ButtonDefs.DBDownload,
       visible:  (action,item)=>{
           return item.canDownload
       },
       fileName:(action,item)=>action.downloadName||item.downloadName,
       url:(action,item)=>{
           return prepareUrl({
               type:item.type,
               command:'download',
               name:item.name,
               filename: action.downloadName||item.downloadName||item.name
           })
       }

    }),
    config: new Action({
        ...ButtonDefs.DBConfig,
        action: async (action,item,dialogContext)   =>{
            dialogContext.replaceDialog((props)=> {
                return <EditHandlerDialog
                    {...props}
                    title="Edit Handler"
                    handlerId={item.handlerId}
                    child={item.child}
                />
            },()=>{
                if (action.doneCallback) action.doneCallback(item);
            });
        },
        visible: (action,item)=>{
            return !!item.handlerId && item.canEdit !== false
        }
    }),
    edit: new Action({
        ...ButtonDefs.Edit,
        action: async (action,item,dialogContext,history)=>{
            dialogContext.replaceDialog(()=> {
                return <EditDialogWithSaveAndDownload
                    fullscreen={true}
                    type={item.type}
                    fileName={item.name}
                    showColorDialog={item.type === 'user' && (item.name||'').toLowerCase().endsWith('.css')}
                    resolveFunction={()=>dialogContext.closeDialog()}/>
            })
            return false;
        },
        visible: false,
        close: true
    }),
    overlays: new Action({
        ...ButtonDefs.DBOverlays,
        action: async (action,item,dialogContext,history)=>{
            dialogContext.replaceDialog((props) => {
                return (
                    <AddRemoveOverlayDialog
                        {...props}
                        current={item}
                    />
                )
            });
        },
        visible: false
    })

}


export class ItemActions extends CopyAware {
    constructor(type) {
        super();
        this.type=type;
        this.headline=type
        this.fixedExtension=undefined; //if set we always remove this from names before sending to the server and expect files to have this
        this.allowedExtensions=undefined; //allowed file extensions for upload, cen be left empty if fixed extension is set or if all are allowed
        this.hasScope=false;
        /**
         * if this is set call this function to upload a new item
         * instead of the normal server upload
         * the function must expect name and data and optonally an overwrite flag
         * as parameters and return a promise
         * the resolves true when the upload succeeds
         * @type {undefined}
         */
        this.localUploadFunction=undefined;

        this.build();
        this.postCreate()
    }
    postCreate() {
        this.nameForCheck = this.nameForCheck.bind(this);
        this.prefixForDisplay = this.prefixForDisplay.bind(this);
        this.getExtensionForView = this.getExtensionForView.bind(this);
        if (!this.allowedExtensions) {
            if (this.fixedExtension) {
                this.allowedExtensions = [this.fixedExtension];
            }
        }
    }
    getExtensionForView(item) {
        if (this.fixedExtension) {
            return this.fixedExtension;
        }
        return getExtensionForView(item);
    }
    /**
     * allowed extensions for upload buttons
     * @returns {Promise<*|*[]>}
     */
    async getAllowedExtensions() {
        if (this.fixedExtension) {
            return [this.fixedExtension];
        }
        if (!this.allowedExtensions) {
            return;
        }
        return this.allowedExtensions;
    }
    /**
     * convert an item.name into a base name that can be used
     * to upload a new item
     * this will strip the prefix (and if a fixedExtension is there it will also strip this)
     * @param name
     * @returns {*}
     */
    nameToBaseName(name) {
        if (!name) return name;
        if (this.hasScope) {
            name = name.replace(/^user\./, '').replace(/^system\./, '').replace(/^plugin\.[^.]*[.]*/, '');
        }
        if (this.fixedExtension && Helper.endsWith(name.toLowerCase(), "." + this.fixedExtension)) {
            name = name.substring(0, name.length - this.fixedExtension.length - 1);
        }
        return name;
    }
    /**
     * get a name from a list entry to compare against a local file name
     * @param item an entry from the list
     * @param opt_ext - if true add an fixed extension
     */
    nameForCheck(item, opt_ext) {
        const res = this.hasScope ? scopedNameForCheck(item) : plainNameForCheck(item);
        if (!opt_ext || !res || !this.fixedExtension) return res;
        return res + "." + this.fixedExtension;
    }
    /**
     * get a prefix to be shown in upload/rename dialogs
     * @returns {string|undefined}
     */
    prefixForDisplay() {
        return this.hasScope ? 'user.' : undefined;
    }
    canModify(item) {
        return item.canDelete && (!item.server || this.isConnected());
    }
    canView(item) {
        return false;
    }
    firstIcon(item) {
        return iconClasses.Empty;
    }
    showUpload() {
        return this.isConnected();
    }
    async buildExtendedInfo(item) {
        return {}
    }
    getExtendedInfoRows(item) {
        return [];
    }
    fillActions(item, actions) {
    }
    getCreateAction() {
        return new CreateAction({
            type: this.type,
            accessor: (item) => this.nameForCheck(item),
            fixedExtension: this.fixedExtension
        })
    }
    getUploadAction() {
        let rt = new UploadAction({type: this.type, accessor: (data) => this.nameForCheck(data)});
        if (!this.fixedExtension && (!this.allowedExtensions || this.allowedExtensions.length < 1)) {
            return rt;
        }
        const nameChecker = (userData, name) => {
            const [fn, ext] = Helper.getNameAndExt(name);
            const err = this.checkExtension(ext);
            if (err) throw new Error(err);
            if (this.fixedExtension) {
                return {name: fn};
            }
            return {name: name};
        }
        return rt.copy({
            preCheck: nameChecker,
            fixedPrefix: this.prefixForDisplay(),
        })
    }
    getActionButtons(item) {
        const actions = [];
        this.fillActions(item, actions);
        const rt = [];
        actions.forEach(action => {
            if (action.isVisible(item)) {
                rt.push(action.getButton(item));
            }
        })
        return rt;
    }
    getActions(item, filter) {
        class ActionList {
            constructor(filter) {
                this.filter = filter;
                if (this.filter && !(this.filter instanceof Array)) {
                    this.filter = [this.filter]
                }
                this.items = {}
            }
            push(...items) {
                for (let item of items) {
                    if (!this.filter || this.filter.indexOf(item.name) >= 0) {
                        this.items[item.name] = item;
                    }
                }
            }
        }

        const actions = new ActionList(filter);
        this.fillActions(item, actions);
        return actions.items;
    }
    /**
     * check for allowed extensions, return an error text if not allowed
     * @param ext
     * @param opt_title
     */
    checkExtension(ext, opt_title) {
        if (!ext || !this.allowedExtensions) return;
        if (this.allowedExtensions.indexOf(ext) >= 0) return;
        const title = opt_title ? opt_title + ": " : "";
        return title + `extension ${ext} not allowed, only ` + this.allowedExtensions.join(",");
    }
    isConnected() {
        return globalStore.getData(keys.gui.global.connectedMode);
    }
    canEditOverlays() {
        return globalStore.getData(keys.gui.capabilities.uploadOverlays) && this.isConnected();
    }
    getInfoRows(item) {
        return [
            {label: 'Time', value: 'time', formatter: (v, item) => this.getTimeText(item)},
            {
                label: 'Size', value: 'size', formatter: (v) => {
                    if (v === 0) return undefined;
                    if (v < 10 * 1024) return v;
                    if (v < 10 * 1024 * 1024) return (v / 1024).toFixed(1) + " k";
                    return (v / (1024 * 1024)).toFixed(1) + " M";
                }
            }
        ]
    }
    getTimeText(item) {
        if (item.time !== undefined) {
            return Formatter.formatDateTime(new Date(item.time * 1000));
        }
    }
    getInfoText(item) {
        return item.displayName || item.name
    }
    getClassName(item) {
        return item.isActive ? "activeEntry" : undefined;
    }
    build() {
    }
    /**
     * used in DownloadItemList to decide if the item should be shown
     * intended to be overwritten
     * @param item
     * @return {boolean|string} - to hide return false or an error string
     */
    show(item) {
        return true;
    }
}

let lastChartImportSubDir=undefined;
class ChartItemActions extends ItemActions{
    constructor() {
        super('chart');
    }
    build(){
        this.headline='Charts';
        this.allowedExtensions=['gemf','mbtiles','xml','pmtiles']; //import extensions separately
        this.hasScope=true;

    }

    getClassName(item) {
        const rt=super.getClassName(item);
        if (item.error){
            return Helper.concatsp(rt,'userAction');
        }
        return rt;
    }

    getInfoRows(item) {
        let rows=super.getInfoRows(item);
        if (item.scheme){
            rows=rows.concat([{label:'Scheme',value:'scheme'}] );
        }
        if (item.error){
            rows=rows.concat([{label:'Error',value:'error'}])
        }
        return rows;
    }
    showUpload() {
        return super.showUpload() && globalStore.getData(keys.gui.capabilities.uploadCharts,false);
    }

    firstIcon(item) {
        return Helper.concatsp(iconClasses.Overlays,item.hasOverlay?"withOverlays":"noOverlays")
    }

    fillActions(item,actions) {
        actions.push(new Action({
            ...ButtonDefs.DBOpenChart,
            action: (action,item,dialogContext,history)=>{
                mapholder.setChartEntry(item);
                history.push('navpage');
            },
            visible: item.name !== DEFAULT_OVERLAY_CONFIG,
            disabled: !!item.error
        }))
        actions.push(standardActions.delete.copy({
            visible: this.canModify(item)
        }));
        actions.push(new Action({
            ...ButtonDefs.DBScheme,
            action: async (action,item, dialogContext) => {
                let newScheme;
                try {
                    newScheme = await showPromiseDialog(dialogContext,
                        (dprops) => <SchemeDialog
                            {...dprops}
                            item={item}
                        />);
                } catch (e) {
                    return;
                }
                if (newScheme) {
                    await Requests.getJson({
                        type: item.type,
                        name: item.name,
                        command: 'scheme',
                        newScheme: newScheme
                    })
                    return true;
                }
            },
            visible: this.canModify(item) && item.name && item.name.match(/.*\.mbtiles$/),
            disabled: !! item.error
        }))
        actions.push(standardActions.download.copy({}))
        actions.push(new Action({
            ...ButtonDefs.DBOverlays,
            action: async (action,item, dialogContext) => {
                EditOverlaysDialog.createDialog(item,()=>dialogContext.closeDialog());
            },
            visible: this.canEditOverlays(),
            close: false
        }))
        actions.push(new Action({
            ...ButtonDefs.DBLog,
            action: async (action,item,dialogContext) => {
                dialogContext.replaceDialog((dprops) => {
                    return <LogDialog {...dprops}
                                      baseUrl={prepareUrl({
                                          type:'import',
                                          command:'getlog',
                                          name:item.name
                                      })}
                                      title={'Import Log'}
                    />
                })
            },
            close: false,
            visible:item.hasImportLog
        }))
    }

    async getAllowedExtensions() {
        const rt=(await super.getAllowedExtensions())||[];
        const importExtensions = (await readImportExtensions())||[];
        return rt.concat(getAcceptedExtensions(importExtensions));
    }

    getUploadAction() {
        const action=super.getUploadAction();
        return action.copy({
            preCheck:async (userData, name, file, dialogContext)=>{
                const [fn, ext] = Helper.getNameAndExt(name);
                const err=this.checkExtension(ext);
                if (! err){
                    if (ext === 'pmtiles'){
                        const pm=new PMTiles(new FileSource(file));
                        const header=await pm.getHeader();
                        const allowedTypes=[
                            TileType.Unknown,
                            TileType.Png,
                            TileType.Webp,
                            TileType.Jpeg
                        ]
                        if (allowedTypes.indexOf(header.tileType) < 0){
                            throw new Error(`TileType ${tileTypeExt(header.tileType)} is no known raster tile type`);
                        }
                    }
                    return {name:name}
                }
                const importExtensions=(await readImportExtensions())||[];
                const importConfig=checkExt(ext,importExtensions);
                if (!importConfig.allow){
                    throw new Error(err);
                }
                if (ext === 'zip' && typeof TransformStream !== "undefined"){
                    //check if this is a plugin
                    try{
                        const pluginName=await checkForPlugin(file);
                        const res=await showPromiseDialog(dialogContext,(dprops)=>{
                            return <ConfirmDialog
                                {...dprops}
                                text={`This zip seems to contain the plugin ${pluginName}.\n`+
                                    "To upload plugins change to the plugin tab.\n"+
                                "Ok to upload to chart importer any way"}
                            />}).then(()=>true,()=>false);
                        if (! res) return;
                    }catch (e){
                        base.log("picheck",e);
                    }
                }
                const impres=await showPromiseDialog(dialogContext,
                    (dprops)=> {
                        userData.history=useHistory();
                        return <ImportDialog
                            {...dprops}
                            allowNameChange={true}
                            allowSubDir={importConfig.subdir}
                            name={name}
                            subdir={lastChartImportSubDir}
                        />
                    }
                    )
                if (impres){
                    if (impres.subdir) {
                        lastChartImportSubDir = impres.subdir;
                        impres.options={subdir:impres.subdir};
                        userData.subdir=impres.subdir;
                        delete impres.subdir;
                    }
                    userData.importer=true;
                    impres.final=true;
                }
                return impres;
            },
            doneAction:(userData)=>{
                if (userData.importer && userData.history){
                    userData.history.push('importerpage',{subdir:userData.subdir});
                }
            }
        })
    }
}

class RouteItemActions extends ItemActions{
    constructor() {
        super('route');
    }
    build(){
        this.headline = 'Routes';
        this.fixedExtension='gpx';
        this.hasScope=true;
    }

    getInfoRows(item) {
        return super.getInfoRows(item).concat([
            {label:'Server',value:'server',formatter:(v)=> {
                    if (v === undefined) return undefined;
                    return v+'';
                }},
            {label:'Active',value:'active',formatter:(v)=> {
                if (v === undefined) return undefined;
                return v+'';
                }},
            {label:'Editing',value:'isEditing',formatter:(v)=> {
                    if (v === undefined) return undefined;
                    return v+'';
                }}

        ]);
    }

    showUpload() {
        return true;
    }

    async buildExtendedInfo(item) {
        return getRouteInfo(item);
    }

    getExtendedInfoRows(item) {
        return ROUTE_INFO_ROWS;
    }

    canModify(item) {
        return !item.active && item.canDelete !== false &&
            (!item.server || this.isConnected()) &&
            ! RouteHandler.isActiveRoute(item)
    }

    canView(item) {
        return true;
    }

    firstIcon(item) {
        return item.server ? iconClasses.Server : iconClasses.Empty;
    }
    namePreCheck(name){
        if (! name) {
            const d=new Date();
            const proposal=`route${d.getFullYear()}${d.getMonth()}${d.getDate()}`;
            return {
                error:'must not be empty',
                proposal: proposal
            }
        }
        if (name.endsWith('.'+this.fixedExtension)){
            return {
                error:'must not end with .'+this.fixedExtension,
                proposal: name.substring(0,name.length-this.fixedExtension.length-1),
            }
        }
        if (name.startsWith(routeobjects.LOCAL_PREFIX)){
            return {
                error: 'must not start with '+routeobjects.LOCAL_PREFIX,
                proposal: name.substr(routeobjects.LOCAL_PREFIX.length)
            }
        }
    }
    fillActions(item, actions) {
        const canModify = this.canModify(item);
        actions.push(standardActions.delete.copy({
            visible: canModify,
            action: async (action,item, dialogContext) => {
                if (!await deleteItemQuery(item, dialogContext)) return;
                if (RouteHandler.isActiveRoute(item)) {
                    throw new Error("unable to delete active route")
                }
                await RouteHandler.deleteRoute(item.name);
                await removeItemsFromOverlays(item);
                return true;
            }
        }));
        if (!routeobjects.isServerName(item.name)){
            actions.push(new Action({
                ...ButtonDefs.Upload,
                action: async (action,item,dialogContext,history)=>{
                    const items = await listItems('route');
                    let found=false;
                    const serverName=routeobjects.SERVER_PREFIX+routeobjects.nameToBaseName(item.name);
                    for (let item of items) {
                        if (item.name === serverName){
                            found=true;
                            break;
                        }
                    }
                    let txt=found?
                        "Replace existing server route and delete local?"
                        :
                        "Upload to server and delete local?";
                    const rs=await showPromiseDialog(dialogContext,(dp)=><ConfirmDialog {...dp} text={txt}/>)
                    if (rs) {
                        const route=await RouteHandler.fetchRoute(item.name);
                        route.setName(serverName);
                        await RouteHandler.saveRoute(route,true);
                        await RouteHandler.deleteRoute(item.name);
                        dialogContext.closeDialog();
                    }
                },
                visible: ()=>this.isConnected(),
            }))
        }
        actions.push(standardActions.rename.copy({
            hasScope: this.hasScope,
            visible:canModify,
            execute: async (item,newName) => {
                if (RouteHandler.isActiveRoute(item)) {
                    throw new Error("unable to rename active route")
                }
                const rs= await RouteHandler.renameRoute(item,newName);
                return rs;
            },
            preCheck:(name)=>this.namePreCheck(name),
        }))
        const prfx=this.isConnected()?routeobjects.SERVER_PREFIX:routeobjects.LOCAL_PREFIX;
        actions.push(standardActions.copy.copy({
            visible:true,
            keepExtension:false,
            fixedPrefix: prfx,
            hasScope: true,
            nameToBaseName:(name)=>this.nameToBaseName(name),
            execute: async (item,newName) => {
                const route = await RouteHandler.fetchRoute(item.name)
                route.setName(prfx+newName);
                await RouteHandler.saveRoute(route);
                return true;
            }
        }))
        actions.push(standardActions.view.copy({
            action: async (action,item, dialogContext) => {
                const route = await RouteHandler.fetchRoute(item.name)
                dialogContext.replaceDialog(()=><ViewDialog
                    type={item.type}
                    name={item.name}
                    title={`Route ${item.name}`}
                    ext={this.getExtensionForView()}
                    text={route.toXml()}
                />)
                return false;
            }
        }))
        actions.push(standardActions.edit.copy({
            visible:(canModify || item.active) && mapholder.getCurrentChartEntry() !== undefined,
            action: async (action,item, dialogContext,history) => {
                const route = await RouteHandler.fetchRoute(item.name);
                let editor = new RouteEdit(RouteEdit.MODES.EDIT);
                editor.setNewRoute(route, 0);
                history.push('editroutepage', {center: true});
                return true;
            }
        }))
        //for the download action we currently rely on the server routes
        //being without any name prefix - so we can provide them "as is"
        actions.push(standardActions.download.copy({
            localData: item.server?undefined:
                async ()=>{
                    const route=await RouteHandler.fetchRoute(item.name)
                    if (! route) throw new Error("unable to get route")
                    route.setName(this.nameToBaseName(route.name));
                    return route.toXml();
                },
            downloadName: this.nameToBaseName(item.name)+'.'+this.fixedExtension,
        }))
        actions.push(standardActions.overlays.copy({
            visible: this.canEditOverlays()
        }))
    }

    getUploadAction() {
        let action=super.getUploadAction();
        return action.copy({
            preCheck: async (userData, name, file)=>{
                const [fn, ext] = Helper.getNameAndExt(name);
                if (ext !== this.fixedExtension) throw new Error(`only ${this.fixedExtension} for routes`);
                const data=await readTextFile(file);
                userData.nroute=new routeobjects.Route();
                userData.nroute.fromXml(data);
                if (!userData.nroute.name) {
                    userData.nroute.name = fn;
                }
                return {
                    name:userData.nroute.name
                }
            },
            withDialog: true,
            localAction: async (userData,name,file)=>{
                if (!userData.nroute) throw new Error("no route after upload");
                //when we are in disconnected mode we store the route locally
                userData.nroute.setName(this.isConnected()?name:routeobjects.LOCAL_PREFIX+name);
                await RouteHandler.saveRoute(userData.nroute);
                return {
                    name:userData.nroute.name,
                }
            },
            checkName:(name,itemList,accessor)=>{
                const pr=this.namePreCheck(name);
                if (pr && pr.error) return pr;
                return checkName(name,itemList,accessor);
            }
        })
    }

    nameToBaseName(name) {
        if (this.fixedExtension && Helper.endsWith(name.toLowerCase(),"."+this.fixedExtension)){
            name=name.substring(0,name.length-this.fixedExtension.length-1);
        }
        return routeobjects.nameToBaseName(name);
    }

    getCreateAction() {
        return super.getCreateAction().copy({
            doneAction:(action,name)=>{
                const routeName=this.isConnected()?name:routeobjects.LOCAL_PREFIX+name;
                return new routeobjects.Route(routeName);
            },
            checkName:(name,accessor,itemList)=>{
                const pr=this.namePreCheck(name);
                if (pr && pr.error) return pr;
                return checkName(name,itemList,accessor);
            }
        });
    }
}

class TrackItemActions extends ItemActions{
    constructor() {
        super('track');
    }


    showUpload() {
        return super.showUpload() && globalStore.getData(keys.gui.capabilities.uploadTracks,false);
    }

    async buildExtendedInfo(item) {
        return getTrackInfo(item)
    }

    getExtendedInfoRows(item) {
        return TRACK_INFO_ROWS;
    }

    canModify(item) {
        return this.isConnected();
    }

    canView(item) {
        return Helper.getExt(item.name) === 'gpx';
    }

    fillActions(item, actions) {
        actions.push(standardActions.delete.copy({
            visible:this.isConnected(),
            action: async (action,info,dialogContext)=> {
                if (await deleteItem(info,dialogContext)){
                    NavHandler.resetTrack();
                    return true;
                }
            }
        }));
        actions.push(standardActions.rename.copy({
            visible:this.isConnected(),
        }))
        actions.push(standardActions.copy.copy({
            visible:this.isConnected() && item.size !== undefined && item.size < MAXEDITSIZE,
            keepExtension:true,
        }))
        if (item.name) {
            const ext=Helper.getExt(item.name);
            if ( ext === 'gpx') {
                actions.push(standardActions.view.copy({
                    visible: true,
                }))
            }
            else if (item.name.toLowerCase().endsWith('.nmea') || item.name.toLowerCase().endsWith('.nmea.gz')) {
                actions.push(standardActions.view.copy({
                    visible: true,
                    action: async (action, item, dialogContext, history) => {
                        dialogContext.replaceDialog(() => <LogDialog
                            baseUrl={
                                prepareUrl({
                                    type: 'track',
                                    command: 'download',
                                    name: item.name
                                })
                            }
                            title={item.name}
                            dlname={item.downloadName||item.name}
                            autoreload={ext === 'nmea'}
                        />);
                    }
                }))
            }
        }
        actions.push(standardActions.download.copy({}))
        actions.push(standardActions.overlays.copy({
            visible:this.canEditOverlays() && KNOWN_OVERLAY_EXTENSIONS.indexOf(Helper.getExt(item.name))>=0,
        }))
        actions.push(new Action({
            ...ButtonDefs.ToRoute,
            action:(action,info,dialogContext)=>{
                dialogContext.replaceDialog(()=><TrackConvertDialog name={item.name}/>);
            },
            visible: Helper.getExt(item.name)==='gpx'
        }))

    }
    build() {
        this.allowedExtensions=['gpx'];
        this.headline='Tracks';
    }

}
class LayoutItemActions extends ItemActions{
    constructor() {
        super('layout');
    }


    canModify(item) {
        return super.canModify(item) && ! item.active;
    }

    canView(item) {
        return true;
    }
    namePreCheck(name){
        if (! name) {
            const d=new Date();
            const proposal=`layout${d.getFullYear()}${d.getMonth()}${d.getDate()}`;
            return {
                error:'must not be empty',
                proposal: proposal
            }
        }
        if (name.endsWith('.'+this.fixedExtension)){
            return {
                error:'must not end with .'+this.fixedExtension,
                proposal: name.substring(0,name.length-this.fixedExtension.length-1),
            }
        }
        const up=layoutLoader.getUserPrefix();
        if (name.startsWith(up)){
            return {
                error: 'must not start with '+up,
                proposal: name.substr(up.length)
            }
        }
    }
    fillActions(item, actions) {
        actions.push(standardActions.delete.copy({
            visible: this.canModify(item) ,
            action:async (action,item,dialogContext)=>{
                if (! await deleteItemQuery(item,dialogContext))return;
                await layoutLoader.deleteLayout(item.name)
                await removeItemsFromOverlays(item);
                return true;
            }
        }))
        actions.push(standardActions.rename.copy({
            visible:this.canModify(item),
            keepExtension:false,
            hasScope: true,
            execute: async (item,newName)=>{
                await layoutLoader.renameLayout(item.name,newName);
                return true;
            },
            preCheck:(name)=>this.namePreCheck(name)

        }))
        actions.push(standardActions.copy.copy({
            visible:this.isConnected(),
            keepExtension:false,
            hasScope: true,
            fixedPrefix: layoutLoader.getUserPrefix(),
            execute: async (item,newName)=>{
                const layout=await layoutLoader.loadLayout(item.name);
                await layoutLoader.uploadLayout(newName,layout);
                return true;
            },
            nameToBaseName:(name)=>this.nameToBaseName(name)
        }))
        actions.push(standardActions.view.copy({
            action: async (action,item,dialogContext,history) => {
                const layout = await layoutLoader.loadLayout(item.name);
                dialogContext.replaceDialog(()=><ViewDialog
                    name={item.name}
                    type={item.type}
                    title={ `Layout ${item.displayName||item.name}` }
                    ext={this.getExtensionForView()}
                    text={JSON.stringify(layout,undefined, 2)}
                />);
                return false;
            },
            fixedExtension:this.fixedExtension
        }))
        actions.push(standardActions.edit.copy({
            visible: this.isConnected() && item.size !== undefined && item.size < MAXEDITSIZE && item.canDelete,
            action: async (action,item, dialogContext,history) => {
                const save=async (data)=>{
                    return  await layoutLoader.uploadLayout(item.name, data, true, true)
                }
                const data=await fetchItem(item);
                const res=await showPromiseDialog(dialogContext,(dp)=><EditDialog
                    {...dp}
                    data={data}
                    title={item.displayName||item.name}
                    language={'json'}
                    saveFunction={save}
                    fileName={item.downloadName}
                />);
                if (res) await save(res);
                dialogContext.closeDialog();
            },
            label: 'Raw'
        }))
        actions.push(standardActions.download.copy({
            localData: ()=>fetchItem(item)
        }))
        const loadAndActivate=async (item)=>{
            const layout=await layoutLoader.loadLayout(item.name);
            layouthandler.setLayoutAndName(layout,item.name,true);
        }
        actions.push(new Action({
            ...ButtonDefs.DBActivate,
            visible:true,
            action:async (action,item,dialogContext)=>{
                await loadAndActivate(item);
                dialogContext.closeDialog();
            }
        }))
        actions.push(new Action({
            ...ButtonDefs.DBEditLayout,
            visible:this.isConnected() && item.name && item.name.startsWith(layoutLoader.getUserPrefix()),
            action:async (action,item,dialogContext)=>{
                const res=await showPromiseDialog(dialogContext,(dp)=><ConfirmDialog
                    {...dp}
                    text={"start layout editor for "+item.name+"?"}
                />);
                if (! res) return;
                await loadAndActivate(item);
                layouthandler.startEditing(item.name);
                dialogContext.closeDialog();
            }
        }))
    }

    build() {
        this.headline='Layouts';
        this.hasScope=true;
        this.fixedExtension='json';
    }
    showUpload() {
        return super.showUpload() && globalStore.getData(keys.gui.capabilities.uploadLayout,false);
    }

    getUploadAction() {
        return super.getUploadAction().copy({
            localAction: async (userData,name,file)=>{
                const data=await readTextFile(file);
                await layoutLoader.uploadLayout(name,data);
            }
        });
    }
}

class SettingsItemActions extends ItemActions{
    constructor() {
        super('settings');
    }

    canModify(item) {
        return this.isConnected() && item.canDelete !== false && !item.active;
    }

    canView(item) {
        return true;
    }

    fillActions(item, actions) {
        const canModify= this.isConnected() && item.canDelete !== false && !item.active;
        actions.push(standardActions.delete.copy({
            visible: canModify,
        }));
        actions.push(standardActions.rename.copy({
            visible:canModify,
            keepExtension:false,
            hasScope: true
        }))
        actions.push(standardActions.copy.copy({
            visible:this.isConnected(),
            keepExtension:false,
            fixedPrefix: 'user.',
            hasScope: true,
            nameToBaseName:(name)=>this.nameToBaseName(name)
        }))
        actions.push(new Action({
            ...ButtonDefs.DBActivate,
            visible:true
        }).copy({
            action: async (action,item, dialogContext)=>{
                await showDialog(dialogContext,()=><LoadSettingsDialog
                    tryName={item.name}
                />,()=>dialogContext.closeDialog())

            }
        }))
        actions.push(standardActions.view.copy({}))
        actions.push(standardActions.edit.copy({
            visible: canModify && item.size !== undefined && item.size < MAXEDITSIZE,
            action: async (action,item, dialogContext,history) => {
                const save=async (data)=>{
                    await PropertyHandler.verifySettingsData(data, true,true)
                    await Requests.postPlain({
                        command:'upload',
                        type:'settings',
                        overwrite:true,
                        completeName:true,
                        name:item.name
                    },data)
                }
                const data=await fetchItem(item);
                const res=await showPromiseDialog(dialogContext,(dp)=><EditDialog
                    {...dp}
                    data={data}
                    title={"Settings: "+(item.displayName||item.name)}
                    language={'json'}
                    saveFunction={save}
                    fileName={item.downloadName}
                />);
                if (res) await save(res);
                dialogContext.closeDialog();
            }
        }))
        actions.push(standardActions.download.copy({}))
    }

    build() {
        this.headline='Settings';
        this.hasScope=true;
        this.fixedExtension='json';
    }
    showUpload() {
        return super.showUpload() && globalStore.getData(keys.gui.capabilities.uploadSettings,false);
    }

    getUploadAction() {
        return super.getUploadAction().copy({
            localAction: async (userData,name,file)=>{
                const data=await readTextFile(file);
                const verified=await PropertyHandler.verifySettingsData(data, true,true)
                await uploadSettingsData(name,verified.data,false,false);
            }
        });
    }
}
class UserItemActions extends ItemActions{
    constructor() {
        super('user');
    }

    showUpload() {
        return super.showUpload() && globalStore.getData(keys.gui.capabilities.uploadUser,false);
    }
    canView(item) {
        return standardActions.view.isVisible(item);
    }
    fillActions(item, actions) {
        const canModify= this.canModify(item);
        actions.push(new Action({
            ...ButtonDefs.DBDelete,
            action: async (action,item,dialogContext)=>{
                if (item.url && Helper.getExt(item.name)==='html'){
                    const usingAddons=getAddonsByUrl(item.url);
                    if (usingAddons && usingAddons.length > 0){
                        const rs= await showPromiseDialogTrue(dialogContext,(dp)=><ConfirmDialog
                            {...dp}
                            title={'Delete used?'}
                            text={`The file ${item.name} is used by ${usingAddons.length} user app(s). Delete any way?`}
                        />)
                        if (! rs) return;
                        return await deleteItem(item,dialogContext,true);
                    }
                }
                return await deleteItem(item,dialogContext)
            },
            visible:canModify,
        }),)
        actions.push(standardActions.rename.copy({
            visible:canModify,
        }))
        actions.push(standardActions.copy.copy({
            visible:this.isConnected() && item.size !== undefined && item.size < MAXEDITSIZE,
            keepExtension:true,
        }))
        actions.push(standardActions.view.copy({}))
        actions.push(standardActions.edit.copy({
            visible: canModify && item.size !== undefined && item.size < MAXEDITSIZE
                &&
                EDITABLES.indexOf(Helper.getExt(item.name)) >= 0
        }))
        actions.push(standardActions.download.copy({}))
        actions.push(new Action({
            ...ButtonDefs.DBUserApp,
            action: async (action,item,dialogContext,history)=>{
                try {
                    const res = await selectAddonForEdit(dialogContext, item.url);
                    dialogContext.replaceDialog(() =>
                        <UserAppDialog addon={res} resolveFunction={() => {
                        }}/>)
                }catch (e){ /* empty */ }
            },
            visible:this.isConnected() && Helper.getExt(item.name)==='html'
        }))
    }

    build() {
        this.headline='User';
    }


    getCreateAction() {
        return super.getCreateAction().copy({
            title:'Create new user file'
        });
    }
}
class ImageItemActions extends ItemActions{
    constructor() {
        super('images');
    }
    canView(item) {
        return standardActions.view.isVisible(item);
    }
    fillActions(item, actions) {
        let canModify=this.canModify(item);
        actions.push(standardActions.delete.copy({
            visible: canModify,
        }))
        actions.push(standardActions.rename.copy({
            visible:canModify,
            keepExtension:true,
        }))
        actions.push(standardActions.view.copy({}))
        actions.push(standardActions.download.copy({}))
    }

    build() {
       this.headline = 'Images';
       this.allowedExtensions = IMAGES;
    }
}

class OverlayItemActions extends ItemActions{
    constructor() {
        super('overlay');
    }
    canView(item) {
        return standardActions.view.isVisible(item);
    }
    fillActions(item, actions) {
        let canModify=this.canModify(item);
        actions.push(standardActions.delete.copy({
            visible: canModify,
        }))
        actions.push(standardActions.rename.copy({
            visible:canModify,
            keepExtension:false,
        }))
        actions.push(standardActions.view.copy({}))
        actions.push(standardActions.edit.copy({
            visible: item.size !== undefined && item.size < MAXEDITSIZE &&
                EDITABLES.indexOf(Helper.getExt(item.name)) >= 0
                && canModify
        }))
        actions.push(standardActions.download.copy({}))
        actions.push(standardActions.overlays.copy({
            visible:this.canEditOverlays() && KNOWN_OVERLAY_EXTENSIONS.indexOf(Helper.getExt(item.name))>=0,
        }))
    }

    build() {
       this.headline = 'Overlays';
    }
    showUpload() {
        return super.showUpload() && globalStore.getData(keys.gui.capabilities.uploadOverlays, false);
    }

}
class PluginItemActions extends ItemActions{
    constructor() {
        super('plugins');
    }

    showUpload() {
        return super.showUpload() && globalStore.getData(keys.gui.capabilities.uploadPlugins, false);
    }


    canModify(item) {
        return item.canDelete &&  this.isConnected();
    }

    fillActions(item, actions) {
        actions.push(standardActions.delete.copy({
            visible: this.canModify(item),
        }))
        actions.push(standardActions.download.copy({}))
        actions.push(standardActions.config.copy({
            visible:this.isConnected(),
        }))
        actions.push(new Action({
            ...ButtonDefs.DBUserApp,
            action: async (action,item,dialogContext,history)=>{
                try {
                    selectAddonForPlugin(dialogContext,history, item.name);
                }catch (e){ /* empty */ }
            },
            visible:this.isConnected() && getAddonsByPluginName(item.name).length > 0
        }))
    }

    build() {
        this.headline='Plugins';
        this.hasScope=true;
        this.allowedExtensions=['zip'];
    }

    prefixForDisplay() {
        return 'user-';
    }

    getUploadAction() {
        return super.getUploadAction().copy({
            preCheck: async (userData, name, file, dialogContext)=> {
                const [fn, ext] = Helper.getNameAndExt(name);
                const accessor = (data) => this.nameForCheck(data);
                if (ext !== 'zip') throw new Error("only zip files for plugins");
                const existingItems = await listItems(this.type);
                const check = async (foundName) => {
                    let existing = checkName(foundName);
                    if (existing && existing.error) {
                        throw new Error(`the found plugin ${foundName} has an invalid name: ${existing.error}`);
                    }
                    existing = checkName(foundName, existingItems, accessor);
                    if (existing && existing.error) {
                        const res = await showPromiseDialog(dialogContext, (dprops) => <ConfirmDialog
                            {...dprops}
                            title={`plugin ${foundName} already exists`}
                            text={'Update the existing plugin?'}
                        />);
                        if (res) {
                            return {
                                name: foundName,
                                final: true,
                                options: {overwrite: true}
                            }
                        }
                        return;
                    }
                    return {name: foundName,final:true};
                }
                if (typeof TransformStream == "undefined") {
                    const foundName = fn;
                    const res = await showPromiseDialog(dialogContext, (dprops) => <ConfirmDialog
                        {...dprops}
                        title={"Old browser"}
                        text={"Your browser seems to be too old to check the zip file.\n" +
                            "If the plugin directory is equal to the name of the zip we can import any way.\n" +
                            "Try the import?"
                        }
                        className={'pre'}
                    />)
                    if (res) {
                        return check(foundName);
                    }
                    return;
                }
                const foundName=await checkForPlugin(file);
                return check(foundName);
            }
        })
    }
    async buildExtendedInfo(item) {
        const fileList=await Requests.getJson({
            type:'plugins',
            command:'pluginInfo',
            name:item.name
        }).then((json)=>json.data)
        const rt={
            active: item.active
        };
        let status;
        if (item.handlerId) {
            status = await Requests.getJson({
                type: 'config',
                command: 'status',
                handlerId: item.handlerId
            }).then((json) => json.handler);
        }
        let cfgUrl;
        for (let pi of fileList) {
            if (pi.name === item.name){
                let files="";
                const flist=["js","mjs","css","cfg","python"];
                for (let ft of flist){
                    if (pi[ft] !== undefined) {
                        if (files) files+=", "+ft;
                        else files=ft;
                        if (ft === 'cfg'){
                            cfgUrl=pi[ft].url;
                        }
                    }
                }
                rt.files=files;
            }
        }
        if (cfgUrl){
            const config=await Requests.getJson(cfgUrl,{useNavUrl:false,checkOk:false,noCache:false});
            if (config){
                rt.version=config.version;
                rt.description=config.description;
            }
        }
        if (status && status.info && (status.info.items instanceof Array)){
            for (let sti of status.info.items) {
                if (sti.name === item.name){
                    rt.status=sti.status;
                    rt.info=sti.info;
                }
            }
        }
        return rt;
    }

    getExtendedInfoRows() {
        return [
            {label:'version',value:'version'},
            {label:'active',value:'active',formatter:(v)=>v?"true":"false"},
            {label:'parts',value:'files'},
            {label:'status',value:'status',formatter:(v)=>{
                    return <StatusIcon type={statusTextToImageUrl(v)}/>
                }},
            {label:'info',value:'info'},
            {label:'description',value:'description'},
        ]
    }
}
const ITEM_TYPE_ACTIONS={
    chart: new ChartItemActions(),
    route: new RouteItemActions(),
    track: new TrackItemActions(),
    layout: new LayoutItemActions(),
    settings: new SettingsItemActions(),
    user: new UserItemActions(),
    images: new ImageItemActions(),
    overlay: new OverlayItemActions(),
    plugins: new PluginItemActions(),
}

export const createItemActions=(type)=>{
    if (type instanceof Object) {
        type=type.type
    }
    if (type){
        const rt=ITEM_TYPE_ACTIONS[type];
        if (rt) return rt;
    }
    return new ItemActions(type||'dummy');
}

const ALLCHARTS={label:'AllCharts',value: ''};
const AddRemoveOverlayDialog = (props) => {
    const dialogContext=useDialogContext();
    const [chartList, setChartList] = useState([DEFAULT_OVERLAY_CHARTENTRY]);
    const [chart, setChart] = useState(DEFAULT_OVERLAY_CHARTENTRY.name);
    const [action, setAction] = useState('add');
    const [, setChanged] = useState(false);
    const [running,setRunning] = useState(false);
    let titles = {add: "Add to Charts", remove: "Remove from Charts"}
    useEffect(() => {
        listItems('chart')
            .then((data) => {
                setChartList(
                    chartList.concat(data)
                )
            })
            .catch((error) => Toast("unable to read chart list: " + error));

    }, []);
    const findChart = useCallback((chartKey) => {
        for (let i = 0; i < chartList.length; i++) {
            if (chartList[i].name === chartKey) return chartList[i];
        }
    }, [chartList]);
    const execute = useCallback(async () => {
        if (action === 'add') {
            let chartInfo = findChart(chart);
            if (!chartInfo) return;
            dialogContext.closeDialog();
            EditOverlaysDialog.createDialog(chartInfo,
                undefined,
                props.current
            );
            return;
        }
        if (action === "remove") {
            setRunning(true);
            try {
                const result = await removeItemsFromOverlays(undefined, [props.current]);
                if (result.status !== 'OK') {
                    throw new Error(result.status);
                }
                Toast(result.info);
                dialogContext.closeDialog();
            } catch (error) {
                setRunning(false);
                Toast("Error:" + error);
            }
        }
    }, [action,chart]);
    const getChartSelectionList = useCallback(() => {
        if (action === 'remove'){
            return [ALLCHARTS]
        }
        let rt = [];
        chartList.forEach((chart) => {
            if (!chart.name) return;
            rt.push({label: chart.displayName||chart.name, value: chart.name});
        })
        return rt;
    }, [action, chartList]);
    const getCurrentChartValue = useCallback(() => {
        const chartForDisplay=findChart(chart) || {};
        return (
            {
                label: chartForDisplay.displayName||chartForDisplay.name,
                value: chart
            })
    }, [action, chart]);
    return (
        <DialogFrame className="AddRemoveOverlayDialog" title={"On Charts"}>
            {running && <DialogRow><span className={"spinner"}/></DialogRow>}
            <DialogRow>
                <span className="itemInfo">{props.current.name}</span>
            </DialogRow>
            <Radio
                dialogRow={true}
                label={"Action"}
                value={action}
                onChange={(v) => {
                    setChanged(true);
                    setAction(v);
                }}
                itemList={[{label: titles.add, value: "add"}, {label: titles.remove, value: "remove"}]}
            />
            {action === 'add'?
            <InputSelect
                dialogRow={true}
                label="Chart"
                value={getCurrentChartValue()}
                onChange={(v) => {
                    setChanged(true);
                    setChart(v);
                }}
                changeOnlyValue={true}
                itemList={getChartSelectionList()}
            />:
                <InputReadOnly
                    dialogRow={true}
                    label="Chart"
                    value={ALLCHARTS.label}
                />}
            <DialogButtons>
                <DB {...ButtonDefs.DBCancel}
                    disabled={running}
                />
                <DB {...ButtonDefs.DBOk}
                    onClick={() => {
                        execute();
                    }}
                    close={false}
                    disabled={running}
                />
            </DialogButtons>
        </DialogFrame>
    )
}
AddRemoveOverlayDialog.propTypes = {
    current: PropTypes.object.isRequired,
}
const infoRowDisplay=(row,data)=>{
    let v=data[row.value];
    if (v === undefined) return null;
    if (row.formatter) v=row.formatter(v,data);
    if (v === undefined) return null;
    return <InfoItem label={row.label} value={v}/>
}
export const FileDialog = (props) => {
    const allowed=createItemActions(props.current.type);
    const [extendedInfo, setExtendedInfo] = useState({});
    useEffect(() => {
        allowed.buildExtendedInfo(props.current)
        .then(
                (info)=>setExtendedInfo(info),
                ()=>{}
            );
    }, [props.current.type]);

    let extendedInfoRows = allowed.getExtendedInfoRows(props.current);
    const dialogButtons=allowed.getActionButtons(props.current);
    const doneAction=useCallback((res)=>{
        if (res) Toast(res);
        if (props.okFunction)props.okFunction()
    },[props.okFunction])
    dialogButtons.forEach(button=>{
        const onClick=button.onClick;
        if (onClick){
            button.onClick=async(ev,dialogContext)=>{
                try{
                    const res=await onClick(ev,dialogContext);
                    doneAction(res);
                }catch (e){
                    doneAction(e);
                }
            }
        }
    })
    return (
        <DialogFrame className="fileDialog" title={props.current.displayName||props.current.name}>
            {props.current.info !== undefined ?
                <DialogRow>
                    <span className="itemInfo">{props.current.info}</span>
                </DialogRow>
                :
                null
            }
            {allowed.getInfoRows(props.current).map((row)=>{
                return infoRowDisplay(row,props.current)
            })}
            {extendedInfoRows && extendedInfoRows.map((row) => {
                return infoRowDisplay(row, extendedInfo);
            })}
            <DialogButtons buttonList={dialogButtons}>
                <DB {...ButtonDefs.DBCancel}/>
            </DialogButtons>
        </DialogFrame>
    );

}

FileDialog.propTypes = {
    current: PropTypes.object.isRequired,
    okFunction: PropTypes.func
}
