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
import {describe, test, expect, vi, beforeEach} from 'vitest'
import {cleanup, render} from 'vitest-browser-react';
import {WidgetContainer} from "@/components/WidgetContainer.tsx";
import {TestFrame, TestFrameHolder} from "@/tests/browser/mocks.tsx";
import Layouthandler from "@/util/layouthandler.ts";
import {LayoutData} from "@/api/api.interface.ts";
import globalstore from "@/util/globalstore.ts";
import keys from "@/util/keys.ts";

const TESTPAGE='test1'
const TEST_PANEL1='panel1'
const LAYOUT1:LayoutData={
    layoutVersion:'1',
    widgets:{
        [TESTPAGE]:{
            [TEST_PANEL1]:[
                {
                    name:'COG',
                    weight:1
                },
                {
                    name:'SOG',
                    weight: 2
                }
            ]
        }
    }
}

beforeEach(async ()=>{
    await cleanup()
})



describe("simple widget container", () => {
    test("render 2 system widgets and update a value",async ()=>{
        const TestFrame=new TestFrameHolder();
        Layouthandler.setLayoutAndName(LAYOUT1,"testlayout",true)
        globalstore.storeData(keys.nav.gps.course,0)
        const screen=await render(<TestFrame.Render>
            <WidgetContainer page={{location:TESTPAGE}} panelName={TEST_PANEL1}/>
        </TestFrame.Render>)
        const cog=screen.getByCss('.widget.COG')
        const sog=screen.getByCss('.widget.SOG')
        await expect.element(cog).toBeInTheDocument()
        await expect.element(cog.getByCss('.noresize')).toBeInTheDocument()
        //default widget mode
        await expect.element(cog).toHaveClass('horizontal')
        await expect.element(sog).toBeInTheDocument()
        await expect.element(sog.getByCss('.noresize')).toBeInTheDocument()
        await expect.element(cog).toHaveTextContent("000")
        globalstore.storeData(keys.nav.gps.course,100)
        await expect.element(cog).toHaveTextContent("100")
    })
    test("render 2 system widgets with mode gps and weight handling",async ()=>{
        const TestFrame=new TestFrameHolder();
        Layouthandler.setLayoutAndName(LAYOUT1,"testlayout",true)
        globalstore.storeData(keys.nav.gps.course,0)
        const screen=await render(<TestFrame.Render>
            <WidgetContainer page={{location:TESTPAGE}} panelName={TEST_PANEL1} mode={'gps'} useWeight={true}/>
        </TestFrame.Render>)
        screen.debug()
        const cog=screen.getByCss('.widget.COG')
        const sog=screen.getByCss('.widget.SOG')
        await expect.element(cog).toBeInTheDocument()
        //we should have a resize font size
        await expect.element(cog.getByCss('.resize')).toBeInTheDocument()
        const resize=await cog.getByCss('.resize').element()
        expect(resize.style.fontSize).not.toBe('')
        //widget mode gps
        await expect.element(cog).not.toHaveClass('horizontal')
        await expect.element(sog).toBeInTheDocument()
        await expect.element(sog.getByCss('.resize')).toBeInTheDocument()
        await expect.element(cog).toHaveTextContent("000")
        globalstore.storeData(keys.nav.gps.course,100)
        await expect.element(cog).toHaveTextContent("100")
    })
},5000)
 
