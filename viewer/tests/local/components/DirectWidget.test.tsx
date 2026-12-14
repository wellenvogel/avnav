import React from "react";
import {cleanup, render, screen} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import DirectWidget from "@/components/DirectWidget";
import UndefinedWidget from "@/components/UndefinedWidget";
import type {WidgetFrameProps} from "@/components/WidgetBase";
import {digitHyphen} from "@/util/formatter";

const resize = vi.hoisted(() => vi.fn(() => 7));
vi.mock("@/hoc/Resizable", () => ({useStringsChanged: resize}));
vi.mock("@/components/WidgetBase", () => ({
    WidgetFrame: (props:WidgetFrameProps) => <div data-testid="frame"
        data-caption={props.caption} data-unit={props.unit}
        data-class={props.addClass} data-resize={props.resizeSequence}>{props.children}</div>
}));

const baseProps = {name: "speed", dragId: 1};
afterEach(cleanup);
beforeEach(() => resize.mockClear());

describe("direct and undefined widgets", () => {
    test("formats incoming values and tracks GPS display changes", () => {
        const formatter = vi.fn((value:unknown) => `${value} kn`);
        const {rerender} = render(<DirectWidget {...baseProps} mode="gps" value={5} formatter={formatter}/>);
        expect(screen.getByText("5 kn")).toBeInTheDocument();
        expect(formatter).toHaveBeenLastCalledWith(5);
        expect(resize).toHaveBeenLastCalledWith({value: "5 kn"}, true);
        expect(screen.getByTestId("frame")).toHaveAttribute("data-resize", "7");
        rerender(<DirectWidget {...baseProps} mode="horizontal" value={12}/>);
        expect(screen.getByText("12")).toBeInTheDocument();
        expect(resize).toHaveBeenLastCalledWith({value: "12"}, false);
    });

    test("uses defaults and preserves formatted width for out-of-range values", () => {
        const formatter = vi.fn((value:unknown) => value === undefined ? "---" : String(value));
        const {rerender} = render(<DirectWidget {...baseProps} formatter={formatter}/>);
        expect(screen.getByText(digitHyphen.repeat(3))).toBeInTheDocument();
        expect(formatter).toHaveBeenLastCalledWith(undefined);
        rerender(<DirectWidget {...baseProps} value={4} minValue={5} formatter={formatter}/>);
        expect(screen.getByText("<<<")).toBeInTheDocument();
        rerender(<DirectWidget {...baseProps} value={5} minValue={5} formatter={formatter}/>);
        expect(screen.getByText("5")).toBeInTheDocument();
        rerender(<DirectWidget {...baseProps} value={11} maxValue={10} default="...."/>);
        expect(screen.getByText(">>>>")).toBeInTheDocument();
        rerender(<DirectWidget {...baseProps} default="none"/>);
        expect(screen.getByText("none")).toBeInTheDocument();
    });

    test("applies translated props without mutating the original input", () => {
        const translate = vi.fn((props) => {
            props.value = 9;
            return {value: props.value, unit: "m", caption: "Translated"};
        });
        const props = {...baseProps, value: 2};
        const {rerender} = render(<DirectWidget {...props} translateFunction={translate}/>);
        expect(props.value).toBe(2);
        expect(screen.getByText("9")).toBeInTheDocument();
        expect(screen.getByTestId("frame")).toHaveAttribute("data-unit", "m");
        expect(screen.getByTestId("frame")).toHaveAttribute("data-caption", "Translated");
        const formatter = vi.fn((value:unknown) => String(value));
        rerender(<DirectWidget {...baseProps} value={2} formatter={formatter}
            translateFunction={() => {throw new Error("failed")}}/>);
        expect(formatter).toHaveBeenLastCalledWith("Error: Error: failed");
        expect(screen.getByText("Error꞉ Error꞉ failed")).toBeInTheDocument();
    });

    test("renders fallback widget and retains runtime metadata", () => {
        render(<UndefinedWidget {...baseProps}/>);
        expect(screen.getByText("speed")).toBeInTheDocument();
        expect(screen.getByTestId("frame")).toHaveAttribute("data-caption", "Undefined Widget");
        expect(screen.getByTestId("frame")).toHaveAttribute("data-class", "undefinedWidget");
        expect(DirectWidget.editableParameters).toEqual({
            caption: true, unit: true, formatter: true, formatterParameters: true, value: true
        });
        expect(DirectWidget.propTypes.formatter).toBeDefined();
        expect(UndefinedWidget.propTypes.name).toBeDefined();
    });
});
