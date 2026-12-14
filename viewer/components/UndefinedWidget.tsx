/**
 * Created by andreas on 23.02.16.
 */

import React from "react";
import {WidgetFrame, WidgetFrameProps} from "./WidgetBase";
import {WidgetProps} from "../util/types";

const UndefinedWidget=(props:WidgetFrameProps)=>{
    return (
        <WidgetFrame {...props} addClass="undefinedWidget" caption="Undefined Widget">
            <div className='widgetData'>
                {props.name}
            </div>
        </WidgetFrame>
        );
    }

UndefinedWidget.propTypes={
    ...WidgetProps
};


export default UndefinedWidget;