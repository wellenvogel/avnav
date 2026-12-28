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

import React, {useEffect, useRef} from 'react';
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
    selectedIndex?: number
    scrollSelected?:number                          //if > 0 we scroll to a selected index
                                                    //every increment will scroll again
    reverse?: boolean                               //let the index count backwards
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
                const itemProps={...entry};
                const key=itemProps.key;
                delete itemProps.key;
                let onClick;
                const className=Helper.concatsp(itemProps.className,itemProps.selected?SELECTED_CLASS:undefined);
                if (!itemProps.onClick && props.onItemClick) {
                    onClick=(data:ButtonEvent)=>{
                        if (data && data.stopPropagation) data.stopPropagation();
                        if (data && data.preventDefault) data.preventDefault();
                        const avnavdata=getav(data)
                        if (props.reverse){
                            const len=props.itemList?props.itemList.length:0;
                            avnavdata.item=avnavdata.item?{...avnavdata.item,index:len-itemProps.index}:{...itemProps,index:len-itemProps.index};
                        }
                        else {
                            avnavdata.item=avnavdata.item?{...avnavdata.item,index:itemProps.index}:{...itemProps};
                        }
                        props.onItemClick(data);
                    }
                }
                if (props.itemCreator) {
                    const render=props.itemCreator(entry);
                    if (typeof render !== 'function') return null;
                    return <React.Fragment key={key}>{render({...itemProps,onClick:onClick})}</React.Fragment>
                }
                const ItemClass=props.itemClass;
                if (!ItemClass) return null;
                return <ItemClass
                    onClick={onClick}
                    key={key}
                    {...itemProps}
                    className={className}/>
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
    let selectedIndex=props.selectedIndex;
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
        itemProps.index = props.reverse ? allitems.length - idx : idx;
        itemProps.key = key;
        if (props.dragdrop) {
            itemProps.dragId = idx;
        }
        existingKeys[key] = true;
        if (props.selectedIndex !== undefined) {
            if (idx == props.selectedIndex) {
                itemProps.selected = true;
            } else {
                itemProps.selected = false;
            }
        }
        else if (props.selectedKey !== undefined) {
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
