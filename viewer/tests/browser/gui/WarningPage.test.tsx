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
import React from 'react'
import { render } from 'vitest-browser-react'
import { expect, test,describe,vi, beforeEach,afterEach } from 'vitest'
import {network} from 'virtual:msw'
import { http, HttpResponse } from 'msw/http'
import WarningPage from '@/gui/WarningPage'
import {PAGEIDS} from "@/util/pageids";
import ButtonDefs from '@/components/ButtonDefs'
import {mockApiCalls, msg, returnApiOk} from "@/tests/browser/mocks.tsx";
import globalstore from "@/util/globalstore.ts";
import keys, {KeyHelper} from "@/util/keys.ts";
import {TestFrameHolder} from "@/tests/mocks.tsx";


beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers(); // Wichtig: Setzt Timer nach dem Test zurück
    network.resetHandlers()
});

const fakeText=(txt:string)=>{
    network.use(
        http.get('../static/warning.html',()=>{
            return HttpResponse.text(txt)
        })
    )
}
const BT_EXIT=ButtonDefs.MainExit.name
const BT_OK="WarningOK"

describe("WarningPage", async () => {
    const WARNING_TEXT="TestWarning"
    network.configure({
        onUnhandledFrame:'error'
    })
    await network.enable()
    test("show warning page with test text", async () => {
        fakeText(WARNING_TEXT)
        const TestFrame=new TestFrameHolder()
        const screen=await render(<TestFrame.Render>
            <WarningPage  location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />
            </TestFrame.Render>
            );
        await expect.element(screen.getByText(WARNING_TEXT)).toBeInTheDocument();
        await expect.element(screen.getButton(BT_OK)).toBeInTheDocument()
        await expect.element(screen.getButton(BT_EXIT)).not.toBeInTheDocument();
    })
    test("show warning page with original text", async () => {
        const TestFrame=new TestFrameHolder()
        const screen=await render(<TestFrame.Render>
                <WarningPage  location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />
            </TestFrame.Render>
        );
        await expect.element(screen.getByText("Important Hint")).toBeInTheDocument();
    })
    test("warning page ok should go to navpage", async () => {
        fakeText(WARNING_TEXT)
        const testFrame=new TestFrameHolder();
        const historySpy=vi.spyOn(testFrame.history,'replace')
        const screen=await render(
            <testFrame.Render>
                <WarningPage  location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />
            </testFrame.Render>
        );
        await expect.element(screen.getByText(WARNING_TEXT)).toBeInTheDocument();
        const ok=screen.getButton(BT_OK);
        await expect.element(ok).toBeInTheDocument()
        await expect.element(screen.getButton(BT_EXIT)).not.toBeInTheDocument();
        await ok.click()
        //select layout dialog should come up
        await expect.element(screen.getByText("select layout")).toBeInTheDocument();
        const dialogOk=screen.getDialogButton("DBOk")
        await dialogOk.click()
        await expect.element(dialogOk).not.toBeInTheDocument();
        expect(historySpy).toHaveBeenCalledExactlyOnceWith(PAGEIDS.NAV,{initial:true})
        expect(testFrame.historyCallback).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({location:PAGEIDS.NAV,options:{initial:true}}),
            expect.anything())
    })
    test("warning page should show settings dialog when multiple settings are present", async () => {
        const S_SYS="system.settings1"
        const S_USER="user.settings2"
        const S_USER_CONTENT=JSON.stringify(
        {
            "settingsVersion": 1,
            "properties": {
            "bearingColor": "white"
                }

        })
        mockApiCalls(
            {
            parameters:{
                command:'list',
                type:'settings'
            },
            return: returnApiOk({
                items: [
                    {name:S_SYS},
                    {name:S_USER},
                ]
            })
            },
            {
                parameters:{
                    command:'download',
                    type:'settings'
                },
                return: ()=>HttpResponse.text(S_USER_CONTENT)
            }
            )
        fakeText(WARNING_TEXT)
        const testFrame=new TestFrameHolder();
        globalstore.storeData(keys.gui.capabilities.uploadSettings,true)
        const screen=await render(
            <testFrame.Render>
                <WarningPage  location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />
            </testFrame.Render>
        );
        await expect.element(screen.getByText(WARNING_TEXT)).toBeInTheDocument();
        await screen.getButton(BT_OK).click()
        //the settings dialog should show our settings list
        const settings=screen.getByText(S_USER)
        await expect.element(settings).toBeInTheDocument()
        await expect.element(screen.getByText(S_SYS)).toBeInTheDocument()
        //we select the user entry
        await settings.click()
        //setting should have been loaded succesfully - activate dialog
        await expect.element(screen.getByText("Activate settings")).toBeInTheDocument()
        const bt=screen.getDialogButton(ButtonDefs.DBOk.name)
        await bt.click()
        //wait for the dialog to disappear
        await expect.element(bt).not.toBeInTheDocument()
        //should have navigated to navpage
        expect(testFrame.historyCallback).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({location:PAGEIDS.NAV,options:{initial:true}}),
            expect.anything())

    })
    test("warning page should show a layout selection dialog when multiple layouts are present", async () => {
        const L_USER="user.layout1"
        const L_SYS="system.modern"
        const L_USER_CONTENT=JSON.stringify({
            layoutVersion:1,
            widgets:{}
        })
        const initialLayoutName=KeyHelper.getPropertyDescriptions()[keys.properties.layoutName]?.defaultv as string
        expect(initialLayoutName).not.toBeNull()
        mockApiCalls(
            {
                parameters:{
                    command:'list',
                    type:'settings'
                },
                return: returnApiOk({
                    items: [
                    ]
                })
            },
            {
                parameters:{
                    command:'list',
                    type:'layout'
                },
                return: returnApiOk({
                    items: [
                        {name:L_USER},
                        {name:L_SYS},
                    ]
                })
            },
            {
                parameters:{
                    command:'download',
                    type:'layout'
                },
                return: ()=>HttpResponse.text(L_USER_CONTENT)
            }
        )
        fakeText(WARNING_TEXT)
        const testFrame=new TestFrameHolder();
        globalstore.storeData(keys.gui.capabilities.uploadSettings,true)
        globalstore.storeData(keys.gui.capabilities.uploadLayout,true)
        const screen=await render(
            <testFrame.Render>
                <WarningPage  location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />
            </testFrame.Render>
        );
        await expect.element(screen.getByText(WARNING_TEXT)).toBeInTheDocument();
        await screen.getButton(BT_OK).click()
        //the select layout dialogs should be shown
        await expect.element(screen.getByText("Select Layout")).toBeInTheDocument()
        const currentLayout=screen.getByText(initialLayoutName);
        await expect.element(currentLayout).toBeInTheDocument();
        await currentLayout.click()
        //select list should come up
        const eluser=screen.getByText(L_USER);
        await expect.element(eluser).toBeInTheDocument()
        await eluser.click()
        //wait for the select list to close
        await expect.element(screen.getByCss('.selectDialog')).not.toBeInTheDocument()
        //close the select layout dialog
        await screen.getDialogButton(ButtonDefs.DBOk.name).click()
        //wait for dialogs to disappear
        await expect.element(screen.getByCss('.dialog')).not.toBeInTheDocument()
        //page should change to navpage
        expect(testFrame.historyCallback).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({location:PAGEIDS.NAV,options:{initial:true}}),
            expect.anything())

    })
},5000)
