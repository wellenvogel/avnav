import React from "react";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import {fireEvent} from "@testing-library/react";
import {cleanup, render} from "vitest-browser-react";
import {page} from "vitest/browser";
import {
    SortContext,
    SortModes,
    useAvNavSortable,
    useAvNavSortFrame
} from "@/hoc/Sortable";

const ITEM_SIZE = 40;
const PADDING = 60;
const FRAME_ID = "source";
const OTHER_ID = "target";

// Exercise the drag handlers without relying on browser pointer delivery or rounding.
const dragAndDrop = (source: Element, target: Element, position?: {x: number, y: number}) => {
    const dataTransfer = new DataTransfer();
    const sourceRect = source.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const clientX = position?.x ?? targetRect.left + targetRect.width / 2;
    const clientY = position?.y ?? targetRect.top + targetRect.height / 2;
    const dispatch = (element: Element, type: string, x: number, y: number) => {
        fireEvent(element, new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            dataTransfer,
            clientX: x,
            clientY: y
        }));
    };
    dispatch(source, "dragstart", sourceRect.left + sourceRect.width / 2, sourceRect.top + sourceRect.height / 2);
    dispatch(target, "dragover", clientX, clientY);
    dispatch(target, "drop", clientX, clientY);
};

const SortItem = ({id, disabled = false}: {id: number, disabled?: boolean}) => {
    const sortable = useAvNavSortable(id, disabled);
    return <div {...sortable} data-testid={`item-${id}`} style={{
        width: ITEM_SIZE,
        height: ITEM_SIZE,
        flex: "none"
    }}>{id}</div>;
};

const SortFrame = ({ids, frameId, mode, reverse = false, allowOther = false, onDragEnd, disabledId}:
    {ids: number[], frameId: string, mode: SortModes, reverse?: boolean, allowOther?: boolean,
        onDragEnd: (oldIndex: number, newIndex: number, frameId: string | number, targetFrameId: string | number) => void,
        disabledId?: number}) => {
    return <SortContext id={frameId} mode={mode} reverse={reverse} allowOther={allowOther} onDragEnd={onDragEnd}>
        <FrameContent ids={ids} frameId={frameId} mode={mode} reverse={reverse} disabledId={disabledId}/>
    </SortContext>;
};

const FrameContent = ({ids, frameId, mode, reverse, disabledId}:
    {ids: number[], frameId: string, mode: SortModes, reverse: boolean, disabledId?: number}) => {
    const frame = useAvNavSortFrame();
    const horizontal = mode === SortModes.horizontal;
    return <div {...frame} data-testid={frameId} style={{
        display: "flex",
        flexDirection: horizontal ? (reverse ? "row-reverse" : "row") : (reverse ? "column-reverse" : "column"),
        width: horizontal ? ITEM_SIZE * Math.max(ids.length, 1) + PADDING * 2 : ITEM_SIZE,
        height: horizontal ? ITEM_SIZE : ITEM_SIZE * Math.max(ids.length, 1) + PADDING * 2,
        boxSizing: "border-box",
        padding: horizontal ? `0 ${PADDING}px` : `${PADDING}px 0`,
        flex: "none"
    }}>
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

                const dragTo = (from: number, endpoint: number, overlap: number) => {
                    const item = frame.getByTestId(`item-${from}`);
                    const target = frame.getByTestId(`item-${endpoint}`);
                    const targetRect = target.element().getBoundingClientRect();
                    const itemRect = item.element().getBoundingClientRect();
                    const towardLow = (endpoint === 2) === reverse;
                    const itemStart = horizontal ? targetRect.left : targetRect.top;
                    const distance = ITEM_SIZE - Math.round(ITEM_SIZE * overlap) + (overlap === 0 ? 5 : 0);
                    const desiredStart = itemStart + (towardLow ? -1 : 1) * distance;
                    dragAndDrop(item.element(), frame.element(), {
                        x: horizontal ? desiredStart + ITEM_SIZE / 2 : itemRect.left + ITEM_SIZE / 2,
                        y: horizontal ? itemRect.top + ITEM_SIZE / 2 : desiredStart + ITEM_SIZE / 2
                    });
                };
                return {onDragEnd, frame, dragTo};
            };

            for (const move of [{from: 0, to: 2}, {from: 2, to: 0}]) {
                test(`moves ${move.from} to ${move.to} in ${direction}`, async () => {
                    const {onDragEnd, frame} = await setup();
                    dragAndDrop(
                        frame.getByTestId(`item-${move.from}`).element(),
                        frame.getByTestId(`item-${move.to}`).element()
                    );
                    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(move.from, move.to, FRAME_ID, FRAME_ID);
                });
            }

            test(`does not report a drop on the same item in ${direction}`, async () => {
                const {onDragEnd, frame} = await setup();
                const item = frame.getByTestId("item-1");
                dragAndDrop(item.element(), item.element());
                expect(onDragEnd).not.toHaveBeenCalled();
            });

            for (const edge of [
                {name: "beginning", from: 2, endpoint: 0, expected: 0},
                {name: "end", from: 0, endpoint: 2, expected: 3}
            ]) {
                for (const overlap of [0, 0.25]) {
                    test(`drops at the ${edge.name} with ${overlap * 100}% overlap in ${direction}`, async () => {
                        const {onDragEnd, dragTo} = await setup();
                        dragTo(edge.from, edge.endpoint, overlap);
                        expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(edge.from, edge.expected, FRAME_ID, FRAME_ID);
                    });
                }
            }

            // Two CSS pixels either side of 50% remain distinguishable at browser zoom levels.
            for (const overlap of [0.45, 0.5, 0.55]) {
                test(`drops at the end with ${(overlap * 100).toFixed(1)}% overlap in ${direction}`, async () => {
                    const {onDragEnd, dragTo} = await setup();
                    dragTo(0, 2, overlap);
                    expect(onDragEnd).toHaveBeenCalledExactlyOnceWith(
                        0, overlap < 0.5 ? 3 : 2, FRAME_ID, FRAME_ID
                    );
                });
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
            dragAndDrop(source.element(), destination.element());
            expect(sourceCallback).not.toHaveBeenCalled();
            if (target.expected === undefined) expect(targetCallback).not.toHaveBeenCalled();
            else expect(targetCallback).toHaveBeenCalledExactlyOnceWith(1, target.expected, FRAME_ID, OTHER_ID);
        });
    }

    test("marks a disabled item as not draggable", async () => {
        const screen = await render(<SortFrame ids={[0, 1]} frameId={FRAME_ID}
            mode={SortModes.horizontal} disabledId={0} onDragEnd={vi.fn()}/>);
        const item = screen.getByTestId("item-0");
        await expect.element(item).toHaveAttribute("draggable", "false");
    });
});
