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
import {describe, test, expect, vi, beforeEach, onTestFinished} from 'vitest'
import {cleanup, render} from 'vitest-browser-react';
import {WidgetContainer} from "@/components/WidgetContainer.tsx";
import {TestFrame, TestFrameHolder} from "@/tests/browser/mocks.tsx";
import Layouthandler from "@/util/layouthandler.ts";
import {LayoutData, WidgetDefinition} from "@/api/api.interface.ts";
import globalstore from "@/util/globalstore.ts";
import keys from "@/util/keys.ts";
import WidgetFactory from "@/components/WidgetFactory.tsx";
import {fireEvent} from "@testing-library/react";
import {userEvent} from "@vitest/browser/context";
import {getav} from "@/util/helper.ts";

const TESTPAGE='test1'
const TEST_PANEL1='panel1'
const TEST_PANEL_CUSTOM='custom'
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
            ],
            [TEST_PANEL_CUSTOM]:[
                {
                    name:'custom',
                    weight: 3
                },
                {
                    name:'SOG'
                }
            ]
        }
    }
}

beforeEach(async ()=>{
    await cleanup()
    globalstore["clear"]()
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
    test("do not recreate widgets on re-render",async ()=>{
        const customWidget:WidgetDefinition={
            name:'custom',
            renderHtml:(_props,ctx)=>`Custom ${ctx.value}`,
            initFunction:vi.fn((ctx)=>{ctx.value=42}),
            finalizeFunction:vi.fn()
        }
        onTestFinished(()=>{
            WidgetFactory.deregisterWidget(customWidget.name)
        })
        const TestFrame=new TestFrameHolder();
        Layouthandler.setLayoutAndName(LAYOUT1,"testlayout",true)
        globalstore.storeData(keys.nav.gps.course,0)
        WidgetFactory.registerWidget(customWidget)
        const screen=await render(<TestFrame.Render>
            <WidgetContainer page={{location:TESTPAGE}} panelName={TEST_PANEL_CUSTOM} mode={'gps'} useWeight={true}/>
        </TestFrame.Render>)
        const custom=screen.getByCss('.widget.custom')
        await expect.element(custom).toBeInTheDocument()
        await expect.element(custom.getByText("Custom 42")).toBeInTheDocument()
        expect(customWidget.initFunction).toHaveBeenCalledOnce()
        await screen.rerender(<TestFrame.Render>
            <WidgetContainer page={{location:TESTPAGE}} panelName={TEST_PANEL_CUSTOM} mode={'gps'} useWeight={true}/>
        </TestFrame.Render>)
        const custom2=screen.getByCss('.widget.custom')
        await expect.element(custom2).toBeInTheDocument()
        await expect.element(custom2.getByText("Custom 42")).toBeInTheDocument()
        expect(customWidget.initFunction).toHaveBeenCalledOnce()
        await screen.unmount()
        expect(customWidget.finalizeFunction).toHaveBeenCalledOnce()
    })
    test('item click in normal mode must contain the widget data',async ()=>{
        const TestFrame=new TestFrameHolder();
        const onClick=vi.fn()
        Layouthandler.setLayoutAndName(LAYOUT1,"testlayout",true)
        globalstore.storeData(keys.nav.gps.course,0)
        const screen=await render(<TestFrame.Render>
            <WidgetContainer page={{location:TESTPAGE}} panelName={TEST_PANEL1} onItemClick={onClick}/>
        </TestFrame.Render>)
        const sog=screen.getByCss('.widget.SOG')
        await expect.element(sog).toBeInTheDocument()
        await sog.click()
        expect (onClick).toHaveBeenCalledOnce()
        const item=getav(onClick.mock.calls[0][0])?.item
        expect(item).not.toBeNullable()
        expect(item.name).toEqual('SOG')
    })
},5000)

describe("editlayout widget container",()=>{
    test("edit COG widget",async ()=>{
        const TestFrame=new TestFrameHolder();
        const name="user.editLayout"
        Layouthandler.setLayoutAndName(LAYOUT1,name,true)
        globalstore.storeData(keys.nav.gps.course,0)
        const screen=await render(<TestFrame.Render>
            <WidgetContainer page={{location:TESTPAGE}} panelName={TEST_PANEL1} />
        </TestFrame.Render>)
        const cog=screen.getByCss('.widget.COG')
        await expect.element(cog).toBeInTheDocument()
        Layouthandler.startEditing(name)
        await cog.click()
        await expect.element(screen.getByCss('.dialog.editWidgetDialog')).toBeInTheDocument()
        const caption=screen.getByCss('.editParam.caption input')
        await expect.element(caption).toBeInTheDocument()
        await expect.element(caption).toHaveValue('COG')
        await caption.fill("TestCOG")
        const dialogOk=screen.getDialogButton("DBUpdate")
        await dialogOk.click()
        await expect.element(screen.getByCss('.widget.COG .infoLeft')).toHaveTextContent('TestCOG')
        expect(Layouthandler.getLayout().widgets[TESTPAGE][TEST_PANEL1][0].caption).toEqual('TestCOG')
        Layouthandler.revertAction()
        await expect.element(screen.getByCss('.widget.COG .infoLeft')).toHaveTextContent(/^COG$/)
    })
},5000)

describe("widget container editing integration", () => {
    const LEFT = "bottomLeft"
    const RIGHT = "bottomRight"
    const initialSource = ["COG", "SOG", "BRG"]
    const initialTarget = ["DST", "VMG"]

    const namesInLayout = (panel: string) =>
        Layouthandler.getLayout().widgets[TESTPAGE][panel].map(widget => widget.name)

    const displayedNames = (container: Element) =>
        Array.from(container.querySelectorAll(".widgetWrapper"))
            .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
            .map(widget => widget.getAttribute("data-name"))

    const checkOrder = async (container: Element, panel: string, expected: string[], reverse: boolean) => {
        await expect.poll(() => namesInLayout(panel)).toEqual(expected)
        await expect.poll(() => displayedNames(container)).toEqual(reverse ? [...expected].reverse() : expected)
    }

    const setup = async (reverse: boolean) => {
        const source = reverse ? LEFT : RIGHT
        const target = reverse ? RIGHT : LEFT
        const layout: LayoutData = {
            layoutVersion: "1",
            widgets: {
                [TESTPAGE]: {
                    [source]: initialSource.map(name => ({name})),
                    [target]: initialTarget.map(name => ({name}))
                }
            }
        }
        const frame = new TestFrameHolder()
        const name = "user.editLayout"
        Layouthandler.setLayoutAndName(layout, name, true)
        Layouthandler.startEditing(name)
        const screen = await render(<frame.Render>
            <div className="mapPage editing">
                <div className="bottomSection">
                    <WidgetContainer page={{location: TESTPAGE}} panelName={LEFT} reverse/>
                    <WidgetContainer page={{location: TESTPAGE}} panelName={RIGHT}/>
                </div>
            </div>
        </frame.Render>)
        return {
            screen,
            source,
            target,
            sourceContainer: screen.getByCss(`.widgetContainer.${source}`),
            targetContainer: screen.getByCss(`.widgetContainer.${target}`)
        }
    }

    for (const reverse of [false, true]) {
        const mode = reverse ? "reverse" : "normal"

        for (const position of ["beginning", "end"] as const) {
            test(`adds at the layout ${position} in ${mode} mode`, async () => {
                const {screen, source, sourceContainer} = await setup(reverse)
                if (position === "beginning") {
                    await sourceContainer.getByCss(".widget.COG").click()
                }
                else {
                    fireEvent.click(sourceContainer.element())
                }
                await expect.element(screen.getByCss(".dialogTitle")).toHaveTextContent("Select Widget")
                await screen.getByCss(".selectElement .input").click()
                await screen.getByText("STW", {exact: true}).click()
                await screen.getDialogButton(position === "beginning" ? "DBBefore" : "DBInsert").click()

                const expected = position === "beginning"
                    ? ["STW", ...initialSource]
                    : [...initialSource, "STW"]
                await checkOrder(sourceContainer.element(), source, expected, reverse)
            })

            test(`removes the widget at the layout ${position} in ${mode} mode`, async () => {
                const {screen, source, sourceContainer} = await setup(reverse)
                const selected = position === "beginning" ? "COG" : "BRG"
                await sourceContainer.getByCss(`.widget.${selected}`).click()
                await screen.getDialogButton("DBDelete").click()

                const expected = position === "beginning" ? ["SOG", "BRG"] : ["COG", "SOG"]
                await checkOrder(sourceContainer.element(), source, expected, reverse)
            })
        }

        for (const move of [
            {from: "COG", to: "BRG", expected: ["SOG", "BRG", "COG"]},
            {from: "BRG", to: "COG", expected: ["BRG", "COG", "SOG"]}
        ]) {
            test(`drags ${move.from} to ${move.to} in ${mode} mode`, async () => {
                const {source, sourceContainer} = await setup(reverse)
                await userEvent.dragAndDrop(
                    sourceContainer.getByCss(`.widget.${move.from}`),
                    sourceContainer.getByCss(`.widget.${move.to}`)
                )
                await checkOrder(sourceContainer.element(), source, move.expected, reverse)
            })
        }

        test(`moves a widget between containers in ${mode} mode`, async () => {
            const {source, target, sourceContainer, targetContainer} = await setup(reverse)
            await userEvent.dragAndDrop(
                sourceContainer.getByCss(".widget.SOG"),
                targetContainer.getByCss(".widget.VMG")
            )
            await checkOrder(sourceContainer.element(), source, ["COG", "BRG"], reverse)
            await checkOrder(targetContainer.element(), target, ["DST", "SOG", "VMG"], !reverse)
        })
    }

    test("moves the first layout widget past the last widget in a reverse container", async () => {
        const {source, sourceContainer} = await setup(true)
        const dragged = sourceContainer.getByCss('.widgetWrapper[data-name="COG"]')
        const last = sourceContainer.getByCss('.widgetWrapper[data-name="BRG"]')
        const draggedRect = dragged.element().getBoundingClientRect()
        const lastRect = last.element().getBoundingClientRect()
        const sourcePosition = {x: draggedRect.width * 0.9, y: draggedRect.height / 2}
        const targetPosition = {x: lastRect.width * 0.1, y: lastRect.height / 2}
        const droppedLeft = lastRect.left + targetPosition.x - sourcePosition.x
        const overlap = droppedLeft + draggedRect.width - lastRect.left

        // The dragged rectangle extends beyond the last widget with less than 50% overlap.
        expect(droppedLeft).toBeLessThan(lastRect.left)
        expect(overlap).toBeGreaterThan(0)
        expect(overlap).toBeLessThan(draggedRect.width / 2)
        await userEvent.dragAndDrop(dragged, last, {sourcePosition, targetPosition})
        await checkOrder(sourceContainer.element(), source, ["SOG", "BRG", "COG"], true)
    })

    test("reorders a vertical widget container", async () => {
        const layout: LayoutData = {
            layoutVersion: "1",
            widgets: {[TESTPAGE]: {[TEST_PANEL1]: initialSource.map(name => ({name}))}}
        }
        const frame = new TestFrameHolder()
        const name = "user.editLayout"
        Layouthandler.setLayoutAndName(layout, name, true)
        Layouthandler.startEditing(name)
        const screen = await render(<frame.Render>
            <div className="editing">
                <WidgetContainer page={{location: TESTPAGE}} panelName={TEST_PANEL1} mode="vertical"/>
            </div>
        </frame.Render>)
        const container = screen.getByCss(".widgetContainer")
        await userEvent.dragAndDrop(container.getByCss(".widget.BRG"), container.getByCss(".widget.COG"))
        await expect.poll(() => namesInLayout(TEST_PANEL1)).toEqual(["BRG", "COG", "SOG"])
        await expect.poll(() => Array.from(container.element().querySelectorAll(".widgetWrapper"))
            .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
            .map(widget => widget.getAttribute("data-name"))).toEqual(["BRG", "COG", "SOG"])
    })
}, 10000)
