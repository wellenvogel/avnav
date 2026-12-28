import React, {SyntheticEvent} from "react";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import {cleanup, render} from "vitest-browser-react";
import {page, userEvent} from "vitest/browser";
import {
    SortContext,
    SortModes,
    useAvNavSortable,
    useAvNavSortFrame, useFindDragElement
} from "@/hoc/Sortable";
import {getav, setav} from "@/util/helper.ts";

const ITEM_SIZE = 40;
const PADDING = 60;
const FRAME_ID = "source";
const OTHER_ID = "target";

const SortItem = ({id, disabled = false}: {id: number, disabled?: boolean}) => {
    const sortable = useAvNavSortable(id, disabled);
    return <div {...sortable} data-testid={`item-${id}`} style={{
        width: ITEM_SIZE,
        height: ITEM_SIZE,
        flex: "none"
    }}>{id}</div>;
};

const SortFrame = ({ids, frameId, mode, reverse = false, allowOther = false, onDragEnd, disabledId,onClick}:
    {ids: number[], frameId: string, mode: SortModes, reverse?: boolean, allowOther?: boolean,
        onDragEnd?: (oldIndex: number, newIndex: number, frameId: string | number, targetFrameId: string | number) => void,
        disabledId?: number,onClick?:(ev:SyntheticEvent)=>void}) => {
    return <SortContext id={frameId} mode={mode} reverse={reverse} allowOther={allowOther} onDragEnd={onDragEnd}>
        <FrameContent ids={ids} frameId={frameId} mode={mode} reverse={reverse} disabledId={disabledId} onClick={onClick}/>
    </SortContext>;
};

const FrameContent = ({ids, frameId, mode, reverse, disabledId,onClick}:
    {ids: number[], frameId: string, mode: SortModes, reverse: boolean, disabledId?: number,onClick?:(ev:SyntheticEvent)=>void}) => {
    const frame = useAvNavSortFrame();
    const horizontal = mode === SortModes.horizontal;
    const findPosition=useFindDragElement()
    const click=(ev:SyntheticEvent) => {
        if (onClick){
            const clickIndex=findPosition(ev);
            setav(ev,{clickIndex:clickIndex})
            onClick(ev)
        }
    }
    return <div {...frame} data-testid={frameId} style={{
        display: "flex",
        flexDirection: horizontal ? (reverse ? "row-reverse" : "row") : (reverse ? "column-reverse" : "column"),
        width: horizontal ? ITEM_SIZE * Math.max(ids.length, 1) + PADDING * 2 : ITEM_SIZE,
        height: horizontal ? ITEM_SIZE : ITEM_SIZE * Math.max(ids.length, 1) + PADDING * 2,
        boxSizing: "border-box",
        padding: horizontal ? `0 ${PADDING}px` : `${PADDING}px 0`,
        flex: "none"
    }} onClick={click}>
        {ids.map(id => <SortItem key={id} id={id} disabled={id === disabledId}/>)}
    </div>;
};

describe("Sortable", () => {
    let originalViewport: {width: number, height: number};
    beforeEach(async () => {
        originalViewport = {width: window.innerWidth, height: window.innerHeight};
        await page.viewport(800, 600);
    });
    afterEach(async () => {
        try {
            await cleanup();
        }
        finally {
            await page.viewport(originalViewport.width, originalViewport.height);
        }
    });

    for (const mode of [SortModes.horizontal, SortModes.vertical]) {
        for (const reverse of [false, true]) {
            const horizontal = mode === SortModes.horizontal;
            const direction = `${horizontal ? "horizontal" : "vertical"} ${reverse ? "reverse" : "normal"}`;

            const setup = async () => {
                const onDragEnd = vi.fn();
                const screen = await render(<SortFrame ids={[0, 1, 2]} frameId={FRAME_ID}
                    mode={mode} reverse={reverse} onDragEnd={onDragEnd}/>);
                const frame = screen.getByTestId(FRAME_ID);
                return {onDragEnd, frame};
            };

            for (const move of [{from: 0, to: 2}, {from: 2, to: 0}]) {
                test(`moves ${move.from} to ${move.to} in ${direction}`, async () => {
                    const {onDragEnd, frame} = await setup();
                    await userEvent.dragAndDrop(
                        frame.getByTestId(`item-${move.from}`),
                        frame.getByTestId(`item-${move.to}`)
                    );
                    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(move.from, move.to, FRAME_ID, FRAME_ID);
                });
            }

            test(`does not report a drop on the same item in ${direction}`, async () => {
                const {onDragEnd, frame} = await setup();
                const item = frame.getByTestId("item-1");
                await userEvent.dragAndDrop(item, item);
                expect(onDragEnd).not.toHaveBeenCalled();
            });

            // Source starts at its center; offsets are measured from the frame's top or left.
            for (const drop of [
                {name: "before beginning, no overlap", from: 2, normal: 35, reverse: 205, expected: 0},
                {name: "before beginning, about 25% overlap", from: 2, normal: 50, reverse: 190, expected: 0},
                {name: "after end, no overlap", from: 0, normal: 205, reverse: 35, expected: 3},
                {name: "after end, about 25% overlap", from: 0, normal: 190, reverse: 50, expected: 3},
                {name: "after end, below 50% overlap", from: 0, normal: 182, reverse: 58, expected: 3},
                {name: "after end, above 50% overlap", from: 0, normal: 178, reverse: 62, expected: 2}
            ]) {
                test(`drops ${drop.name} in ${direction}`, async () => {
                    const {onDragEnd, frame} = await setup();
                    const offset = reverse ? drop.reverse : drop.normal;
                    await userEvent.dragAndDrop(frame.getByTestId(`item-${drop.from}`), frame, {
                        sourcePosition: {x: 20, y: 20},
                        targetPosition: horizontal ? {x: offset, y: 20} : {x: 20, y: offset}
                    });
                    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(drop.from, drop.expected, FRAME_ID, FRAME_ID);
                });
            }

            for (const find of [
                {name:'before beginning',normal:35,reverse: 205, expected: 0},
                {name:'after end',normal:205,reverse: 35, expected: 3},
            ]){
                test(`find target on container click ${find.name}`,async ()=>{
                    const setup = async () => {
                        const onClick = vi.fn();
                        const screen = await render(<SortFrame ids={[0, 1, 2]} frameId={FRAME_ID}
                                                               mode={mode} reverse={reverse} onClick={onClick}/>);
                        const frame = screen.getByTestId(FRAME_ID);
                        return {onClick, frame};
                    };
                    const {onClick, frame} = await setup();
                    const offset = reverse ? find.reverse : find.normal;
                    await userEvent.click(frame,{
                        position: horizontal? {x:offset, y:20}:{x:20,y:offset}
                    })
                    expect(onClick).toHaveBeenCalledOnce()
                    const idx=getav(onClick.mock.calls[0][0])?.clickIndex
                    expect(idx).not.toBeNullable()
                    expect(idx)
                })
            }
        }
    }

    for (const target of [
        {name: "populated", ids: [0, 1], allowOther: true, expected: 1},
        {name: "empty", ids: [], allowOther: true, expected: 0},
        {name: "disallowed", ids: [0, 1], allowOther: false, expected: undefined}
    ]) {
        test(`drops into a ${target.name} frame`, async () => {
            const sourceCallback = vi.fn();
            const targetCallback = vi.fn();
            const screen = await render(<div style={{display: "flex", flexDirection: "column"}}>
                <SortFrame ids={[0, 1]} frameId={FRAME_ID} mode={SortModes.horizontal} onDragEnd={sourceCallback}/>
                <SortFrame ids={target.ids} frameId={OTHER_ID} mode={SortModes.horizontal}
                    allowOther={target.allowOther} onDragEnd={targetCallback}/>
            </div>);
            const source = screen.getByTestId(FRAME_ID).getByTestId("item-1");
            const destination = target.ids.length
                ? screen.getByTestId(OTHER_ID).getByTestId("item-1")
                : screen.getByTestId(OTHER_ID);
            await userEvent.dragAndDrop(source, destination);
            expect(sourceCallback).not.toHaveBeenCalled();
            if (target.expected === undefined) expect(targetCallback).not.toHaveBeenCalled();
            else expect(targetCallback).toHaveBeenCalledExactlyOnceWith(1, target.expected, FRAME_ID, OTHER_ID);
        });
    }

    test("does not start dragging a disabled item", async () => {
        const onDragEnd = vi.fn();
        const screen = await render(<SortFrame ids={[0, 1]} frameId={FRAME_ID}
            mode={SortModes.horizontal} disabledId={0} onDragEnd={onDragEnd}/>);
        const item = screen.getByTestId("item-0");
        await expect.element(item).toHaveAttribute("draggable", "false");
        await userEvent.dragAndDrop(item, screen.getByTestId("item-1"));
        expect(onDragEnd).not.toHaveBeenCalled();
    });
});
