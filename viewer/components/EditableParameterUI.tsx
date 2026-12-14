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
 #  THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 #  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 #  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 #  DEALINGS IN THE SOFTWARE.
 #
 ###############################################################################
 * a definition for editable parameters
 */

import React, {ReactNode, SyntheticEvent, useState} from "react";
import {DBOk, DialogButtons, DialogFrame, showPromiseDialog} from "./OverlayDialog";
// @ts-ignore IconDialog is not yet migrated to TypeScript.
import {IconDialog} from "./IconDialog";
import {Checkbox, ColorSelector, Input, InputReadOnly, InputSelect} from "./Inputs";
import editableParameterFactory, {
    assignableProperties,
    EditableParameter,
    EditableBooleanParameter,
    EditableColorParameter,
    EditableFloatParameter,
    EditableIconParameter,
    EditableKeyParameter,
    EditableNumberParameter,
    EditableSelectParameter,
    EditableStringParameter
} from "../util/EditableParameter";
import {ListEntry, Properties, SelectListEntry, ValueContainer, Values} from "../util/EditableParameter.types";
import Helper, {setav} from "../util/helper";
import Button from "./Button";
import {KeyHelper} from "../util/keys";
import globalStore from "../util/globalstore";
import Toast from "./Toast";
import {Icon} from "./Icons";
import {useDialogContext} from "./DialogContext";
import ButtonDefs from "./ButtonDefs";






interface ParameterRenderProps {
    currentValues: Values;
    initialValues?: Values;
    className?: string;
    onChange?: (values:Values)=>void;
    children?: ReactNode;
}

export type EditableParameterUI = EditableParameter & {
    render: (props:ParameterRenderProps)=>ReactNode;
};

interface CommonParamProps extends ParameterRenderProps {
    ep: EditableParameter;
}

interface ItemButtonsProps {
    description?: string;
    onReset?: ()=>void;
    children?: ReactNode;
}

const InfoDialog = ({description}:{description:string}) => {
    return (
        <DialogFrame className="HelpDialog">
            <div className="dialogRow infoText">
                {description}
            </div>
            <DialogButtons buttonList={DBOk()}>
            </DialogButtons>
        </DialogFrame>
    )
}
export const HelpButton = ({description}:{description:string}) => {
    const dialogContext = useDialogContext();
    const config=ButtonDefs.Help;
    return <Button
        {...config}
        className="Help smallButton"
        onClick={(ev) => {
            ev.stopPropagation();
            ev.preventDefault();
            if (description) {
                dialogContext.showDialog(()=><InfoDialog description={description}/>);
            }
        }}
    />
}
/**
 *
 * @param param
 * @param newValue
 * @returns {boolean} ttrue if the value is ok
 */
const checkerHelper=(param:EditableParameter,newValue:ValueContainer)=>{
    try{
        param.setValue({},newValue,true);
        return true;
    }catch {
        return false;
    }
}

const getMinMax=(ep:EditableParameter)=>{
    const list=ep.getList();
    if (list instanceof Array && list.length >= 2){
        return {
            min: parseFloat(String(list[0])),
            max: parseFloat(String(list[1]))
        }
    }
    return {}
}
export const ItemButtons=({description,onReset,children}:ItemButtonsProps)=>{
    if (! description && ! onReset) return null;
    const config=ButtonDefs.DefaultValue;
    return <div className={"paramButtons"}>
        {description && <HelpButton description={description}/> }
        {onReset && <Button
            {...config}
            className={'smallButton'}
            onClick={(ev) => {
                 ev.stopPropagation()
                onReset();
            }}
        />}
        {children}
    </div>
}

interface ParameterListProps {
    values: Values;
    parameters: EditableParameterUI[];
    initialValues?: Values;
    onChange?: (values:Values)=>void;
    itemClassName?: string|((param:EditableParameterUI)=>string);
    itemchildren?: (param:EditableParameterUI)=>ReactNode;
}

export const EditableParameterListUI=({values,parameters,initialValues,onChange,itemClassName,itemchildren}:ParameterListProps)=>{
    if (! parameters) return null;
    return <React.Fragment>
        {parameters.map((param)=>{
          if (! param) return null;
            if (! param.checkConditions(values,parameters)) return null;
            let cl;
            if (typeof itemClassName === 'function'){
                cl = itemClassName(param);
            }
            else{
                cl=itemClassName;
            }
          const children=itemchildren?itemchildren(param):undefined
          return <param.render
              key={param.name}
              currentValues={values}
              onChange={(nv)=>onChange(nv)}
              initialValues={initialValues}
              className={cl}
          >{children}</param.render>
        })}
    </React.Fragment>
}

export const getCommonParam=({ep,currentValues,initialValues,className,onChange,children}:CommonParamProps)=>{
    const v=ep.getValue(currentValues);
    const errorClass=checkerHelper(ep,v)?undefined:'error';
    const rt={
        dialogRow:true,
        className:Helper.concatsp(
            'editParam',
            ep.name,
            className,
            errorClass,
            ep.isDefault(currentValues)?'defaultValue':undefined,
            ep.mandatoryOk(v)?undefined:'missing',
            ep.isChanged(currentValues,initialValues)?'changed':undefined),
        label:ep.displayName,
        key: ep.name,
        value:v,
        checkFunction:(nv:ValueContainer)=>checkerHelper(ep,nv),
        children:<ItemButtons
            description={getDescription(ep)}
            onReset={(onChange && ('default' in ep))?()=>{
                onChange(ep.reset(undefined))
            }:undefined}
        >{children}</ItemButtons>
    }
    return rt
}

const cHelper=(thisref:{render:(props:ParameterRenderProps)=>ReactNode})=>{
    if (typeof thisref.render === 'function') {
        thisref.render=thisref.render.bind(thisref);
    }
    Object.freeze(thisref);
}

const getDescription=(ep:EditableParameter)=>{
    const range=ep.getRange();
    let rtext;
    if (range.min !== undefined && range.max !== undefined){
        rtext=`range: ${range.min}...${range.max}`;
    }
    else if (range.min !== undefined){
        rtext=`range: ${range.min}...`
    }
    else if (range.max !== undefined){
        rtext=`range: ...${range.max}`
    }
    if (! rtext) return ep.description;
    if (! ep.description) return rtext;
    return ep.description+"\n"+rtext;
}

export class EditableBooleanParameterUI extends EditableBooleanParameter{
    constructor(props:Properties) {
        super(props,true);
        cHelper(this);
    }
    render({currentValues,initialValues,className,onChange,children}:ParameterRenderProps) {
        return <Checkbox
            frame={true}
            {...getCommonParam({ep:this,currentValues,className,initialValues,onChange:this.canEdit()?onChange:undefined,children})}
            readOnly={!this.canEdit()}
            onChange={(nv)=>{
                onChange(this.setValue(undefined,nv));
            }}
        />
    }
}

export class EditableStringParameterUI extends EditableStringParameter{
    constructor(props:Properties) {
        super(props,true);
        cHelper(this);
    }

    render({currentValues,initialValues,className,onChange,children}:ParameterRenderProps){
        const common=getCommonParam({ep:this,currentValues,initialValues,className,onChange:this.canEdit()?onChange:undefined,children});
        if (common.value == null) common.value='';
        if (!this.canEdit()){
            return <InputReadOnly
                {...common}/>
        }
        return <Input
            minSize={20}
            {...common}
            type={'text'}
            checkFunction={(nv)=>checkerHelper(this,nv)}
            onChange={(nv)=>{
                onChange(this.setValue(undefined,nv))
            }}
        />
    }
}

export class EditableCustomDialogUI extends EditableStringParameter{
    onClick?: (ev:SyntheticEvent)=>void;
    constructor(props:Properties) {
        super(props,true);
        this.onClick=props.onClick;
        cHelper(this);
    }

    render({currentValues,initialValues,className,onChange,children}:ParameterRenderProps){
        // Bound render methods are used as React function components.
        // eslint-disable-next-line @eslint-react/rules-of-hooks, react-hooks/rules-of-hooks
        const dialogContext=useDialogContext();
        const common=getCommonParam({ep:this,currentValues,initialValues,className,onChange:this.canEdit()?onChange:undefined,children});
        if (common.value === undefined) common.value='';
        if (!this.canEdit()){
            return <InputReadOnly
                {...common}/>
        }
        return <InputReadOnly
            {...common}
            onClick={(ev)=>{
                setav(ev,{
                    param:this,
                    valus:currentValues,
                    initialValues:initialValues,
                    onChange:onChange,
                    dialogContext:dialogContext});
                if (this.onClick) this.onClick(ev);
            }}
        />
    }
}

export class EditableNumberParameterUI extends EditableNumberParameter{
    constructor(props:Properties) {
        super(props,true);
        cHelper(this);
    }
    render({currentValues,initialValues,className,onChange,children}:ParameterRenderProps){
        const canEdit=this.canEdit();
        const common=getCommonParam({ep:this,currentValues,initialValues,className,onChange:canEdit?onChange:undefined,children});
        if (isNaN(Number(common.value))) common.value="";
        if (!canEdit){
            return <InputReadOnly
                {...common}
            />
        }
        let step:string|number="1";
        const list = this.getList();
        if (list && (list instanceof Array)) {
            if (list.length >= 3) {
                if (typeof list[2] !== 'object') {
                    step = parseFloat(String(list[2]));
                }
            }
        }
        const range=this.getRange();
        return <Input
            {...getMinMax(this)}
            {...common}
            type={'number'}
            step={step}
            min={range.min}
            max={range.max}
            onChange={(nv)=>{
                onChange(this.setValue(undefined,nv))
            }}
        />
    }
}

export class EditableFloatParameterUI extends EditableFloatParameter{
    converter?: {
        toDisplay: (values:Values,value:ValueContainer)=>ValueContainer;
        fromDisplay: (values:Values,value:ValueContainer)=>ValueContainer;
    };
    constructor(props:Properties) {
        super(props,true);
        cHelper(this);
    }
    //override
    //add a converter parameter
    // converter.fromDisplay(currentValues,displayValue) - return value to be stored
    // converter.toDisplay(currentValues,currentValue) - return value to be displayed
    assign(target:EditableParameter|Properties,plain:Properties,onlyExisting?:boolean){
        return this.assignImpl({...assignableProperties,converter:undefined},target,plain,onlyExisting);
    }

    convertToDisplay(cv:ReturnType<typeof getCommonParam>,currentValues:Values){
        if (!this.converter || ! this.converter.toDisplay || ! this.converter.fromDisplay){
            return cv;
        }
        const nv=this.converter.toDisplay(currentValues,cv.value);
        const checker=cv.checkFunction;
        cv.value=nv;
        if (checker) {
            cv.checkFunction = (nv) => {
                return checker(this.converter.fromDisplay(currentValues, nv));
            }
        }
        return cv;
    }
    render({currentValues,initialValues,className,onChange,children}:ParameterRenderProps){
        if (!this.canEdit()){
            const cp=this.convertToDisplay(getCommonParam({ep:this,currentValues,initialValues,className,children}),currentValues);
            return <InputReadOnly
                {...cp}
            />
        }
        let step:string|number="any";
        const list = this.getList();
        if (list && (list instanceof Array)) {
            if (list.length >= 3) {
                if (typeof list[2] !== 'object') {
                    step = parseFloat(String(list[2]));
                }
            }
        }
        const range=this.getRange();
        return <Input
            {...this.convertToDisplay(getCommonParam({ep:this,currentValues,initialValues,className,onChange,children}),currentValues)}
            type={'number'}
            step={step}
            min={range.min}
            max={range.max}
            onChange={(nv)=>{
                if (this.converter && this.converter.fromDisplay){
                    nv=this.converter.fromDisplay(currentValues,nv);
                }
                onChange(this.setValue(undefined,nv))
            }}
        />
    }
}
export class EditableSelectParameterUI extends EditableSelectParameter{
    constructor(props:Properties) {
        super(props,true);
        cHelper(this);
    }
    render({currentValues,initialValues,className,onChange,children}:ParameterRenderProps) {
        // Bound render methods are used as React function components.
        // eslint-disable-next-line @eslint-react/rules-of-hooks, react-hooks/rules-of-hooks
        const [dynamicList,setDynamicList]=useState<ListEntry[]>(undefined);
        if (!this.canEdit()){
            return <InputReadOnly
                {...getCommonParam({ep:this,currentValues,initialValues,className,children})}
            />
        }
        const displayList:SelectListEntry[]=[];
        const current=this.getValue(currentValues);
        let currentLabel:ValueContainer|ReactNode=current;
        let theList:ListEntry[]|Promise<ListEntry[]>=dynamicList;
        if (theList === undefined){
            theList=this.getList();
            if (theList instanceof Promise){
                theList
                    .then((plist)=>setDynamicList(plist||[]))
                    .catch((e)=>{Toast(e);setDynamicList([])})
                theList=[];
            }
        }
        theList.forEach((item)=>{
            let label=EditableSelectParameter.getLabelFromListEntry(item);
            if (label === undefined) label="";
            else if (! React.isValidElement(label)){
                label=label+"";
            }
            const value=EditableSelectParameter.getValueFromListEntry(item);
            const selected=(value == current);
            if (selected){
                currentLabel=label;
            }
            displayList.push({label:label,value:value,selected:selected});
        })
        return <InputSelect
            {...getCommonParam({ep:this,currentValues,initialValues,className,onChange,children})}
            value={{label:currentLabel,value:current}}
            list={displayList}
            onChange={(nv)=>{
                onChange(this.setValue(undefined,nv.value))
            }}
        />
    }
}

export class EditableKeyParameterUI extends EditableKeyParameter {
    constructor(props:Properties) {
        super(props, true);
        this.getDisplayList=this.getDisplayList.bind(this);
        cHelper(this);
    }

    /**
     * lazy evaluation of the list of available keys
     * this will allow to pick up the current status from the store even if the dialog
     * is already open for longer times
     * @param currentValues
     */
    getDisplayList(currentValues:Values){
        const displayList = KeyHelper.getValueKeys().slice(0);
        const current = this.getValue(currentValues);
        const storeKeys = globalStore.getKeysByPrefix('nav.gps', true);
        storeKeys.forEach((sk) => {
            if (displayList.indexOf(sk) >= 0) return;
            displayList.push(sk);
        })
        const finalList:{label:string, value:string, selected:boolean}[]=[];
        displayList.forEach((item) => {
            const label = item;
            const value = item;
            finalList.push({label: label, value: value, selected: value === current});
        })
        finalList.sort((a, b) => {
            const na = (typeof a.label === 'string') ? a.label.toLowerCase() : a.label;
            const nb = (typeof b.label === 'string') ? b.label.toLowerCase() : b.label;
            if (na < nb) return -1;
            if (na > nb) return 1;
            return 0;
        })
        return finalList;
    }
    render({currentValues, initialValues,className, onChange,children}:ParameterRenderProps) {
        if (!this.canEdit()) {
            return <InputReadOnly
                {...getCommonParam({ep:this, currentValues,initialValues, className,children})}
            />
        }

        const currentKeys = currentValues ? currentValues[EditableKeyParameter.KEY] : {};
        return <InputSelect
            {...getCommonParam({ep:this, currentValues,initialValues, className, onChange,children})}
            list={()=>this.getDisplayList(currentValues)}
            onChange={(nv) => {
                onChange(this.setValue({[EditableKeyParameter.KEY]: currentKeys}, nv.value))
            }}
        />
    }
}
class EditableColorParameterUI extends EditableColorParameter{
    constructor(props:Properties) {
        super(props,true);
        this.mandatory=(props.default != null)
        cHelper(this);
    }

    render({currentValues, initialValues,className, onChange,children}:ParameterRenderProps) {
        return <ColorSelector
            {...getCommonParam({ep:this, currentValues,initialValues, className,onChange:this.canEdit()?onChange:undefined,children})}
            default={this.default}
            readOnly={!this.canEdit()}
            onChange={(nv) => {
                if (! nv) nv=undefined;
                onChange(this.setValue(undefined, nv))
            }}
            allowEmpty={this.mandatory !== true}
        />
    }
}

const RenderIcon=({url}:{url:string})=>{
    return <React.Fragment>
        {url && <Icon icon={url}/>}
        {url&&<span className={"url"}>{url.replace(/.*\//,'')}</span>}
    </React.Fragment>
}
export class EditableIconParameterUI extends EditableIconParameter{
    constructor(props:Properties) {
        super(props,true);
        cHelper(this);
    }
    render({currentValues,initialValues,className,onChange,children}:ParameterRenderProps) {
        // Bound render methods are used as React function components.
        // eslint-disable-next-line @eslint-react/rules-of-hooks, react-hooks/rules-of-hooks
        const dialogContext=useDialogContext();
        const url=this.getValue(currentValues);
        return <InputReadOnly
            {...getCommonParam({ep:this,currentValues,initialValues,className:Helper.concatsp(className,'iconInput'),onChange:this.canEdit()?onChange:undefined,children})}
            value={<RenderIcon url={url}/>}
            onClick={ this.canEdit()?()=>{
                showPromiseDialog(dialogContext,(dprops)=>
                    <IconDialog {...dprops}
                                addEmpty={this.mandatory !== true}
                                value={url}
                    />)
                    .then((selected)=>{
                        onChange(this.setValue(undefined,selected.url))
                    })
                    .catch(()=>{})
            }:undefined}/>
    }
}



const editableParameterUIList=[
    EditableBooleanParameterUI,
    EditableStringParameterUI,
    EditableNumberParameterUI,
    EditableFloatParameterUI,
    EditableSelectParameterUI,
    EditableColorParameterUI,
    EditableIconParameterUI,
    EditableKeyParameterUI
]

class EditableParameterUIFactory{
    private eplist: typeof editableParameterUIList;
    constructor(eplist:typeof editableParameterUIList) {
        this.eplist=eplist;
    }
    createEditableParameterUI(plainOrEP:Properties|EditableParameter){
        if (! plainOrEP) throw new Error("empty parameter for createEditableParameterUI");
        if (! plainOrEP.type){
            return new EditableStringParameterUI(plainOrEP);
        }
        if (isNaN(plainOrEP.type)){
            plainOrEP=editableParameterFactory.createParameterFromPlain(plainOrEP);
        }
        for (let i=0;i<this.eplist.length;i++){
            if (this.eplist[i].TYPE === plainOrEP.type){
                return new this.eplist[i](plainOrEP);
            }
        }
        return new EditableStringParameterUI(plainOrEP);
    }
}

export default new EditableParameterUIFactory(editableParameterUIList);
