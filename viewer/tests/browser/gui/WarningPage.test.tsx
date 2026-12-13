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
import {TestFrameHolder} from "@/tests/browser/mocks.tsx";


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
    })
    await network.enable()
    test("show warning page with test text", async () => {
        fakeText(WARNING_TEXT)
        const screen=await render(<WarningPage  location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />);
        await expect.element(screen.getByText(WARNING_TEXT)).toBeInTheDocument();
        await expect.element(screen.getButton(BT_OK)).toBeInTheDocument()
        await expect.element(screen.getButton(BT_EXIT)).not.toBeInTheDocument();
    })
    test("show warning page with original text", async () => {
        const screen=await render(<WarningPage  location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />);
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
})