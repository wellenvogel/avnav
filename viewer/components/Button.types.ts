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
import type {SyntheticEvent} from "react";
import {ButtonBase, UserButton} from "../api/api.interface";
import type {DynamicProps, Options} from "../hoc/Dynamic";
import {PageType} from "../util/pageids";
import {IDialogContext} from "./DialogContext.types";

export interface ButtonEventBase extends SyntheticEvent ,Record<string, any>{}
export interface ButtonEvent extends ButtonEventBase {
    avnav?:{
        dialogContext: IDialogContext;
    }
}
export type ButtonEventHandler=((ev:ButtonEvent)=>void)|((ev:ButtonEvent) => Promise<void>);
export enum ButtonAddonType{
    NONE='none',
    USER_HANDLER='handler',
    CONFIG='config',
    CONFIG_NEW_WINDOW='newWindow'
}
export type ButtonDescription=DynamicButtonProps;
export interface ButtonListProps{
    page?: PageType;
    itemList: ButtonDescription[];
    widthChanged?: (width:number)=>void;
    className?: string;
    buttonsHidden?: boolean;
    shadeCallback?: ()=>void;
}

export interface ButtonProps extends ButtonBase,Options {
    onClick?: ButtonEventHandler;
    className?: string;
    toggle?: boolean|(()=>boolean);
    icon?: string|URL;
    overflow?:boolean;
    editDisable?:boolean;
    editOnly?:boolean;
    children?:React.ReactNode;
    localOnly?:boolean;
    closeDialogs?: boolean;
    isAddon?: ButtonAddonType;
    dataChanged?:(data:ButtonDescription) => void;
    noHover?:boolean;
    setFontSize?:boolean;
}
export interface DynamicButtonProps extends ButtonProps,DynamicProps {}

export const UserButtonProps: Required<UserButton> = {
    disabled: true,
    icon: "",
    name: "",
    onClick(_event: object): void {
    },
    storeKeys: undefined,
    toggle: false,
    updateFunction(_values: object): object {
        return undefined;
    },
    visible: false,
    longText: "",
    localOnly: false,
    iconClass: undefined,
    shortText: undefined,
}