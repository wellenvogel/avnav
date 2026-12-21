import React from "react";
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

const SequenceMonitor = () => {
    const {sequence} = useResize();
    return <span data-testid="sequence">{sequence}</span>;
};

const StringsChangedProbe = ({items, canResize}: {
    items: ResizeStrings;
    canResize: boolean|{mode?: string};
}) => {
    useStringsChanged(items, canResize);
    return null;
};

const StringsChangedFixture = (props: {
    items: ResizeStrings;
    canResize: boolean|{mode?: string};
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
});

describe("Resizable", () => {
    test("ResizeContextHolder exposes sequence and increments it when resize is triggered", () => {
        const Probe = () => {
            const resize = useResize();
            return (
                <button type="button" onClick={resize.triggerResize} data-sequence={resize.sequence}>
                    resize
                </button>
            );
        };

        render(
            <ResizeContextHolder>
                <Probe/>
            </ResizeContextHolder>
        );

        const button = screen.getByRole("button", {name: "resize"});
        expect(button).toHaveAttribute("data-sequence", "0");

        fireEvent.click(button);
        expect(button).toHaveAttribute("data-sequence", "1");

        fireEvent.click(button);
        expect(button).toHaveAttribute("data-sequence", "2");
        expect(log).toHaveBeenCalledTimes(2);
    });

    test("useResize has a stable no-op fallback outside the context holder", () => {
        const Probe = () => {
            const resize = useResize();
            return (
                <button type="button" onClick={resize.triggerResize}>
                    {resize.sequence}
                </button>
            );
        };

        render(<Probe/>);
        fireEvent.click(screen.getByRole("button", {name: "0"}));
        expect(screen.getByRole("button", {name: "0"})).toBeInTheDocument();
        expect(log).not.toHaveBeenCalled();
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
        const {rerender} = render(<StringsChangedFixture items={{value: "one"}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");

        rerender(<StringsChangedFixture items={{value: "two"}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");

        rerender(<StringsChangedFixture items={{value: "three"}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("2");

        rerender(<StringsChangedFixture items={{value: "three", count: 10}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("3");

        rerender(<StringsChangedFixture items={{value: "three", count: 11}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("3");
    });

    test("useStringsChanged with false waits until resizing is enabled", () => {
        const {rerender} = render(<StringsChangedFixture items={{value: "one"}} canResize={false}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("0");

        rerender(<StringsChangedFixture items={{value: "longer"}} canResize={false}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("0");

        rerender(<StringsChangedFixture items={{value: "longer"}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");
    });

    test("useStringsChanged compares against the last enabled values after being disabled", () => {
        const {rerender} = render(<StringsChangedFixture items={{value: "one"}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");

        rerender(<StringsChangedFixture items={{value: "longer"}} canResize={false}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");

        rerender(<StringsChangedFixture items={{value: "two"}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");

        rerender(<StringsChangedFixture items={{value: "longer"}} canResize={false}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");

        rerender(<StringsChangedFixture items={{value: "longer"}} canResize={true}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("2");
    });

    test("useStringsChanged only enables mode gps objects", () => {
        const {rerender} = render(
            <StringsChangedFixture items={{value: "one"}} canResize={{mode: "horizontal"}}/>
        );
        expect(screen.getByTestId("sequence")).toHaveTextContent("0");

        rerender(<StringsChangedFixture items={{value: "one"}} canResize={{mode: "gps"}}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");

        rerender(<StringsChangedFixture items={{value: "longer"}} canResize={{mode: "horizontal"}}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("1");

        rerender(<StringsChangedFixture items={{value: "longer"}} canResize={{mode: "gps"}}/>);
        expect(screen.getByTestId("sequence")).toHaveTextContent("2");
    });
});
