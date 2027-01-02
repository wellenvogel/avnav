/**
 * Created by andreas on 10.10.16.
 * an itemlist to display items of a common type
 * it is able to handle a couple of selectors to add classes to the items
 * the itemClick callback will have the item from the list
 * that has a "true" value for each selector where the item key is the value in the property "selectors"
 * child items will have an onClick and an onItemClick
 * the onClick will insert the current item properties as first parameter and pass the provided parameter
 *             (if not being the event object) as second
 * ths onIemClick will directly pass through
 */

import React, {SyntheticEvent, useEffect, useRef} from 'react';
import {OnDragEnd, SortContext, SortModes, useAvNavSortFrame, useFindDragElement} from "../hoc/Sortable";
import Helper, {getav, setav} from "../util/helper";
import {ButtonEvent, ButtonEventHandler} from "./Button.types";

export type EntryBase=object
export type ItemListEntry<TData extends EntryBase=EntryBase> = TData & {
    name?: string;
    key?: string | number;
    selected?: boolean;
    className?: string;
    index?: number;
    dragId?: number;
    onClick?: ButtonEventHandler;
};

export type ProcessedItemListEntry<TData extends EntryBase=EntryBase> = ItemListEntry<TData> & {
    index: number;
    key: string | number;
};


export type KeyFunction<TData extends EntryBase=EntryBase> = (item: ItemListEntry<TData>) => string | number;

const getKey=<TData extends EntryBase=EntryBase>(obj:ItemListEntry<TData>,opt_keyFunction?:KeyFunction<TData>)=>{
    if (opt_keyFunction){
        return opt_keyFunction(obj);
    }
    let rt=obj.key;
    if (rt !== undefined) return rt;
    rt=obj.name;
    return rt;
};

interface ContentProps<TData extends EntryBase=EntryBase>{
    className?:string
    style?:React.CSSProperties
    onClick?:ButtonEventHandler
    onItemClick?: ButtonEventHandler
    itemClass?: React.ElementType
    itemCreator?: (item:ProcessedItemListEntry<TData>)=>React.FunctionComponent<ProcessedItemListEntry<TData>> | null | undefined
    itemList: ProcessedItemListEntry<TData>[];
    scrollable?: boolean
    hideOnEmpty?: boolean
    listRef?: (el:HTMLElement) => void
    scrollSelected?:number                          //if > 0 we scroll to a selected index
                                                    //every increment will scroll again
    reverse?: boolean                               //let the index count backwards
}
interface RenderItemProps<TData  extends EntryBase=EntryBase> {
    entry:ProcessedItemListEntry<TData>;
    onItemClick?: ButtonEventHandler;
    itemClass?: React.ElementType;
    itemCreator?: (item:ProcessedItemListEntry<TData>)=>React.FunctionComponent<ProcessedItemListEntry<TData>> | null | undefined
}
const RenderItem=<TData  extends EntryBase=EntryBase,>({entry,onItemClick,itemCreator,itemClass}:RenderItemProps<TData>)=>{
    const itemProps={...entry};
    const key=itemProps.key;
    delete itemProps.key;
    let onClick;
    const className=Helper.concatsp(itemProps.className,itemProps.selected?SELECTED_CLASS:undefined);
    if (!itemProps.onClick && onItemClick) {
        onClick=(data:ButtonEvent)=>{
            if (data && data.stopPropagation) data.stopPropagation();
            if (data && data.preventDefault) data.preventDefault();
            const avnavdata=getav(data)
            avnavdata.item=avnavdata.item?{...avnavdata.item,index:entry.index}:{...itemProps};
            onItemClick(data);
        }
    }
    if (itemProps.onClick){
        onClick=(ev:SyntheticEvent)=> {
            setav(ev,{item:{...itemProps}})
            itemProps.onClick(ev)
        }
    }
    if (itemCreator) {
        const render=itemCreator(entry);
        if (typeof render !== 'function') return null;
        return <React.Fragment>{render({...itemProps,onClick:onClick})}</React.Fragment>
    }
    const ItemClass=itemClass;
    if (!ItemClass) return null;
    return <ItemClass
        key={key}
        {...itemProps}
        onClick={onClick}
        className={className}/>
}
const SELECTED_CLASS='focusSelect';
const Content=<TData extends EntryBase=EntryBase>(props:ContentProps<TData>)=>{
    const sortFrameProps=useAvNavSortFrame();
    const findClickPos=useFindDragElement()
    return (
        <div {...sortFrameProps}
            className={props.className}
             style={props.style}
             ref={(el)=>{if (props.listRef) props.listRef(el)}}
             onClick={(ev)=>{
                 if (props.onClick){
                     ev.stopPropagation();
                     const idx=findClickPos(ev)
                     console.log("click idx",idx)
                     setav(ev,{clickIndex:idx})
                     props.onClick(ev);
                 }
             }}
        >
            {props.itemList.map(function (entry) {
                return <RenderItem
                    entry={entry}
                    key={entry.key}
                    onItemClick={props.onItemClick}
                    itemCreator={props.itemCreator}
                    itemClass={props.itemClass}
                />
            })}
        </div>
    );
};

interface SortableContentProps<TData extends EntryBase=EntryBase> extends Omit<ContentProps<TData>, 'itemList'>{
    itemList: ProcessedItemListEntry<TData>[];
    horizontal?: boolean;
    allowOther?: boolean;
    dragFrame?: string|number;
    onSortEnd?: OnDragEnd;
    dragdrop?: boolean;

}

const SortableContent = <TData extends EntryBase=EntryBase>(sprops:SortableContentProps<TData>) => {
        if (sprops.dragdrop) {
            return (
                <SortContext
                    onDragEnd={sprops.onSortEnd}
                    id={sprops.dragFrame}
                    allowOther={sprops.allowOther}
                    reverse={sprops.reverse}
                    mode={sprops.horizontal? SortModes.horizontal:SortModes.vertical}>
                    <Content<TData> {...sprops}/>
                </SortContext>
            )
        } else {
            return <Content {...sprops}/>
        }
    };

export interface ItemListProps<TData extends EntryBase=EntryBase> extends Omit<SortableContentProps<TData>, 'itemList'>{
    itemList: readonly ItemListEntry<TData>[];
    keyFunction?:KeyFunction<TData>;
    fontSize?: string|number;
    selectedKey?:string|number; //if set - select this item
                                // only this one or selected index should be used
                                //selected index will win
}

const ItemList = <TData extends EntryBase=EntryBase>(props:ItemListProps<TData>) => {
    const lastSelectedIndex=useRef<number>(undefined);
    const lastScrollSelected=useRef<number>(undefined);
    const outerRef=useRef<HTMLDivElement>();
    const itemList:ProcessedItemListEntry<TData>[] = [];
    const existingKeys:Record<string,boolean> = {};
    let selectedIndex:number= undefined;
    let idx = 0;
    const allitems = props.itemList || [];
    allitems.forEach((entry) => {
        const itemProps = {...entry} as ProcessedItemListEntry<TData>;
        let key = getKey(entry,props.keyFunction);
        const isSelectedKey= (props.selectedKey === undefined)?false:
            key === props.selectedKey;
        //we allow for multiple items with the same name
        //we try at most 20 times to get a unique key by appending _idx
        let tries = 20;
        while (tries > 0 && (!key || existingKeys[key])) {
            key += "_" + idx;
            tries--;
        }
        itemProps.index = idx;
        itemProps.key = key;
        if (props.dragdrop) {
            itemProps.dragId = idx;
        }
        existingKeys[key] = true;
        if (props.selectedKey !== undefined) {
            itemProps.selected = isSelectedKey;
            selectedIndex = idx;
        }
        idx++;
        itemList.push(itemProps);

    })

    let className = "listContainer";
    if (props.scrollable) className += " scrollable";
    if (props.className) className += " " + props.className;
    if (props.horizontal) className += " horizontal";
    const style = {...props.style};
    if (props.fontSize) {
        style.fontSize = props.fontSize;
    }
    useEffect(() => {
        if (! props.scrollSelected || selectedIndex === undefined) {
            lastSelectedIndex.current = undefined;
            lastScrollSelected.current = undefined;
            return;
        }
        if (selectedIndex === lastSelectedIndex.current &&
            props.scrollSelected === lastScrollSelected.current
        ) return;
        if (! outerRef.current) return;
        lastSelectedIndex.current=selectedIndex;
        lastScrollSelected.current=props.scrollSelected;
        const selectedItem=outerRef.current.querySelector('.'+SELECTED_CLASS);
        if (!selectedItem) return;
        selectedItem.scrollIntoView({behavior: "smooth",block:"nearest",inline:"nearest"});
    },[selectedIndex,props.scrollSelected]);
    if (props.hideOnEmpty && itemList.length < 1) return null;
    if (props.scrollable) {
        return (
            <div onClick={props.onClick} className={className} style={style} ref={(el) => {
                outerRef.current = el;
                if (props.listRef) props.listRef(el)
            }}>
                <SortableContent<TData> className="listScroll" {...props} itemList={itemList}/>
            </div>
        );
    } else {
        return (
            <SortableContent<TData> className={className} {...props} itemList={itemList}
                             style={style}/>
        );
    }
}
export default ItemList;
