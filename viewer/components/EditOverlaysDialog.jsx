import React, {useEffect, useMemo, useRef, useState} from 'react';
import PropTypes from 'prop-types';
import {
    DialogButtons,
    DialogFrame,
    DialogRow,
    showDialog,
    showPromiseDialog
} from './OverlayDialog.tsx';
import assign from 'object-assign';
import {Checkbox, Input, InputReadOnly, Radio} from './Inputs.tsx';
import DB from './DialogButton.tsx';
import Button from './Button.tsx';
import ItemList from './ItemList.tsx';
import Requests from '../util/requests';
import Toast from './Toast.tsx';
import Helper, {avitem, getav, injectav, setav} from '../util/helper.ts';
import {editableOverlayParameters} from '../map/chartsourcebase'
import OverlayConfig, {
    DEFAULT_OVERLAY_CONFIG,
    fetchOverlayConfig,
    getKeyFromOverlay,
    OVERLAY_ID,
    overlayExpandsValue
} from '../map/overlayconfig';
import chartImage from '../images/Chart60.png';
import editableParameterUI, {EditableFloatParameterUI, EditableParameterListUI} from "./EditableParameterUI";
import {moveItem, useAvNavSortable} from "../hoc/Sortable";
import cloneDeep from "clone-deep";
import Mapholder from "../map/mapholder";
import {EditableParameterTypes, EditableSelectParameter} from "../util/EditableParameter";
import {fetchItemInfo, itemListToSelectList, KNOWN_OVERLAY_EXTENSIONS, listItems} from "../util/itemFunctions";
import {InfoItem, SelectDialog} from "./BasicDialogs";
import {ListItem, ListMainSlot, ListSlot} from "./ListItems";
import {useDialogContext} from "./DialogContext";
import ButtonDefs from "./ButtonDefs";

const DPKEY="__key"
const filterOverlayItem=(item)=>{
    const rt={...item};
    delete rt.selected;
    delete rt.dragId;
    delete rt.index;
    delete rt.disabled;
    delete rt[DPKEY]
    for (let k in rt){
        if (typeof rt[k] === 'function'){
            delete rt[k];
        }
    }
    return rt;
};

const SELECT_FILTERS={
    track: (item)=>{
        if (KNOWN_OVERLAY_EXTENSIONS.indexOf(Helper.getExt(item.name)) < 0) return "no overlay";
    },
    overlay:(item)=>{
        if (KNOWN_OVERLAY_EXTENSIONS.indexOf(Helper.getExt(item.name)) < 0) return "no overlay";
    },
    route:(item)=>{
      if (! item.server) return "only server routes";
    }
}
const KNOWN_ICON_FILE_EXTENSIONS=['zip'];
const TYPE_LIST=[
    {label: 'overlay', value: 'overlay'},
    {label: 'chart', value: 'chart'},
    {label: 'route', value: 'route'},
    {label: 'track', value: 'track'},
    ]
const ItemSelectDialog=({type,resolveFunction,filter}) => {
    const [items,setItems]=useState([]);
    useEffect(() => {
        listItems(type).then((fetched)=>{
            setItems(fetched);
        })
    }, [type]);
    const displayList=itemListToSelectList(items,undefined,filter);
    return <SelectDialog
        className={'EditOverlaySelect'}
        resolveFunction={resolveFunction}
        list={displayList}/>

};
const OverlayItemDialog = (props) => {
    const [iconFiles, setIconFiles] = useState([]);
    const [itemInfo, setItemInfo] = useState({});
    const [loading, setLoading] = useState(false);
    const [changed, setChanged] = useState(false);
    const [current, setCurrent] = useState(props.current || {});
    let iconsReadOnly = Helper.getExt(current.name) === 'kmz';
    let currentType = current.type;
    const filter=(item)=>{
            const cf=SELECT_FILTERS[currentType];
            if (!cf) return true;
            const err=cf(item);
            return !err;

        };
    const parameters=useMemo(()=>{
        const rt=[
            new EditableFloatParameterUI({
                name:'opacity',
                default: 1,
                list:[0,1,0.1],
                description:'Set the opacity for the overlay.'
            })
        ];
        if (itemInfo.settings){
            itemInfo.settings.forEach((setting)=>{
                let addOn=undefined;
                if (setting.name === editableOverlayParameters.icon.name){
                    if (iconsReadOnly){
                        addOn={
                            type: EditableParameterTypes.STRING,
                            readOnly: true,
                            default: current[editableOverlayParameters.icon.name]
                        }
                    }
                    else{
                        addOn={
                            list:iconFiles
                        }
                    }
                }
                const param=editableParameterUI.createEditableParameterUI({...setting,...addOn});
                rt.push(param);
            })
        }
        return rt;
    },[itemInfo,iconFiles,iconsReadOnly])
    useEffect(() => {
        if (props.current  && props.current.type !== 'chart' && ! props.current.nonexistent) {
            analyseOverlay(props.current);
        }
        listItems('overlay').then((ovlitems)=>{
            const ifiles=[{label:'--None--',value:undefined}];
            ovlitems.forEach((ovlitem)=>{
                if (KNOWN_ICON_FILE_EXTENSIONS.indexOf(Helper.getExt(ovlitem.name))< 0){
                    return;
                }
                ifiles.push({label:ovlitem.displayName||ovlitem.name,value:ovlitem.url})
            })
            ifiles.sort(EditableSelectParameter.sort)
            setIconFiles(ifiles);
        },()=>{})
    }, []);

    const updateCurrent = (values, force) => {
        if (force) {
            setCurrent(values);
        } else {
            setCurrent((old) => {
                return {...old, ...values}
            });
        }
        setChanged(true);
    }


    const changeType = (newType) => {
        if (newType === current.type) return;
        let newState = {
            type: newType,
            name: undefined,
            opacity: current.opacity,
            enabled: current.enabled
        };
        newState[OVERLAY_ID]=current[OVERLAY_ID];
        updateCurrent(newState, true);
        setItemInfo({});
    }
    const analyseOverlay = async (item, initial) => {
        setItemInfo({});
        if (item.type ==='chart'){
            return;
        }
        if (!item.name) return;
        setLoading(true);
        try {
            const OverlayClass = Mapholder.findChartSourceForItem(item);
            if (!OverlayClass) throw new Error("unknown overlay "+item.name);
            let featureInfo = {};
            if (typeof (OverlayClass.analyzeOverlay) === 'function') {
                featureInfo = await OverlayClass.analyzeOverlay(item);
            }
            if (!featureInfo.hasAny) {
                Toast(" no valid overlay file");
                setLoading(false);
                setItemInfo({});
                updateCurrent({name: undefined})
            } else {
                setLoading(false);
                setItemInfo(featureInfo);
                if (initial) {
                    let newItemState = {};
                    updateCurrent({...newItemState});
                }
            }
        } catch (e) {
            Toast(" no valid overlay: " + e.message);
            setLoading(false);
            setItemInfo({});
            updateCurrent({name: undefined});
        }
    }

    let dataValid=true;
    parameters.forEach((parameter)=>{
        if (parameter.hasError(current||{})) dataValid=false;
    })
    const dialogContext=useDialogContext();
    return (
        <DialogFrame className="selectDialog editOverlayItemDialog" title={props.title || 'Edit Overlay'}>
            <DialogRow className="info"><span
                className="inputLabel">Overlay</span>{current.displayName||current.name}</DialogRow>
            {loading ?
                <div className="loadingIndicator">Analyzing...</div>
                :
                <React.Fragment>
                    <Checkbox
                        className="enabled"
                        dialogRow={true}
                        label="enabled"
                        onChange={(nv) => updateCurrent({enabled: nv})}
                        value={current.enabled || false}/>
                    <Radio
                        className="type"
                        dialogRow={true}
                        label="type"
                        value={currentType}
                        itemList={TYPE_LIST}
                        onChange={(nv) => changeType(nv)}
                    />
                    <React.Fragment>
                        <InputReadOnly
                            dialogRow={true}
                            label={'name'}
                            value={current.displayName||current.name}
                            onClick={(ev)=>{
                                dialogContext.showDialog(()=><ItemSelectDialog
                                    type={currentType}
                                    filter={filter}
                                    resolveFunction={async (item)=>{
                                        let newState = {
                                            ...overlayExpandsValue(),
                                            url:undefined,
                                            chartKey:undefined,
                                            name: item.name,
                                            displayName:item.displayName,
                                            type: currentType
                                        };
                                        if (Helper.getExt(item.name) === 'kmz') {
                                            newState[editableOverlayParameters.icon.name] = item.name;
                                        }
                                        let initial = current.name === undefined;
                                        updateCurrent(newState);
                                        await analyseOverlay(newState, initial);
                                        return true;
                                    }}
                                />);
                            }}/>
                            <ErrorRow item={current}/>
                            <EditableParameterListUI
                                values={current}
                                parameters={parameters}
                                onChange={updateCurrent}
                                initialValues={props.current}
                            />
                        </React.Fragment>
                </React.Fragment>
            }
            <DialogButtons>
                <DB {...ButtonDefs.DBCancel}/>
                {props.resolveFunction ?
                    <DB
                        {...ButtonDefs.DBOk}
                        onClick={() => {
                            let changes = {...current};
                            changes.opacity = parseFloat(changes.opacity);
                            if (changes.opacity < 0) changes.opacity = 0;
                            if (changes.opacity > 1) changes.opacity = 1;
                            props.resolveFunction(changes);
                        }}
                        disabled={(!changed && !props.forceOk) || !current.name||!dataValid || !!getItemError(current)}
                    />
                    : null}

            </DialogButtons>
        </DialogFrame>)
}
OverlayItemDialog.propTypes={
    resolveFunction: PropTypes.func.isRequired,
    forceOk: PropTypes.func,
    title: PropTypes.oneOfType([PropTypes.element,PropTypes.string]),
    current: PropTypes.object
}

const BaseElement=(props)=>{
    return(
        <ListItem
            className="baseChart"
            dragId={props.dragId}
            noDrag={true}
        >
            <ListMainSlot>
                <InfoItem label={""} value={'---chart---'} />
            </ListMainSlot>
        </ListItem>
    );
}
const getItemError=(props)=>{
    if (!props) return;
    return props.error || (props.nonexistent?"not found":undefined);
}
const ErrorRow=({item})=>{
    const error=getItemError(item);
    if (!error)return null;
    return <div className="infoRow errorText">
        <span className="inputLabel"></span><span className="valueText">{error}</span>
    </div>
}
const OverlayElement=(props)=>{
    const onClick=(ev,action)=>{
        if (props.onClick){
            props.onClick(setav(ev,{item:props,action:action}));
        }
    }
    return (
        <ListItem
            dragId={props.dragId}
            selected={props.selected}
            className={Helper.concatsp(
                props.enabled?undefined:"disabled",
                getItemError(props)?"withError":undefined
            )}
            onClick={(ev)=>onClick(ev,'select')}
            >
            <ListMainSlot>
                <InfoItem label={"Name"} value={props.displayName||props.name} />
                <InfoItem label={"Type"} value={props.type+(props.isDefault?"   [default]":"")}/>
                <ErrorRow item={props}/>
            </ListMainSlot>
            <ListSlot>
                {props.type !== 'base' &&
                    <Checkbox
                        className="overlayEnabled"
                        hideLabel={true}
                        value={props.enabled || false}
                        onChange={(nv) => {
                            onClick({},nv ? "enable" : "disable");
                        }}
                    />
                }
                {props.type !== 'base' && <Button {...ButtonDefs.Edit}
                            disabled={props.isDefault || props.preventEdit}
                            className={"smallButton "}
                            onClick={(ev) => {
                                ev.stopPropagation();
                                onClick(ev,'edit');
                            }}
                    />
                }
            </ListSlot>
        </ListItem>
    );
};

const CombinedOverlayElement=(props)=> {
    const dd=useAvNavSortable(props.dragId,true)
    const onClick=(ev)=>{
        const item={...props}
        item.items=[...props.items]
        const action=getav(ev).action
        const index=getav(ev).item?.index;
        if (index == null) return;
        if (!item.items[index]) return
        if (action === 'enable'){
            item.items[index].enabled=true
        }
        else if (action === 'disable'){
            item.items[index].enabled=false
        }
        else{
            return;
        }
        setav(ev,{action:'update',item:item})
        props.onClick(ev)
    }
    return(
        <ItemList
            listRef={dd.ref}
            className="defaultOverlayItems"
            itemClass={(ep)=>{
                return <OverlayElement {...ep} preventEdit={true} onClick={onClick}/>;
            }}
            itemList={props.items}
            />
    );
}

const HiddenOverlayElement=(props)=>{
    const dd=useAvNavSortable(props.dragId);
    return <div className="empty" {...dd}></div>
}

/**
 * convert the list of overlays into the list for displaying it
 * by grouping default items into a combined item
 * @param overlayList
 * @param updateCallback
 * @returns {[]}
 */
const displayListFromOverlays=(overlayList)=>{
    let rt=[];
    if (! overlayList) return rt;
    let lastBucket=undefined;
    overlayList.forEach((overlay)=>{
        if (overlay.isDefault){
            if (! lastBucket){
                lastBucket={
                    itemClass:CombinedOverlayElement,
                    items:[],
                    disabled:true,
                };
            }
            lastBucket.items.push(overlay);
            return;
        }
        if (lastBucket) rt.push(lastBucket);
        lastBucket=undefined;
        rt.push(assign({},overlay,{disabled:overlay.type==='base'}));
    })
    if (lastBucket) rt.push(lastBucket);
    for (let i=0;i<rt.length;i++){
        rt[i][DPKEY]=i //generate a fixed key
    }
    return rt;
}

const displayListToOverlays=(displayList)=>{
    let rt=[];
    if (! displayList) return rt;
    displayList.forEach((element)=>{
        if (element.itemClass === CombinedOverlayElement){
            element.items.forEach((item)=>{
                rt.push(filterOverlayItem(item));
            });
        }
        else{
            rt.push(filterOverlayItem(element));
        }
    });
    return rt;
}

function findSelectedItem(list, selectedKey,force) {
    if (selectedKey != null) {
        for (let i=0;i<list.length;i++){
            const item=list[i]
            if ((! item.disabled||force) && item[DPKEY] == selectedKey) {
                return [item,i];
            }
        }
    }
    return [undefined,undefined];
}
function findMaxKey(list){
    let max=0;
    for (const item of list){
        if (item[DPKEY] > max)max=item[DPKEY];
    }
    return max;
}

const EditOverlaysDialog = (props) => {
    const dialogContext = useDialogContext();
    const [selectedKey, setSelectedKey] = useState(null);
    const currentConfig = useRef(undefined);
    if (currentConfig.current === undefined) {
        currentConfig.current = props.current.copy();
    }
    const [list, setList] = useState(displayListFromOverlays(props.current.getOverlayList(true)));
    const [addEntry, setAddEntry] = useState(props.addEntry);
    const [useDefault, setUseDefault] = useState(props.current.getUseDefault());
    const [isChanged, setIsChanged] = useState(0);
    const updateList = (updatedList) => {
        let newList=updatedList.slice(0);
        setList(newList);
        setIsChanged((old)=>old+1);
    }
    const showItemDialog = (item, opt_forceOk) => {
        return showPromiseDialog(dialogContext,(dprops) => {
            return <OverlayItemDialog
                {...dprops}
                resolveFunction={(changed) => {
                    if (changed.name && changed.type) dprops.resolveFunction(changed);
                }}
                current={item}
                title={item ? "Edit Overlay" : "New Overlay"}
                forceOk={opt_forceOk}
            />
        })
    }

    const insert = (key,before, opt_item) => {
        if (props.preventEdit) return;
        let [,selectedIndex]=findSelectedItem(list,key);
        if (selectedIndex == null) {
            if (before) return;
            selectedIndex = list.length+1
        }
        let newItem = currentConfig.current.createNewOverlay(opt_item || {type: 'overlay', opacity: 1});
        newItem[DPKEY]=findMaxKey(list)+1
        showItemDialog(newItem, opt_item !== undefined)
            .then((overlay) => {
                let overlays = list.slice();
                overlays.splice(before ? selectedIndex : selectedIndex + 1, 0, overlay);
                updateList(overlays);
                setSelectedKey(overlay[DPKEY])
            })
            .catch((reason) => {
                if (reason) Toast(reason);
            });
    }
    useEffect(() => {
        if (addEntry) {
            let entry = addEntry;
            setAddEntry(undefined);
            setIsChanged(isChanged+1);
            insert(undefined,false, entry);
        }
    }, []);
    useEffect(() => {
        const requests=[];
        list.forEach(item => {
            if (item.type === 'base') {
                requests.push(Promise.resolve());
                return;
            }
            requests.push(fetchItemInfo(item)
                .then((info) => {
                  if (! info || !info.name){
                      return {
                          nonexistent: true
                      }
                  }
                },
                (err) => {
                    return {
                        error: err
                    };
                })
                .then((result)=>{
                    const nv={
                        nonexistent:undefined,
                        error:undefined
                    }
                    Object.assign(nv,result);
                    if (item.error !== nv.error || item.nonexistent !== nv.nonexistent) {
                        return nv;
                    }
                })
            );
            Promise.all(requests)
                .then((results)=>{
                    const nlist=cloneDeep(list);
                    let hasChanges=false;
                    for (let i=0;i<results.length;i++){
                        const nv=results[i];
                        if (nv){
                            hasChanges=true;
                            Object.assign(nlist[i],nv);
                        }
                    }
                    if (hasChanges){
                        setList(nlist);
                        if (selectedKey == null && nlist.length > 0){
                            for (const le of nlist){
                                if (le.disabled) continue;
                                const sel=le[DPKEY]
                                if (sel != null) {
                                    setSelectedKey(sel)
                                    break
                                }
                            }

                        }
                    }

                })
        })
    },[isChanged])
    const updateItem = (item, newValues,force) => {
        let overlays = cloneDeep(list);
        const key=item[DPKEY];
        const [selectedItem]=findSelectedItem(overlays,key,force);
        if (selectedItem == null) return
        Object.assign(selectedItem,newValues);
        updateList(overlays);
    }
    const deleteItem = (key) => {
        if (props.preventEdit) return;
        const [,selectedIndex]=findSelectedItem(list,key);
        if (selectedIndex == null) return
        let overlays = list.slice();
        overlays.splice(selectedIndex,1)
        updateList(overlays);
        const next=overlays[Math.min(overlays.length-1,selectedIndex)];
        if (next && next[DPKEY]){setSelectedKey(next[DPKEY])}

    }
    const moveItemF = (oldIndex, newIndex) => {
        const next = moveItem(oldIndex, newIndex, list);
        if (next !== undefined) updateList(next);
    }
    const reset = () => {
        if (props.resetCallback) {
            props.resetCallback();
            return;
        }
        currentConfig.current.reset();
        setUseDefault(currentConfig.current.getUseDefault());
        setSelectedKey(null);
        setIsChanged((old)=>old+1);
        updateList(displayListFromOverlays(currentConfig.current.getOverlayList()))
    }
    const editItem = (item) => {
        if (props.preventEdit) return;
        if (item.disabled) return;
        showItemDialog(item)
            .then((changedItem) => {
                updateItem(item, changedItem);
            })
            .catch((reason) => {
                if (reason) Toast(reason);
            })
    }

    const enableDisableAll = (enabled) => {
        currentConfig.current.setAllEnabled(enabled);
        setIsChanged(isChanged+1);
        updateList(displayListFromOverlays(currentConfig.current.getOverlayList()))
    }
    if (!props.current) {
        dialogContext.closeDialog();
        return null;
    }
    let hasOverlays = true; //TODO
    let hasDefaults = props.current.hasDefaults();
    let [selectedItem]=findSelectedItem(list,props.preventEdit?undefined:selectedKey);
    let isEditingDefault = props.current.getName() === DEFAULT_OVERLAY_CONFIG;
    let title = props.title || (isEditingDefault ? 'Edit Default Overlays' : 'Edit Overlays');
    const saveButtonDef=props.preventEdit?ButtonDefs.DBOk:ButtonDefs.DBSave;
    return (
        <DialogFrame className={Helper.concatsp(
            "selectDialog",
                 "editOverlaysDialog",
                 props.preventEdit ? "preventEdit" : undefined,
                 props.preventEdit && props.hideErrors ? "hideErrors" : undefined)}
                     title={title}>
            {!isEditingDefault &&
                <DialogRow className="info"><span className="inputLabel">Chart</span>{props.chartName}
                </DialogRow>
            }
            {(!props.noDefault && !props.preventEdit && hasDefaults) && <Checkbox
                className="useDefault"
                dialogRow={true}
                label="use default"
                onChange={(nv) => {
                    setUseDefault(nv);
                    setIsChanged(isChanged+1);
                }}
                value={useDefault || false}/>}
            <ItemList
                keyFunction={(item) => item?item[DPKEY]:undefined}
                dragdrop={!props.preventEdit}
                onSortEnd={(oldIndex, newIndex) => {
                    moveItemF(oldIndex, newIndex);
                }}
                className="overlayItems"
                itemCreator={(item) => {
                    if (item.type === 'base') return BaseElement;
                    if (item.itemClass === CombinedOverlayElement) {
                        if (useDefault) return CombinedOverlayElement
                        else return HiddenOverlayElement
                    } else return OverlayElement;
                }}
                selectedKey={props.preventEdit ? undefined : selectedKey}
                onItemClick={(ev) => {
                    const data=avitem(ev,'action')
                    const item=avitem(ev);
                    if (data === 'select') {
                        setSelectedKey(item[DPKEY]);
                        return;
                    }
                    if (data === 'edit') {
                        editItem(item);
                        return;
                    }
                    if (data === 'disable') {
                        updateItem(item, {enabled: false});
                        return;
                    }
                    if (data === 'enable') {
                        updateItem(item, {enabled: true});
                        return;
                    }
                    if (data === 'update') {
                        updateItem(item,item,true);
                    }
                }}
                itemList={list}
            />
            <DialogButtons className="insertButtons">
                <DB {...ButtonDefs.DBShowAllOverlays}
                    onClick={()=>enableDisableAll(true)}
                    close={false}
                />
                <DB {...ButtonDefs.DBHideAllOverlays}
                    onClick={()=>enableDisableAll(false)}
                    close={false}
                />
                <DB {...ButtonDefs.DBDelete} disabled={selectedItem==null} close={false} onClick={() => deleteItem(selectedKey)}/>
                {props.editCallback ?
                    <DB {...ButtonDefs.Edit}close={false} disabled={selectedItem==null} onClick={() => {
                        if (props.editCallback) {
                            if (props.editCallback(selectedItem)) {
                                dialogContext.closeDialog();
                            }
                        } else {
                            editItem(selectedItem);
                        }
                    }}/>
                    : null
                }
                {(hasOverlays && !props.preventEdit) ?
                    <DB {...ButtonDefs.DBInsertBefore} disabled={selectedItem==null} close={false} onClick={() => insert(selectedKey,true)}/> : null}
                {!props.preventEdit && <DB {...ButtonDefs.DBInsertAfter} close={false} onClick={() => insert(selectedKey,false)}/>}
            </DialogButtons>
            <DialogButtons>
                <DB
                    {...ButtonDefs.DBReset}
                    onClick={reset}
                    close={!!props.resetCallback}
                />
                <DB {...ButtonDefs.DBCancel}/>
                {props.updateCallback ?
                    <DB
                        {...saveButtonDef}
                        onClick={() => {
                            let updatedOverlays = currentConfig.current;
                            updatedOverlays.writeBack(displayListToOverlays(list));
                            updatedOverlays.setUseDefault(useDefault);
                            props.updateCallback(updatedOverlays);
                        }}
                        disabled={!isChanged}
                    />
                    : null}
            </DialogButtons>
        </DialogFrame>
    );
}

EditOverlaysDialog.propTypes = {
    title: PropTypes.string,
    current: PropTypes.instanceOf(OverlayConfig), //the current config
    updateCallback: PropTypes.func,
    resetCallback: PropTypes.func,
    editCallback: PropTypes.func,  //only meaningful if preventEdit is set
    preventEdit: PropTypes.bool,
    addEntry: PropTypes.object, //if this is set, immediately start with appending this entry
    hideErrors: PropTypes.bool //if set do not show items with errors (only with preventEdit = true)
};

/**
 *
 * @param chartItem
 * @param opt_callback if set - callback when done
 * @param opt_addEntry if set (itemInfo) start with adding this item
 * @return {boolean}
 */
EditOverlaysDialog.createDialog = (chartItem, opt_callback, opt_addEntry,opt_dialogContext) => {
    if (opt_addEntry) {
        //check for an allowed item that we can add
        if (!opt_addEntry.type) return false;
        let typeOk = false;
        TYPE_LIST.forEach((type) => {
            if (type.value === opt_addEntry.type) typeOk = true;
        })
        if (!typeOk) return false;
        opt_addEntry = assign({opacity: 1, enabled: true}, opt_addEntry);
    }
    const requestItem=(chartItem && chartItem.name !== DEFAULT_OVERLAY_CONFIG)?chartItem:undefined;
    fetchOverlayConfig(requestItem,false)
        .then((overlayConfig) => {
                showDialog(opt_dialogContext, (props) => {
                    return <EditOverlaysDialog
                        {...props}
                        chartName={requestItem ? (requestItem.displayName || requestItem.name) : 'Default'}
                        current={overlayConfig}
                        updateCallback={(newConfig) => {
                            if (newConfig.isEmpty()) {
                                //we can tell the server to delete the config
                                let param = {
                                    request: 'api',
                                    command: 'deleteConfig',
                                    type: 'chart',
                                    name: requestItem ? requestItem.name : undefined,
                                }
                                Requests.getJson(param)
                                    .then(() => {
                                        if (opt_callback) opt_callback(newConfig.getWriteBackData());
                                    })
                                    .catch((err) => {
                                        Toast("unable to save overlay config: " + err);
                                        if (opt_callback) opt_callback();
                                    })
                            } else {
                                let postParam = {
                                    request: 'api',
                                    command: 'saveConfig',
                                    type: 'chart',
                                    name: requestItem ? requestItem.name : undefined,
                                    overwrite: true
                                };
                                Requests.postPlain(postParam, JSON.stringify(newConfig.getWriteBackData(), undefined, 2))
                                    .then((res) => {
                                        if (opt_callback) opt_callback(newConfig.getWriteBackData());
                                    })
                                    .catch((error) => {
                                        Toast("unable to save overlay config: " + error);
                                        if (opt_callback) opt_callback();
                                    });
                            }
                        }}
                        noDefault={!chartItem}
                        addEntry={opt_addEntry}
                    />
                });
        })
        .catch((error) => {
            Toast("unable to get config: " + error);
        });

    return true;
};
export const DEFAULT_OVERLAY_CHARTENTRY = {
    type: 'chart',
    displayName: 'DefaultOverlays',
    name: DEFAULT_OVERLAY_CONFIG,
    canDelete: false,
    canDownload: false,
    time: (new Date()).getTime() / 1000,
    icon: chartImage
};


export default EditOverlaysDialog;
