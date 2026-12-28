import React, {useRef} from "react";
// @ts-ignore object-assign has no TypeScript declarations.
import assign from "object-assign";
// @ts-ignore WidgetList is not yet migrated.
import widgetList from './WidgetList';
import {useStore} from '../hoc/Dynamic.tsx';
import DirectWidget from './DirectWidget';
import Formatter, {findParamValue, FormatterWithUnits} from '../util/formatter';
import {createExternalWidgetWrapper} from './ExternalWidget';
import keys from '../util/keys.ts';
import base from '../base.ts';
// @ts-ignore CanvasGauges is not yet migrated.
import {GaugeRadial,GaugeLinear} from './CanvasGauges.jsx';
// @ts-ignore MapWidget is not yet migrated.
import MapWidget from "./MapWidget";
import editableParameterFactory, {
    EditableKeyParameter,
    EditableParameter,
    EditableParameterTypes, EditableSelectParameter,
    EditableStringParameter
} from "../util/EditableParameter";
import editableParameterUI, {EditableParameterListUI, EditableParameterUI, getCommonParam} from "./EditableParameterUI";
import {Properties, ScalarValue, ValueContainer, Values} from "../util/EditableParameter.types";
import {StoreKeys, WidgetDefinition,FormatterFunction} from "../api/api.interface";
import {DynamicProps} from "../hoc/Dynamic";
import {Input, InputReadOnly} from "./Inputs";
import {shallowEqual, shallowEqualArrays} from "shallow-equal";
import Helper from "../util/helper";
import {SortablePropsFlags, useAvNavSortable} from "../hoc/Sortable";
import UndefinedWidget from "./UndefinedWidget";
import {DynamicWidgetProps, InternalWidgetDefinition, RenderWidget, Widget} from "../util/types.ts";
import {ResizeContextHolder} from "../hoc/Resizable.tsx";

interface WidgetDescription extends WidgetDefinition,Record<string,any> {
    className?:string,
    [key:string]:any
}

type WidgetReference = string|Partial<WidgetDescription>;

export const filterByEditables=(editableParameters:EditableParameter[],values:Values)=>{
    const rt:Values={};
    if (! editableParameters) return rt;
    editableParameters.forEach((param)=>{
        if (! param.canEdit()) return;
        const v=param.getValue(values);
        param.setValue(rt, v);
    });
    for (const k in rt){
        if (typeof(rt[k]) === 'function') delete rt[k];
        if (rt[k] === undefined) delete rt[k];
    }
    return rt;
}
class FormatterParameterUI extends EditableParameter {
    static TYPE=EditableParameterTypes.WIDGET_BASE+1;
    declare default?: ScalarValue[];
    constructor(plain:Properties) {
        super(plain, FormatterParameterUI.TYPE,true);
        if (this.default !== undefined){
            if (! (this.default instanceof Array)){
                this.default=(this.default+"").split(',');
            }
        }
        this.render=this.render.bind(this);
        Object.freeze(this);
    }
    valueAsDict(value:ScalarValue|ScalarValue[],parameters:EditableParameter[]){
        if (! Array.isArray(parameters)) return;
        if (! value) return {};
        if (! (value instanceof Array)) value=(value+"").split(",");
        const rt:Values={};
        for (let i=0;i<parameters.length;i++){
            rt[parameters[i].name] = value[i];
        }
        return rt;
    }
    valueError(value:ScalarValue|ScalarValue[],parameters:EditableParameter[]){
        const pdict=this.valueAsDict(value,parameters);
        if (!pdict || ! parameters) return false; //we cannot check
        for (const p of parameters){
            if (p.hasError(pdict)) return true;
        }
        return false;
    }
    /**
     * check if a vlaue is ok
     * @param values
     * @param [opt_old]
     */
    hasError(values:Values, opt_old?:Values) {
        const cv = this.getValue(values);
        if (opt_old && this.existingUnchecked) {
            const ov = this.getValue(opt_old)
            if (ov == cv) return false;
        }
        const parameters=getFormatterParameters(values);
        return this.valueError(cv,parameters);
    }
    setValue(currentValues:Values, value:ScalarValue|ScalarValue[],check?:boolean) {
        if (! currentValues) currentValues={};
        if (value === undefined) {
            if (this.readOnly) return currentValues;
            currentValues[this.name]=value;
            return currentValues;
        }
        if (! (value instanceof Array)) value=(value+"").split(",");
        if (check){
            const definedParameters=getFormatterParameters(currentValues);
            if (this.valueError(value,definedParameters)){
                throw new Error("invalid value");
            }
        }
        if (this.readOnly) return currentValues;
        currentValues[this.name]=value;
        return currentValues;
    }
    getValue(currentValues:Values):ScalarValue[] {
        if (! currentValues) currentValues={};
        const rt=currentValues[this.name];
        if (! rt) {
            return this.default;
        }
        if (! (rt instanceof Array)) return (rt+"").split(",");
        return rt;
    }
    getDefault(idx:number){
        if (! this.default) return;
        if (! (this.default instanceof Array)) return;
        return this.default[idx];
    }
    render({currentValues,initialValues,className,onChange}:{currentValues:Values,initialValues?:Values,className?:string,onChange?:(values:Values)=>void}) {
        const common=getCommonParam({ep:this,currentValues,initialValues,className,onChange:this.readOnly?undefined:onChange});
        const definedParameter=getFormatterParameters(currentValues);
        // The bound render method is used as a React function component.
        // eslint-disable-next-line @eslint-react/rules-of-hooks, react-hooks/rules-of-hooks
        const uiCache=useRef<Record<string,{plain:Properties,ui:EditableParameterUI}>>({});
        const getUiParam=(plain:Properties)=>{
            const existing=uiCache.current[plain?.name];
            if (existing){
                if (shallowEqual(existing.plain,plain)) return existing.ui;
            }
            const parameter=editableParameterUI.createEditableParameterUI(plain);
            uiCache.current[plain?.name]={plain:plain,ui:parameter};
            return parameter;

        }
        if (!definedParameter || definedParameter.length === 0) {
            if (common.value instanceof Array) common.value=common.value.join(',');
            else if (common.value == undefined) common.value="";
            if (this.readOnly) {
                return <InputReadOnly {...common}/>
            }
            return <Input
                {...common}
                type={'string'}
                onChange={(nv)=>onChange(this.setValue({},nv))}
            />
        }
        const parameterList:EditableParameterUI[]=[];
        let idx=0;
        const currentAsDict:Values={};
        const nameToIdx:Record<string,number>={};
        const current=(common.value||[]) as ScalarValue[];
        let initialAsDict:Values;
        const initial = this.getValue(initialValues) || [];
        if (initialValues) {
            initialAsDict={};
        }
        definedParameter.forEach((dp)=>{
            const pdef=this.getDefault(idx);
            const cv=current[idx];
            const displayName='fmt:'+(dp.displayName||dp.name);
            let plainParam;
            if (pdef !== undefined){
                plainParam={...dp,default:pdef,readOnly:this.readOnly || dp.readOnly,displayName: displayName};
            }
            else{
                plainParam={...dp,readOnly:this.readOnly || dp.readOnly,displayName: displayName};
            }
            nameToIdx[plainParam.name]=idx;
            currentAsDict[plainParam.name]=cv;
            if (initialAsDict) initialAsDict[plainParam.name]=initial[idx];
            parameterList.push(getUiParam(plainParam));
            idx++;
        })

        return <EditableParameterListUI
            parameters={parameterList}
            values={currentAsDict}
            initialValues={initialAsDict}
            onChange={this.readOnly?undefined:(nv)=>{
                const newVal=current.slice(0);
                for (const k in nv){
                    const idx=nameToIdx[k];
                    if (idx !== undefined) newVal[idx]=nv[k] as ScalarValue;
                }
                onChange(this.setValue({},newVal));
            }}
        />
    }

    isChanged(currentValues:Values, initialValues:Values) {
        const old=this.getValue(initialValues);
        const current=this.getValue(currentValues);
        return !shallowEqualArrays(old,current);
    }
}
const defaultWidgetParameters:Record<string,EditableParameter>={
    caption: new EditableStringParameter({name:'caption',description:'the title of the widget'}),
    unit: new EditableStringParameter({name:'unit',description:'The unit to be shown in the title row.\nLeave it empty to use a unit parameter from the formatter if there is one.'}),
    formatterParameters: new FormatterParameterUI({name:'formatterParameters'}),
    value: new EditableKeyParameter({name:'value',description:'The value from the internal data store to be used.\nBe sure to select a matching formatter for this item.',mandatory: true}),
    className: new EditableStringParameter({name:'className',
        description:'Add a CSS class to your widget to be able to style it.\n'+
                     'You can use predefined classes\n'+
                     'or classes defined in your user.css, in a layout or by a plugin.\n'+
                     'Multiple classes can be separated by a space.\n' +
                     'Predefined:\n'+
                     'small: small font\n'+
                     'medium: medium font\n'+
                     'large: large font\n'+
                     'mono: monospace font\n'+
                     'center: center text in widget'}),
    formatter: new EditableSelectParameter({name:'formatter',description:'the formatter to convert your value into the display string',list:()=>{
        const rt=[];
        for (const k in Formatter){
            rt.push({label:k,value:k})
        }
        return rt;
        }})
}

const getFormatterFunction=(value:FormatterWithUnits|ValueContainer|null)=>{
    let formatterFunction:FormatterWithUnits;
    if (typeof (value) === 'function') {
        formatterFunction = value;
    }
    else{
        formatterFunction = Formatter[value as string];
    }
    return formatterFunction;
}

export const getFormatterParameters = (widget: Values|Record<string,any>) => {
    const formatterFunction: FormatterWithUnits = getFormatterFunction(widget?.formatter);
    if (!formatterFunction) return []
    if (Array.isArray(formatterFunction.parameters)) {
        const rt = [];
        for (const p of formatterFunction.parameters) {
            rt.push(editableParameterFactory.createParameterFromPlain(p));
        }
        return rt;
    }
    return []
}
/**
 * the properties we allow to pass to the widget on render
 * only parameters generated by the system - no editables or defaults
 * all of those must be passed during create (or via the store)
 * @type {{}}
 */
export const allowedDynamicProps:Required<DynamicWidgetProps>={
    ...SortablePropsFlags,
    mode: "horizontal",
    visible: true,
    weightPercent:1,
    onClick: ()=>{}
}

const forbiddenEditables={
    storeKeys: true,
    editing: true,
    nightMode: true,
    name: true,
    updateFunction: true,
    translateFunction: true,
    wclass: true,
    handleVisible: true,
    editableParameters: true,
    weight: true,
    ...allowedDynamicProps
}
const fixedStoreKeys={
    nightMode:keys.properties.nightMode,
    editing:keys.gui.global.layoutEditing
}
interface WidgetWrapperProps{
    Widget:React.ElementType,
    wprops:Omit<DynamicProps,"updateFunction">&{updateFunction?:(data:DynamicProps)=>DynamicProps},
    storeKeys:StoreKeys
    dynamic:DynamicWidgetProps;
}
const WidgetWrapper=({Widget,wprops,storeKeys,dynamic}:WidgetWrapperProps)=>{
    const props=useStore(wprops,
        {
            storeKeys:storeKeys,
            updateFunction:wprops.updateFunction?(data)=>{
                const rt=wprops.updateFunction(data)
                //we keep some important parameters independent of the update function
                for (const k in fixedStoreKeys){
                    rt[k]=data[k];
                }
                for (const k in forbiddenEditables){
                    delete rt[k];
                }
                return rt;
            }:undefined
        });
    const {handleVisible,...forward}=props;
    const {visible,weightPercent,dragId, ...dynForward}=dynamic||{}
    const sortable=useAvNavSortable(dragId)
    let isVisible=true;
    if (handleVisible && !Helper.unsetorTrue(visible)) {
        isVisible=false
    }
    let style=undefined
    if (weightPercent != null){
        if (dynamic.mode == "horizontal"){
            style={
                width:weightPercent+"%"
            }
        }
        else{
            style={
                height:weightPercent+"%"
            }
        }
    }
    return <div style={style} className={'widgetWrapper'} {...sortable} data-name={wprops.name}>
        {isVisible && <ResizeContextHolder>
            <Widget {...forward} {...dynForward}/>
        </ResizeContextHolder>
        }
        <div className={'placeHolder widget'} onClick={dynamic.onClick}>
            [{wprops.name}]
        </div>
        </div>
}

function isCompleteWidgetDefinition(def:Partial<WidgetDefinition>): def is WidgetDefinition{
    return typeof def.name === 'string'
}

class WidgetFactory{
    widgetDefinitions: WidgetDescription[];
    editableParametersCache: Record<string,EditableParameterUI[]>;
    private registeredFormatters:Record<string,boolean>;
    constructor(){
        this.createWidget=this.createWidget.bind(this);
        this.widgetDefinitions=[];
        //create a copy of the widget list for adding/removing
        for (let k=0;k<widgetList.length;k++){
            this.widgetDefinitions.push(widgetList[k]);
        }
        this.getAvailableWidgets=this.getAvailableWidgets.bind(this);
        this.editableParametersCache={};
        this.registeredFormatters={};
    }
    /**
     * find a complete widget description
     * @param widget - either a name or a widget description with a name field
     * @param [opt_fallback] if true - get a fallback widget
     * @param [opt_mergeEditables] if true also merge all editable Parameters
     * @returns {*}
     */
    findWidget(widget:WidgetReference,opt_fallback?:boolean,opt_mergeEditables?:boolean):WidgetDescription{
        let e=this.findWidgetDefinition(widget);
        if ( !e ){
            if (! opt_fallback) return;
            e= {wclass: UndefinedWidget,name:null};
            if (typeof(widget)!=='object'){
                e.name=widget;
            }
            else {
                e.name = widget.name;
            }
        }
        const RenderWidget = e.wclass || DirectWidget;
        let widgetPredefines=RenderWidget.predefined;
        if (! (widgetPredefines instanceof Object)) widgetPredefines= {};
        if (! opt_mergeEditables) {
            return {
                ...widgetPredefines, ...e,
                wclass: RenderWidget,
                storeKeys: {...RenderWidget.storeKeys,...widgetPredefines.storeKeys, ...e.storeKeys}
            }
        }
        else{
            return {
                ...widgetPredefines, ...e,
                wclass: RenderWidget,
                storeKeys: {...RenderWidget.storeKeys,...widgetPredefines.storeKeys, ...e.storeKeys},
                editableParameters: {...RenderWidget.editableParameters,...widgetPredefines.editableParameters, ...e.editableParameters}
            }
        }
    }

    /**
     *
     * @param widget
     * @return {EditableParameter[]|undefined}
     */
    getEditableWidgetParameters(widget:WidgetReference):EditableParameterUI[]{
        let name=widget;
        if (name === undefined) return[];
        if (typeof(name) !== 'string'){
            name=name.name;
        }
        const plist=this.editableParametersCache[name];
        if (plist) return plist;
        const widgetData=this.findWidget(widget);
        if (! widgetData) return[];
        const rt:EditableParameterUI[]=[];
        const wClass:Widget=widgetData.wclass;
        const predefined=wClass.predefined||{};
        const classParameters={ ...wClass.editableParameters,...predefined.editableParameters};
        const configParameters=widgetData.editableParameters||{};
        const allParameters={className:true,...classParameters,...configParameters};
        const storeKeys=widgetData.storeKeys; //they are already merged by findWidget
        //do not allow to override those definitions from widget data
        const forbiddenOverrides=['formatter','formatterParameters']
        for (const pname in allParameters){
            if (pname in forbiddenEditables){
                base.log(`forbidden editable ${pname} in ${widgetData.name}`);
                continue;
            }
            let foundEditableParameter;
            const defaultParam=defaultWidgetParameters[pname];
            let classParam=classParameters[pname];
            let finalParam=allParameters[pname];
            if (finalParam === undefined || finalParam === false) continue;
            if (classParam === true) {
                classParam=undefined; //fall through to defaultParam
            }
            if (finalParam === true) {
                finalParam = classParam||defaultParam;
            }
            if (! (finalParam instanceof Object)) {
                //no definition found
                 base.log("invalid parameter definition in widget - only true "+widgetData.name+": "+pname);
                 continue;
            }
            foundEditableParameter=finalParam;
            if (forbiddenOverrides.indexOf(pname) >= 0) {
                //we allow them to come from default or class only
                foundEditableParameter=classParam||defaultParam;
            }
            if (! (foundEditableParameter instanceof  Object)) {
                base.log("invalid parameter definition in widget - no object" + widgetData.name + ": " + pname);
                continue;
            }
            if (! (foundEditableParameter instanceof EditableParameter)) {
                foundEditableParameter=editableParameterFactory.createParameterFromPlain(foundEditableParameter,{name:pname});
            }
            if (defaultParam !== undefined) {
                //if we overwrite a default parameter the type must match!
                if (foundEditableParameter.type !== defaultParam.type) {
                    base.log("invalid default parameter overwrite in widget - different types" + widgetData.name + ": " + pname);
                    continue;
                }
            }
            //do not allow to edit key parameters if they are already provided
            //in the widget definition
            if (foundEditableParameter.type === EditableKeyParameter.TYPE && storeKeys[foundEditableParameter.name]) {
                base.log("cannot edit store key as it is already in the widget definition" + widgetData.name + ": " + pname);
                continue;
            }
            const overrides:Properties={name:pname};
            const defaultv = widgetData[pname];
            if (defaultv !== undefined) {
                //default values from the widget class or from the widget list will win against
                //defaults from the parameter defines
                overrides.default = defaultv;
            }
            if (pname === 'formatter'){
                if (widgetData.formatter) {
                    overrides.readOnly=true;
                }
                if (typeof defaultv === 'function') {
                    //if this is a function
                    //it is intentionally predefined and should not be changed
                    continue;
                }
            }
            if ('render' in foundEditableParameter && typeof foundEditableParameter.render === 'function'){
                rt.push(foundEditableParameter.clone(overrides) as EditableParameterUI);
            }
            else {
                rt.push(editableParameterUI.createEditableParameterUI({...foundEditableParameter, ...overrides}));
            }
        }
        rt.sort((a,b)=>{
            if (a.name === 'formatterParameters' || a.name === 'formatter') return 1;
            if (b.name === 'formatter'  || b.name === 'formatterParameters') return -1;
            return 0;
        })
        this.editableParametersCache[name] = rt;
        return rt;
    }


    /**
     * find the index for a widget
     * @param widget - either a name or a widget description with a name field
     * @returns undefined if not found
     */
    findWidgetDefinition(widget:undefined,replace?:boolean):-1;
    findWidgetDefinition(widget:WidgetReference,replace?:boolean):WidgetDescription;
    findWidgetDefinition(widget:WidgetReference,replace?:boolean):WidgetDescription|-1{
        if (widget === undefined) return -1;
        let search=widget;
        if (typeof(widget) !== "string"){
            search=widget.name;
        }
        else{
            if (replace) throw new Error("findWidgetdefinition needs object for replace");
        }
        if (! search) return;
        for (let i=0;i<this.widgetDefinitions.length;i++) {
            const e = this.widgetDefinitions[i];
            if ((e.name !== undefined && e.name == search ) || (e.caption == search)) {
                if (replace && typeof widget !== 'string'){
                    if (isCompleteWidgetDefinition(widget)) {
                        this.widgetDefinitions[i] = widget;
                    }
                    else{
                        throw new Error("findWidgetDefinition missing name for replace");
                    }
                }
                return e;
            }
        }
    }

    createWidget(props:Partial<WidgetDescription>, opt_properties?:Properties):RenderWidget {
        if (!props.name) return;
        const e = this.findWidget(props.name, true);
        if (!e) {
            return;
        }
        const editables = this.getEditableWidgetParameters(e);
        let filteredProps:Partial<WidgetDescription> = props;
        if (editables) {
            filteredProps = filterByEditables(editables, props);
        }
        const WigdetForRender = e.wclass;
        const mergedProps = {...e, ...filteredProps, ...opt_properties};
        mergedProps.className=Helper.concatsp(e?.className,filteredProps?.className,opt_properties?.className);
        //we need a special handling for the store keys as the simple assign above will not merge them
        const mergedStoreKeys:StoreKeys={};
        [e, filteredProps, opt_properties].forEach((p) => {
            if (p && p.storeKeys) {
                Object.assign(mergedStoreKeys, p.storeKeys);
            }
        });
        delete mergedProps.storeKeys;
        if (mergedProps.key === undefined) mergedProps.key = props.name;
        if (mergedProps.formatter) {
            let ff = getFormatterFunction(mergedProps.formatter);

            if (typeof ff !== 'function') {
                    //return a string indicating a missing formatter
                    ff = () => '?#?#';
            }
            let param = mergedProps.formatterParameters;
            if (typeof (param) === 'string') {
                param = param.split(",");
            }
            if (! param) param=[];
            const fmtParamDef=ff.parameters;
            if (fmtParamDef instanceof Array){
                //check if there is a "unit" fmt param and use it's value
                //as "unit" parameter if not provided
                if (!mergedProps.unit){
                    if (ff.unitFromParameters){
                        mergedProps.unit=ff.unitFromParameters(param);
                    }
                    else {
                        const unitp = findParamValue(fmtParamDef);
                        if (unitp >= 0) {
                            let punit = param[unitp];
                            if (punit === undefined) punit = fmtParamDef[unitp]?.default;
                            mergedProps.unit = punit;
                        }
                    }
                }
            }
            mergedProps.formatter =  (v:unknown)=> {
                return ff.apply(Formatter, [v].concat(param));
            }

        }
        mergedProps.className=Helper.concatsp(mergedProps.className,props.name);
        Object.assign(mergedStoreKeys,fixedStoreKeys);
        delete mergedProps.key
        return (wprops:DynamicWidgetProps)=><WidgetWrapper
            Widget={WigdetForRender}
            wprops={mergedProps}
            storeKeys={mergedStoreKeys}
            dynamic={Helper.filteredAssign(allowedDynamicProps,wprops)}
        />
    }
    getWidget(index:number):WidgetDescription{
        if (index < 0 || index >= this.widgetDefinitions.length) return undefined;
        const el=assign({},this.widgetDefinitions[index]);
        if (el.name === undefined) el.name=el.caption;
        if (el.description === undefined)el.description=el.name;
        return el;
    }
    getAvailableWidgets(filter?:string[]){
        const rt=[];
        for (let i=0;i< this.widgetDefinitions.length;i++){
            const el=this.getWidget(i);
            if (filter instanceof Array && filter.length > 0){
                let type=el.type;
                if (! type && el.wclass) type=el.wclass.name;
                let hasMatch=false;
                let hasInverseMatch=false;
                let hasWhite=false;
                filter.forEach((fe)=>{
                    if (fe === undefined || fe.match(/^ *$/)) return;
                    let fstring=fe;
                    if (fe.indexOf('!') === 0){
                        fstring=fstring.substr(1);
                        if (fstring === type){
                            hasInverseMatch=true;
                        }
                    }
                    else{
                        hasWhite=true;
                        if (fstring === type){
                            hasMatch=true;
                        }
                    }
                })
                if (hasWhite && ! hasMatch) continue;
                if (hasInverseMatch) continue;
            }
            rt.push(el);
        }
        return rt;
    }
    addWidget(definition:WidgetDescription,ignoreExisting?:boolean){
        if (! definition) throw new Error("missing parameter definition");
        if (! definition.name) throw new Error("missing parameter name");
        const existing=this.findWidgetDefinition(definition,ignoreExisting);
        if (existing ) {
            if (! ignoreExisting) throw new Error("widget " + definition.name + " already exists");
        }
        else {
            this.widgetDefinitions.push(definition);
            return definition.name;
        }
    }
    deregisterWidget(name:string){
        let idx=-1;
        for (let i=0;i<this.widgetDefinitions.length;i++) {
            const e = this.widgetDefinitions[i];
            if ((e.name !== undefined && e.name == name ) || (e.caption == name)) {
                idx=i;
                break;
            }
        }
        if (idx >= 0){
            this.widgetDefinitions.splice(idx, 1);
            delete this.editableParametersCache[name];
            return true;
        }
        return false;
    }
    getWidgetFromTypeName(typeName:string):Widget{
        let Rt:Widget=undefined
        switch(typeName){
            case 'radialGauge':
                Rt=GaugeRadial
                break;
            case 'linearGauge':
                Rt=GaugeLinear
                break
            case 'map':
                Rt=MapWidget
                break
        }
        if (Rt){
            const widget=(props:InternalWidgetDefinition)=><Rt {...props}/>
            if ('editableParameters' in Rt) widget.editableParameters=Rt.editableParameters;
            if ('predefined' in Rt) widget.predefined=Rt.predefined;
            return widget;
        }
    }
    registerWidget(description:WidgetDescription,opt_editableParameters?:Record<string,boolean|Properties>){
        const reservedParameters=['wclass','editableParameters'].concat(Object.keys(allowedDynamicProps));
        const forbiddenKeys=['name'].concat(reservedParameters);
        reservedParameters.forEach((p)=>{
            if (description[p]){
                throw new Error("you cannot set the reserved parameter "+p);
            }
        });
        if (description.storeKeys){
            forbiddenKeys.forEach((k)=>{
                if (description.storeKeys[k]){
                    throw new Error("you cannot set the reserved parameter "+k+" as a storeKey");
                }
            })
        }
        const internalDescription={...description};
        if (internalDescription.type){
            internalDescription.wclass=this.getWidgetFromTypeName(internalDescription.type);
            if (! internalDescription.wclass){
                throw new Error("invalid widget type: "+internalDescription.type);
            }
        }
        if (! internalDescription.wclass) {
            if (internalDescription.renderHtml || internalDescription.renderCanvas) {
                //we should use our external widget
                if (internalDescription.renderHtml && typeof(internalDescription.renderHtml) !== 'function') {
                    throw new Error("renderHtml must be a function");
                }
                if (internalDescription.renderCanvas && typeof(internalDescription.renderCanvas) !== 'function') {
                    throw new Error("renderCanvas must be a function");
                }
                internalDescription.wclass = createExternalWidgetWrapper();
            }
            else {
                if (!internalDescription.formatter) {
                    throw new Error("formatter must be set for the default widget");
                }
            }
        }
        if (opt_editableParameters){
            if (! (opt_editableParameters instanceof Object)){
                throw new Error("editable parameters must be an Object");
            }
            for (const name in opt_editableParameters){
                if (Object.keys(forbiddenEditables).indexOf(name) >= 0) {
                    throw new Error(name + " is forbidden as an editable parameter name");
                }
                const ep=opt_editableParameters[name];
                if (! (ep instanceof Object) && ! (ep === true || ep === false)){
                    throw new Error("editable parameters must be Objects or booleans")
                }
                if (ep instanceof Object) {
                    const typeid = EditableParameterTypes[ep.type as keyof typeof EditableParameterTypes];
                    if (typeid === undefined || (typeid as number) >= EditableParameterTypes.UNKNOWN) {
                        throw new Error("invalid editable parameter type " + ep.type + " for " + name);
                    }
                }
            }
            internalDescription.editableParameters=opt_editableParameters;
        }

        return this.addWidget(internalDescription);
    }
    registerFormatter(name:string,formatterFunction:FormatterFunction){
        if (! name) throw new Error("registerFormatter: missing parameter name");
        if (! formatterFunction || (typeof(formatterFunction) !== 'function')){
            throw new Error("registerFormatter("+name+"): missing or invalid formatterFunction");
        }
        if (Formatter[name]){
            throw new Error("registerFormatter("+name+"): formatter already exists");
        }
        Formatter[name]=formatterFunction;
        this.registeredFormatters[name]=true;
        return name;
    }
    deregisterFormatter(name:string){
        if (! this.registeredFormatters[name]){
            throw new Error(`formatter ${name} has not been registered`)
        }
        delete this.registeredFormatters[name];
        delete Formatter[name];
    }

}
const theFactory=new WidgetFactory();

export default  theFactory;
