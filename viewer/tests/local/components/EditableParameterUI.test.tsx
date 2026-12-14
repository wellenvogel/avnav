import React from "react";
import {cleanup, fireEvent, render, screen, waitFor} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import parameterUIFactory, {
    EditableCustomDialogUI,
    EditableFloatParameterUI,
    EditableParameterListUI,
    EditableSelectParameterUI,
    EditableStringParameterUI
} from "@/components/EditableParameterUI";
import type {SelectListEntry} from "@/util/EditableParameter.types";
import {getav} from "@/util/helper";
import ButtonDefs from "@/components/ButtonDefs.ts";

const dialog = vi.hoisted(() => ({showDialog: vi.fn()}));
vi.mock("@/components/DialogContext", () => ({useDialogContext: () => dialog}));
vi.mock("@/components/OverlayDialog", () => ({}));
vi.mock("@/components/IconDialog", () => ({}));
vi.mock("@/util/itemFunctions", () => ({getItemIconProperties: vi.fn()}));

beforeEach(() => dialog.showDialog.mockReset());
afterEach(cleanup);

describe("editable parameter UI", () => {
    test("creates bound, frozen UI instances for plain and typed parameters", () => {
        const parameter = parameterUIFactory.createEditableParameterUI({name: "title", type: "STRING"});
        expect(parameter).toBeInstanceOf(EditableStringParameterUI);
        expect(Object.isFrozen(parameter)).toBe(true);
        const Render = parameter.render;
        render(<Render currentValues={{title: "bound"}}/>);
        expect(screen.getByDisplayValue("bound")).toBeInTheDocument();
        expect(parameterUIFactory.createEditableParameterUI({name: "depth", type: "FLOAT"}))
            .toBeInstanceOf(EditableFloatParameterUI);
    });

    test("renders conditions, applies changes and resets a value", () => {
        const onChange = vi.fn();
        const parameters = [
            new EditableStringParameterUI({name: "title", displayName: "Title", default: "default"}),
            new EditableStringParameterUI({name: "hidden", condition: {title: "show"}})
        ];
        const {container} = render(<EditableParameterListUI
            parameters={parameters}
            values={{title: "current"}}
            initialValues={{title: "old"}}
            onChange={onChange}
        />);
        expect(screen.queryByText("hidden")).not.toBeInTheDocument();
        const input = screen.getByDisplayValue("current");
        expect(input.closest(".editParam")).toHaveClass("changed");
        fireEvent.change(input, {target: {value: "new"}});
        expect(onChange).toHaveBeenLastCalledWith({title: "new"});
        fireEvent.click(container.querySelector("."+ButtonDefs.DefaultValue.name)!);
        expect(onChange).toHaveBeenLastCalledWith({title: "default"});
    });

    test("converts float values in both directions and keeps range and step", () => {
        const onChange = vi.fn();
        const parameter = new EditableFloatParameterUI({
            name: "depth", list: [0, 10, 0.5],
            converter: {
                toDisplay: (_values: unknown, value: number) => value * 2,
                fromDisplay: (_values: unknown, value: number) => Number(value) / 2
            }
        });
        render(<EditableParameterListUI parameters={[parameter]} values={{depth: 4}} onChange={onChange}/>);
        const input = screen.getByDisplayValue("8");
        expect(input).toHaveAttribute("min", "0");
        expect(input).toHaveAttribute("max", "10");
        expect(input).toHaveAttribute("step", "0.5");
        fireEvent.change(input, {target: {value: "12"}});
        expect(onChange).toHaveBeenCalledWith({depth: 6});
    });

    test("loads select entries asynchronously and applies a selection", async () => {
        const onChange = vi.fn();
        const entries:SelectListEntry[] = [{value: "kn", label: "Knots"}, {value: "ms", label: "Meters"}];
        const parameter = new EditableSelectParameterUI({name: "unit", list: () => Promise.resolve(entries)});
        render(<EditableParameterListUI parameters={[parameter]} values={{unit: "kn"}} onChange={onChange}/>);
        await waitFor(() => expect(screen.getByText("Knots")).toBeInTheDocument());
        fireEvent.click(screen.getByText("Knots"));
        expect(dialog.showDialog).toHaveBeenCalledOnce();
        const selectDialog = dialog.showDialog.mock.calls[0][0]();
        expect(selectDialog.props.list).toEqual([
            {value: "kn", label: "Knots", selected: true},
            {value: "ms", label: "Meters", selected: false}
        ]);
        selectDialog.props.resolveFunction(entries[1]);
        expect(onChange).toHaveBeenCalledWith({unit: "ms"});
    });

    test("does not allow editing read-only values", () => {
        const parameter = new EditableStringParameterUI({name: "title", readOnly: true, default: "fixed"});
        const onChange = vi.fn();
        render(<EditableParameterListUI parameters={[parameter]} values={{}} onChange={onChange}/>);
        expect(screen.getByText("fixed")).toBeInTheDocument();
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(onChange).not.toHaveBeenCalled();
    });

    test("passes the existing event context to custom dialogs", () => {
        const onChange = vi.fn();
        const onClick = vi.fn((event) => getav(event));
        const parameter = new EditableCustomDialogUI({name: "url", onClick});
        const values = {url: "old"};
        const initialValues = {url: "initial"};
        render(<EditableParameterListUI parameters={[parameter]} values={values}
            initialValues={initialValues} onChange={onChange}/>);
        fireEvent.click(screen.getByText("old"));
        expect(onClick).toHaveBeenCalledOnce();
        expect(onClick.mock.results[0].value).toMatchObject({
            param: parameter, valus: values, initialValues, dialogContext: dialog
        });
        expect(typeof onClick.mock.results[0].value.onChange).toBe("function");
    });
});
