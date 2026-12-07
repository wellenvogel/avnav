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
import GeneralButtons from "./GeneralButtons";
import {propsToDefs} from "../components/Button";
import layouthandler from "../util/layouthandler";
// @ts-ignore
import AnchorWatchButton from '../components/AnchorWatchDialog';
import {RawButtonDef as EditPageButton} from "../components/EditPageDialog";
import Dimmer from '../util/dimhandler';
import keys from "../util/keys";
import ButtonDefs from "../components/ButtonDefs";
import globalstore from "../util/globalstore";
import {DynamicButtonProps} from "../components/Button.types";

export const pageButtons:Partial<DynamicButtonProps>&{name:string}[] = [
    ButtonDefs.Gps1,
    ButtonDefs.Gps2,
    ButtonDefs.Gps3,
    ButtonDefs.Gps4,
    ButtonDefs.Gps5,
    ButtonDefs.Gps6,
    ButtonDefs.Gps7,
    ButtonDefs.Gps8,
    ButtonDefs.Gps9,
    ButtonDefs.Gps10,
]

export default ()=>{
    const num=globalstore.getData(keys.properties.dashboardNum);
    const btProps:DynamicButtonProps[]=[
        {
            ...ButtonDefs.Cancel,
            localOnly: true
        },
        AnchorWatchButton(),
    ];
    const layoutStoreKeys=layouthandler.getStoreKeys();
    for (let idx=1;idx<=num;idx++){
        btProps.push({
            ...pageButtons[idx-1],
            overflow:true,
            storeKeys: {
                ...layoutStoreKeys,
                pageNum: keys.gui.gpspage.pageNumber,
                editing: keys.gui.global.layoutEditing,
                sequence: keys.gui.global.layoutSequence
            },
            updateFunction:(state:Record<string,any>)=>{
                return {
                    toggle: state.pageNum === idx,
                    visible: layouthandler.hasDashboard(idx)
                }
            }
        })
    }
    return GeneralButtons.concat(propsToDefs(
        btProps.concat([
        EditPageButton,
        Dimmer.buttonDef(keys.properties.showDimGpsPage),
    ])))
}

