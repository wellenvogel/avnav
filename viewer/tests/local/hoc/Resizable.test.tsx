import React, {useEffect} from "react";
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";

const resizeElementFont = vi.hoisted(() => vi.fn());
const log = vi.hoisted(() => vi.fn());

vi.mock("@/util/GuiHelpers", () => ({
    default: {resizeElementFont}
}));
vi.mock("@/base.ts", () => ({
    default: {log}
}));

import {
    ResizeContextHolder,
    ResizeFrame,
    useResize,
    useStringsChanged,
    type ResizeStrings
} from "@/hoc/Resizable";

const resizeCounter=vi.fn()
const SequenceMonitor = () => {
    const {isActive,register} = useResize();
    useEffect(()=>{
        if (! isActive()) return;
        resizeCounter('initial')
        return register(()=>resizeCounter('trigger'))
    },[isActive,register]);
    return <span data-testid="sequence"></span>;
};

const StringsChangedProbe = ({items}: {
    items: ResizeStrings;
}) => {
    useStringsChanged(items);
    return null;
};

const StringsChangedFixture = (props: {
    items: ResizeStrings;
}) => (
    <ResizeContextHolder>
        <StringsChangedProbe {...props}/>
        <SequenceMonitor/>
    </ResizeContextHolder>
);

afterEach(cleanup);
beforeEach(() => {
    resizeElementFont.mockClear();
    log.mockClear();
    resizeCounter.mockClear();
});

describe("Resizable", () => {
    test("ResizeContextHolder calls resize trigger on regsieterd items when triggerResize is called", async () => {
        const Probe = () => {
            const resize = useResize();
            return (
                <button type="button" onClick={resize.triggerResize}>
                    resize
                </button>
            );
        };

        render(
            <ResizeContextHolder>
                <Probe/>
                <SequenceMonitor/>
            </ResizeContextHolder>
        );

        const button = screen.getByRole("button", {name: "resize"});
        expect(resizeCounter).toHaveBeenCalledExactlyOnceWith("initial")
        fireEvent.click(button);
        expect(resizeCounter).toHaveBeenCalledTimes(2)
        expect(resizeCounter.mock.calls[1][0]).toEqual('trigger')

        fireEvent.click(button);
        expect(resizeCounter).toHaveBeenCalledTimes(3)
    });

    test("useResize has a stable no-op fallback outside the context holder", () => {
        const Probe = () => {
            const resize = useResize();
            return (
                <button type="button" onClick={resize.triggerResize}>
                    {"inactive"}
                </button>
            );
        };

        render(<Probe/>);
        fireEvent.click(screen.getByRole("button", {name: "inactive"}));
        expect(screen.getByRole("button", {name: "inactive"})).toBeInTheDocument();

    });

    test("ResizeFrame resizes its element on mount and when context sequence changes", () => {
        const Probe = () => {
            const resize = useResize();
            return (
                <>
                    <ResizeFrame>
                        <span>content</span>
                    </ResizeFrame>
                    <button type="button" onClick={resize.triggerResize}>trigger</button>
                </>
            );
        };

        const {container} = render(
            <ResizeContextHolder>
                <Probe/>
            </ResizeContextHolder>
        );

        expect(container.querySelector(".resize")).not.toBeNull();
        expect(resizeElementFont).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", {name: "trigger"}));

        expect(resizeElementFont).toHaveBeenCalledTimes(2);
        expect(resizeElementFont).toHaveBeenLastCalledWith(container.querySelector(".resize"));
    });

    test("useStringsChanged with true resizes for initial values, lengths and key counts", () => {
        const {rerender} = render(<StringsChangedFixture items={{value: "one"}} />);
        expect(resizeCounter).toHaveBeenCalledTimes(1)
        //same length - no trigger
        rerender(<StringsChangedFixture items={{value: "two"}}/>);
        expect(resizeCounter).toHaveBeenCalledTimes(1)
        //new length - trigger
        rerender(<StringsChangedFixture items={{value: "three"}} />);
        expect(resizeCounter).toHaveBeenCalledTimes(2)
        //same length again - no trigger
        rerender(<StringsChangedFixture items={{value: "three"}} />);
        expect(resizeCounter).toHaveBeenCalledTimes(2)
        //new string - trigger
        rerender(<StringsChangedFixture items={{value: "three", count: 10}}/>);
        expect(resizeCounter).toHaveBeenCalledTimes(3)
        //same lengthes - no trigger
        rerender(<StringsChangedFixture items={{value: "three", count: 11}} />);
        expect(resizeCounter).toHaveBeenCalledTimes(3)
    });

});
