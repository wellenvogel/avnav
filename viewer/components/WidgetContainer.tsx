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

import React, {useCallback} from 'react'
import {ButtonEvent} from "./Button.types.ts";
import Helper, {getav} from "../util/helper.ts";
import ItemList from "./ItemList.tsx";
import Layouthandler, {LAYOUT_OPTIONS, PageWithOptions} from "../util/layouthandler.ts";
import {useStoreState} from "../hoc/Dynamic.tsx";
import keys from "../util/keys.ts";
import {DynamicWidgetProps, InternalWidgetDefinition, RenderWidget, WidgetMode} from "../util/types.ts";
import WidgetFactory from "./WidgetFactory.tsx";
import {showDialog} from "./OverlayDialog.tsx";
import {useDialogContext} from "./exports.ts";
// @ts-ignore
import {EditWidgetDialogWithFunc} from './EditWidgetDialog.jsx';
import LayoutHandler from "../util/layouthandler.ts";



interface WidgetListItem extends DynamicWidgetProps {
    key?:string,
    widget:InternalWidgetDefinition,
}

export interface WidgetDisplayListProps{
    className?: string,
    itemCreator: (widget:WidgetListItem) => React.FunctionComponent,
    itemList: WidgetListItem[],
    fontSize?: number
    onItemClick?: (ev:ButtonEvent) => void
    onClick?: (ev:ButtonEvent) => void
    dragdrop?: boolean
    horizontal?: boolean
    onSortEnd?: (oldIndex:number, newIndex:number, frameId:string, targetFrameId:string) => void,
    dragFrame?:string,
    allowOther?:true
    listRef?: (el:HTMLElement) => void
    reverse?:boolean
}

function createWidget(props:WidgetListItem,creator?:(widget:InternalWidgetDefinition)=>RenderWidget):React.FunctionComponent {
    const render=creator?creator(props.widget):WidgetFactory.createWidget(props.widget);
    return (rprops:DynamicWidgetProps)=>render(rprops);
}
export const WidgetDisplayList=(props:WidgetDisplayListProps)=>{
    const className=Helper.concatsp(props.className,'widgetContainer')
    return <ItemList<WidgetListItem> {...props} className={className}/>
}
const weightAsFloat=(widget:InternalWidgetDefinition,undef?:boolean):number=>{
    if (widget.weigth != null){
        if (typeof widget.weigth == "number") return widget.weigth
        return parseFloat(widget.weigth)
    }
    if (undef) return undefined;
    return 1
}
const getWeightSum=(list:InternalWidgetDefinition[])=>{
    let sum=0;
    if (! list ) return sum;
    list.forEach((el)=>{
        sum+=weightAsFloat(el);
    });
    return sum;
};
export interface WidgetContainerProps{
    page:PageWithOptions,
    panelName:string,
    useWeight?:boolean,
    fontSize?:number
    onItemClick?: (ev:ButtonEvent) => void
    mode?:WidgetMode,
    handledOptions?: LAYOUT_OPTIONS[]
    itemCreator?: (widget:InternalWidgetDefinition) => RenderWidget,
    listRef?:(element:HTMLElement) => void,
    reverse?:boolean,
}
const DEFAULT_MODE:WidgetMode='horizontal'
export const WidgetContainer=(props:WidgetContainerProps)=>{
    const [isEditing]=useStoreState(keys.gui.global.layoutEditing)
    useStoreState(keys.gui.global.layoutSequence)
    const dialogContext=useDialogContext()
    const panel=Layouthandler.getPanelData(props.page,
        props.panelName,Layouthandler.getOptionValues(props.handledOptions||[]))
    const itemList=panel?.list||[]
    const weightSum=props.useWeight?getWeightSum(itemList):0
    const displayList:WidgetListItem[]=[]
    for (const widget of itemList){
        const dynamic:WidgetListItem={widget:widget}
        dynamic.key=widget.key||widget.name;
        if (props.useWeight && weightSum != 0){
            dynamic.weightPercent=weightAsFloat(widget)*100/weightSum;
        }
        dynamic.mode=props.mode||DEFAULT_MODE;
        displayList.push(dynamic);
    }
    const itemCreator=props.itemCreator
    const creator=useCallback((item:WidgetListItem)=>{
        return createWidget(item,itemCreator)
    },[itemCreator])
    const className=Helper.concatsp(props.mode || DEFAULT_MODE,props.panelName,panel?.list?undefined:"disabled")
    return <WidgetDisplayList
        reverse={props.reverse}
        listRef={props.listRef}
        className={className}
        itemCreator={creator}
        itemList={displayList}
        fontSize={props.fontSize}
        onClick={(ev) => {
            if (!isEditing) return;
            const clickIndex=getav(ev)?.clickIndex;
            const beginning=clickIndex === 0
            showDialog(dialogContext, () => <EditWidgetDialogWithFunc
                pageWithOptions={props.page}
                panelname={props.panelName}
                widgetItem={undefined}
                opt_options={{beginning: beginning, weight: props.useWeight, types: ["!map"]}}
            />);
        }}
        onItemClick={(ev:ButtonEvent) => {
            if (! isEditing) {
                if (props.onItemClick) {
                    const av=getav(ev)
                    av.item={...av.item?.widget}
                    props.onItemClick(ev);
                }
                return;
            }
            const av=getav(ev);
            const widget=av.item?.widget;
            if (! widget) return;
            const index=av.item?.index
            showDialog(dialogContext, () => <EditWidgetDialogWithFunc
                    index={index}
                    widgetItem={widget}
                    pageWithOptions={props.page}
                    panelname={props.panelName}
                    opt_options={{
                        beginning: false,
                        weight: props.useWeight,
                        types: ["!map"]
                    }}
                />);
        }}
        dragdrop={isEditing}
        horizontal={(props.mode || DEFAULT_MODE) === 'horizontal'}
        dragFrame={isEditing?props.panelName:undefined}
        allowOther={true}
        onSortEnd={(oldIndex:number, newIndex:number, frameId:string, targetFrameId:string) => {
            LayoutHandler.withTransaction(props.page,
                (handler) => handler.moveItem(props.page, frameId, oldIndex, newIndex, targetFrameId));}
        }

    />

}
