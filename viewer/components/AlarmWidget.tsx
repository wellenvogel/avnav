/**
 * Created by andreas on 23.02.16.
 */

import React from "react";
import keys, {AlarmShowMode} from '../util/keys';
import {useKeyEventHandler} from '../util/UiHelper';
import AlarmHandler, {Alarm} from '../nav/alarmhandler';
import {WidgetFrame} from "./WidgetBase";
import {KeyComponents} from "../util/keyhandler";
import {IWidgetProps} from "../util/types";
import {DBCancel, DialogButtons, DialogFrame, showDialog} from "./OverlayDialog";
import ItemList from "./ItemList";
import {ListItem, ListMainSlot, ListSlot} from "./ListItems";
import ButtonDefs from "./ButtonDefs";
import {useDialogContext, useStoreState} from "./exports";
import globalstore from "../util/globalstore";
import Button from "./Button";
import {StatusIcon, StatusIconType} from "./Icons";

const alarmStatus=(alarm?:Alarm):StatusIconType=>{
    if (alarm?.category === 'critical') return 'red'
    if (alarm?.category === 'info') return 'yellow';
    if (alarm?.category === 'alarm') return 'orange';
    return 'grey';
}

const ActiveAlarm=(props:Alarm)=>{
    return <ListItem
        onClick={()=>{
            clearAlarms(props.alarm);
        }}>
        <ListSlot>
            <StatusIcon type={alarmStatus(props)}/>
        </ListSlot>
        <ListMainSlot
            primary={props.message||props.alarm}
            secondary={props.message?props.alarm:''}
        />
        <ListSlot text={props.external?props.external+"":"AvNav"} className={'alarmSource'}>
            <div className={"alarmCategory"}>{props.category}</div>
        </ListSlot>
        <ListSlot>
            <Button className={'smallButton'}
                    {...ButtonDefs.DBClear}
            ></Button>
        </ListSlot>
    </ListItem>
}
interface AlarmDialogProps{
    clearFunction:(name?:string) => void,
}

const AlarmDialog=(props:AlarmDialogProps) => {
    const [alarms]=useStoreState(STORE_KEYS.alarmInfo);
    const dialogContext = useDialogContext();
    const activeAlarms= AlarmHandler.sortedActiveAlarms(alarms);
    if (!activeAlarms || activeAlarms.length < 1) {
        dialogContext.closeDialog();
        return null;
    }
    return <DialogFrame className={'AlarmDialog'} title={'Alarms'}>
        <ItemList itemList={activeAlarms}
                  itemClass={ActiveAlarm}></ItemList>
        <DialogButtons buttonList={[
            {
                ...ButtonDefs.DBClear,
                onClick: ()=>{ props.clearFunction()}
            },
            DBCancel()
        ]}/>
    </DialogFrame>
}
const STORE_KEYS={
    alarmInfo: keys.nav.alarms.all,
    isEditing: keys.gui.global.layoutEditing,
    disabled: keys.gui.global.preventAlarms,
    showMode: keys.properties.alarmShowMode
};
interface AlarmWidgetProps extends IWidgetProps,
    Record<keyof typeof STORE_KEYS,any>
{
}
const clearAlarms=(name?:string)=>{
    const alarms:Alarm[]=globalstore.getData(STORE_KEYS.alarmInfo);
    if (! alarms) return;
    for (const alarm of Object.values(alarms)) {
        if (!name || alarm.alarm == name) AlarmHandler.stopAlarm(alarm.alarm)
    }
}
interface ContentProps{
    alarmText:string;
    more?:boolean;
    status:StatusIconType
}
const Content = (props:ContentProps) => {
    const dialogContext=useDialogContext();
    if (!props.alarmText) return null;
    return <div className={'rowBase'}
                onClick={(event ) =>{
                    event.stopPropagation();
                    showDialog(dialogContext,()=><AlarmDialog clearFunction={
                        ()=>clearAlarms()
                    }/>);
                }}>
        <StatusIcon type={props.status}/>
        <div className="alarmInfo">
            <span className={'value'}> {props.alarmText}</span>
            {props.more && <span className={'more'}>...</span> }
        </div>
    </div>
}
//TODO: compare alarm info correctly
const AlarmWidget = (props:AlarmWidgetProps) => {
    useKeyEventHandler({name: 'stop'}, KeyComponents.ALARM,()=>{
        clearAlarms();
    });
    if (props.disabled) return null;
    let alarmText:string = undefined;
    let more:boolean = false;
    let list:Alarm[]=[]
    if (props.alarmInfo) {
        list = AlarmHandler.sortedActiveAlarms(props.alarmInfo)
        for (const al of list){
            if (alarmText) {
                more=true;
                break;
            } else {
                if (props.showMode === AlarmShowMode.both){
                    alarmText=al.alarm+"\n"+(al.message||'')
                }
                else if (props.showMode === AlarmShowMode.message){
                    alarmText=al.message||al.alarm
                }
                else {
                    alarmText = al.alarm;
                }
            }
        }
    }
    let hidden=props.hidden;
    if (! alarmText){
        if (! props.isEditing || ! props.mode) hidden=true
    }
    let status:StatusIconType='grey';
    if (list && list.length > 0) {
        status=alarmStatus(list[0]);
    }
    return (
        <WidgetFrame
            hidden={hidden}
            {...props}
            addClass="alarmWidget"
            caption="Alarm"
            unit={undefined}
        >
            <Content alarmText={alarmText} status={status} more={more}/>
        </WidgetFrame>
    );
}

AlarmWidget.storeKeys = STORE_KEYS;

export default AlarmWidget;
