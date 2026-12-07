import React, {useState} from 'react';
import LayoutHandler, {LAYOUT_OPTIONS, LayoutOptionArray, LayoutOptionFlags, LayoutPage} from '../util/layouthandler';
import {DialogButtons, DialogFrame, showDialog} from './OverlayDialog';
import {Checkbox} from './Inputs';
import DB from './DialogButton';
// @ts-ignore
import cloneDeep from "clone-deep";
// @ts-ignore
import {HelpButton,EditableParameterListUI} from './EditableParameterUI';
import {IDialogContext} from "./DialogContext";
import ButtonDefs from "./ButtonDefs";
import Helper from "../util/helper";
import globalstore from "../util/globalstore";
import keys from "../util/keys";
import {TEditableParameterUI} from "./ParameterDialog";
import {shallowEqual} from "shallow-equal";

interface OptionCombination{
    display:string,
    options:LayoutOptionArray,
    active?:boolean,
}
const OPTION_COMBINATIONS:OptionCombination[] = [
    {
        display: 'default',
        options: []
    },
    {
        display: 'small',
        options: [LAYOUT_OPTIONS.SMALL]
    },
    {
        display: 'anchor',
        options: [LAYOUT_OPTIONS.ANCHOR]
    },
    {
        display: 'anchor+small',
        options: [LAYOUT_OPTIONS.ANCHOR,LAYOUT_OPTIONS.SMALL]
    }
];


const writeToLayoutHandler=(page:string,panel:string,combinations:OptionCombination[],checkOnly?:boolean):boolean => {
    if (! combinations) return false;
    //1.find if we have changes
    if (checkOnly) {
        for (const combination of combinations) {
            const panelName = LayoutHandler.getPanelNameForCombination(panel, combination.options)
            const data = LayoutHandler.getDirectPanelData(page, panelName);
            const hasChanges = !!data !== combination.active;
            if (hasChanges) return true;
        }
        return false;
    }
    for (const combination of combinations) {
        const panelName = LayoutHandler.getPanelNameForCombination(panel, combination.options)
        if (!combination.active) {
            LayoutHandler.removePanel(page, panelName);
        } else {
            LayoutHandler.getDirectPanelData(page, panelName, true);
        }
    }
    return false;
}
/**
 * find the index in an option combination list that the layout handler will use
 * considering the current flag settings
 * @param currentOptions
 * @param combinations
 */
const findUsedIndex=(
                     currentOptions:LayoutOptionFlags,combinations:OptionCombination[])=>{
    if (! combinations) return -1;
    const candidates=LayoutHandler.buildCandidateOptions(currentOptions);
    for (const candidate of candidates) {
        for (let i = 0; i < combinations.length; i++) {
            if (combinations[i].active && combinationEqual(candidate, combinations[i].options)) return i
        }
    }
    if (!combinations[0].active) return -1;
    return 0;
}


const getFilteredOptions=(handledOptions:LAYOUT_OPTIONS[],combinations:OptionCombination[])=>{
    const rt:OptionCombination[]=[];
    if (! combinations) return rt;
    for (const combination of combinations) {
        let matches=true;
        for (const option of combination.options) {
            if (handledOptions.indexOf(option)<0){
                matches=false;
                break;
            }
        }
        if (matches){
            rt.push(combination);
        }
    }
    return rt;
};

const combinationEqual=(coma:LayoutOptionArray,comb:LayoutOptionArray)=>{
    if (comb == null) {
        return !coma.length
    }
    for (const o of comb){
        if (coma.indexOf(o) < 0) return false;
    }
    for (const o of coma){
        if (comb.indexOf(o) < 0) return false;
    }
    return true
}
interface PanelDisplayProps{
    combinations:OptionCombination[];
    currentOtions:LayoutOptionFlags;
    name:string;
    onChange:(value:number) => void;
}
const PanelDisplay=(props:PanelDisplayProps)=>{
    const usedIndex=findUsedIndex(props.currentOtions,props.combinations);
    return <div className={"editPanel "+props.name} key={props.name.replace(/  */,'')}>
        <span className="label">{props.name}</span>
        <div className="combinationFrame">
            { props.combinations.map((combination,index)=>{
                return(
                    <Checkbox className={Helper.concatsp("combinationSelect",(usedIndex == index)?'selectedItem':undefined)}
                              onClick={()=>{props.onChange(index)}}
                              key={combination.display}
                              label={combination.display}
                              value={props.combinations[index].active}
                    />
                )
            })}
        </div>
    </div>
}

export interface EditPageDialogProps{
    title?: string,
    page: LayoutPage,
    panelNames: string[],
    handledOptions?: LAYOUT_OPTIONS[],
    parameters?: TEditableParameterUI[],
    pvalues?:Record<string, any>,
    updateValues?:(values:Record<string, any>) => void,
};

const buildHelp=(options:LAYOUT_OPTIONS[])=>{
    const conditionHelp={
        [LAYOUT_OPTIONS.SMALL]:'Layout if in portrait mode. This mode is assumed when the width is below '+
                        globalstore.getData(keys.properties.smallBreak)+"px. You can change this in the Display settings (general).",
        [LAYOUT_OPTIONS.ANCHOR]:'Layout if the anchor watch is active'
    }
    let rt= 'In this dialog you can define which panels should be visible in which conditions '+
        'and whether they have a common layout or a different layout for each condition.\n'+
        'In the conditions section you select for which condition you would like to modify the layout.\n'+
        'Remark: During layout editing those conditions will not automatically being set - you need to change them in this dialog.\n'+
        'Below at the Panel section you select for which of the condition combinations you will have a different layout.\n'+
        'The combination that will be used for the current conditions is marked grey.\n'+
        '\nConditions and their meaning:\n';
    for (const opt of options){
        const ohelp=conditionHelp[opt];
        if (ohelp){
            rt+=`${opt}:  ${ohelp}\n\n`;
        }
    }
    return rt;

}

interface PanelDescription{
    name:string;
    combinations:OptionCombination[];
}
const getPanelList=(page:string,names:string[],handled:LayoutOptionArray)=>{
    const rt:PanelDescription[]=[];
    const combinations=getFilteredOptions(handled,OPTION_COMBINATIONS);
    for (const panel of names){
        const panelEntry:PanelDescription={
            name:panel,
            combinations:cloneDeep(combinations),
        }
        for (const combination of panelEntry.combinations) {
            const active = !!LayoutHandler.getDirectPanelData(page, LayoutHandler.getPanelNameForCombination(panel,combination.options));
            combination.active = active;
        }
        rt.push(panelEntry);
    }
    return rt;
}

const getLayoutPage=(page: LayoutPage):string=>{
    if (typeof page === 'object'){
        return page.layoutPage;
    }
    if (typeof page === 'string'){
        return page;
    }
    return "unknown";
}

const EditPageDialog=(props:EditPageDialogProps)=>{
        const pageName=getLayoutPage(props.page)
        const [currentOptions,setCurrentOptions]=useState(LayoutHandler.getOptionValues(props.handledOptions));
        const [panelList,setPanelList]=useState(getPanelList(pageName,props.panelNames,props.handledOptions));
        const [values,setValues]=useState(props.pvalues||{});

    const setMode=(option:LAYOUT_OPTIONS)=>{
        setCurrentOptions((old)=>{
            const rt={...old};
            rt[option]=!old[option]
            return rt;
        })
    }
    let dataValid=true;
    if (props.parameters) {
        props.parameters.forEach((parameter) => {
            if (!parameter.checkConditions(values,props.parameters)) return;
            if (parameter.hasError(values || {})) {
                dataValid = false;
            }
        })
    }
        return (
            <DialogFrame className="selectDialog editPageDialog" title={props.title}>
                <div className="info"><span className="label">Page:</span>{pageName}</div>
                {props.parameters && <EditableParameterListUI
                    values={values}
                    parameters={props.parameters}
                    initialValues={props.pvalues||{}}
                    onChange={(nv:any)=>{
                        setValues({...values,...nv});
                    }}
                />
                }
                <div className="selectCurrent" >
                    <div className="currentHeadline">Current Conditions</div>
                    <div className={'dialogRow'}>
                    {props.handledOptions.map((option)=>{
                            return(
                                <Checkbox className="modeSelect"
                                          dialogRow={true}
                                          onClick={()=>{setMode(option)}}
                                          key={option}
                                          label={option}
                                          value={currentOptions[option]}  />

                                )
                            }
                    )}
                        <HelpButton description={buildHelp(props.handledOptions)}/>
                    </div>
                </div>
                <div className="panelList">
                    <div className="panelHeadline">Panel Configurations</div>
                {panelList.map((panel,pidx)=>{
                    return <PanelDisplay
                        key={panel.name}
                        combinations={panel.combinations}
                        currentOtions={currentOptions}
                        name={panel.name}
                        onChange={(idx)=>{
                            const nv=cloneDeep(panelList);
                            nv[pidx].combinations[idx].active=!nv[pidx].combinations[idx].active;
                            setPanelList(nv);
                        }}/>
                })}
                </div>
                <DialogButtons>
                    <DB {...ButtonDefs.DBCancel}/>
                    <DB {...ButtonDefs.DBOk}
                        onClick={()=>{
                            let hasChanges=false;
                            for (const pn in panelList){
                                const panel=panelList[pn];
                                hasChanges=writeToLayoutHandler(pageName,panel.name,panel.combinations,true);
                                if (hasChanges)break;
                            }
                            if (! hasChanges){
                                const oldOptions=LayoutHandler.getOptionValues(props.handledOptions);
                                if (! shallowEqual(oldOptions,currentOptions)){
                                    hasChanges=true;
                                }
                            }
                            if (hasChanges) {
                                LayoutHandler.withTransaction(props.page,
                                    (handler)=>{
                                        handler.savePanelConfig(props.page);
                                        for (const pn in panelList){
                                            const panel=panelList[pn];
                                            writeToLayoutHandler(pageName,panel.name,panel.combinations);
                                            LayoutHandler.setTemporaryOptionValues(currentOptions);
                                        }
                                        return true;
                                    })
                            }
                            if (props.updateValues) props.updateValues(values);
                    }}
                        disabled={!dataValid}
                    />

                </DialogButtons>
            </DialogFrame>
        );
}


/**
 *
 * @param pagename
 * @param panelnames
 * @param handledOptions
 * @param opt_dialogContext
 * @return {boolean}
 */
export const createDialog=(pagename:LayoutPage,panelnames:string[],
                             handledOptions:LAYOUT_OPTIONS[],
                             opt_dialogContext?:IDialogContext)=>{
    if (! LayoutHandler.isEditing()) return false;
    showDialog(opt_dialogContext,(props)=> {
        return <EditPageDialog
            {...props}
            title="Edit Page Layout"
            page={pagename}
            panelNames={panelnames}
            handledOptions={handledOptions}
            />
    });
    return true;
};

export const RawButtonDef={
        ...ButtonDefs.EditPage,
        editOnly: true,
        visible: true,
};

export default  EditPageDialog;