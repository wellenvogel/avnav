import {describe, expect, test, vi} from "vitest";
import editableParameterFactory, {
    EditableFloatParameter,
    EditableParameter,
    EditableParameterTypes,
    EditableKeyParameter,
    EditableSelectParameter,
    EditableStringParameter
} from "@/util/EditableParameter";
import type {ListEntry, Value, Values} from "@/util/EditableParameter.types";

describe("editable parameter contracts", () => {
    test("preserves array values", () => {
        const value: Value = ["kn", 3, true];
        const parameter = new EditableParameter({name: "formatterParameters"}, EditableParameterTypes.STRING);
        const values = parameter.setValue({}, value);
        expect(parameter.getValue(values)).toBe(value);
        expect(parameter.reset(values)).toEqual({formatterParameters: undefined});
    });

    test("supports synchronous and asynchronous select lists", async () => {
        const entries = [{value: "kn", label: "Knots"}, "m/s"];
        const sync = new EditableSelectParameter({name: "unit", list: entries});
        const asyncList = new EditableSelectParameter({name: "unit", list: () => Promise.resolve(entries)});
        expect(sync.getList()).toEqual(entries);
        await expect(asyncList.getList()).resolves.toEqual(entries);
        expect(EditableSelectParameter.getValueFromListEntry(entries[0])).toBe("kn");
        expect(EditableSelectParameter.getLabelFromListEntry(entries[0])).toBe("Knots");
    });

    test("resolves select labels and values for primitive and object entries", () => {
        expect(EditableSelectParameter.getValueFromListEntry("kn")).toBe("kn");
        expect(EditableSelectParameter.getValueFromListEntry(3)).toBe(3);
        expect(EditableSelectParameter.getValueFromListEntry({value: 0})).toBe(0);
        expect(EditableSelectParameter.getLabelFromListEntry({value: 1, label: "Label", l: "short", displayName: "Display"})).toBe("Label");
        expect(EditableSelectParameter.getLabelFromListEntry({value: 1, l: "short", displayName: "Display"})).toBe("short");
        expect(EditableSelectParameter.getLabelFromListEntry({value: 1, displayName: "Display"})).toBe("Display");
        expect(EditableSelectParameter.getLabelFromListEntry({value: 0})).toBe(0);
    });

    test("validates select values and preserves asynchronous list errors", async () => {
        const parameter = new EditableSelectParameter({name: "unit", list: [{value: 3, label: "Three"}, "kn"]});
        expect(parameter.setValue({}, "3", true)).toEqual({unit: 3});
        expect(() => parameter.setValue({}, "invalid", true)).toThrow("not in list");
        const error = new Error("list unavailable");
        const asyncList = new EditableSelectParameter({name: "unit", list: () => Promise.reject(error)});
        await expect(asyncList.getList()).rejects.toBe(error);
    });

    test("uses a scalar default if a dynamic select list is unavailable", async () => {
        const sync = new EditableSelectParameter({
            name: "unit", default: "kn",
            list: vi.fn().mockReturnValueOnce([]).mockReturnValue(undefined)
        });
        const asyncList = new EditableSelectParameter({name: "unit", default: 0, list: () => Promise.resolve(undefined)});
        expect(sync.getList()).toEqual(["kn"]);
        await expect(asyncList.getList()).resolves.toEqual([0]);
    });

    test("stores editable keys in the shared storeKeys record", () => {
        const parameter = new EditableKeyParameter({name: "value"});
        const values: Values = {storeKeys: {caption: "nav.caption"}};
        expect(parameter.setValue(values, "nav.gps.speed")).toEqual({
            storeKeys: {caption: "nav.caption", value: "nav.gps.speed"}
        });
        expect(parameter.getValue(values)).toBe("nav.gps.speed");
        expect(parameter.setValue(values, undefined)).toEqual({storeKeys: {caption: "nav.caption"}});
    });

    test("reports optional range bounds", () => {
        const parameter = new EditableFloatParameter({name: "offset", list: [0]});
        expect(parameter.getRange()).toEqual({min: 0, max: undefined});
        expect(new EditableParameter({name: "text"}, EditableParameterTypes.STRING).getRange()).toEqual({});
    });

    // @ts-expect-error Formatter argument arrays are values, not list entries.
    const invalidListEntry: ListEntry = ["kn", 3];
    // @ts-expect-error The storeKeys record belongs to Values, not an individual Value.
    const invalidValue: Value = {value: "nav.gps.speed"};
    void invalidListEntry;
    void invalidValue;

    test("enforces float range boundaries when checking values", () => {
        const parameter = new EditableFloatParameter({name: "offset", list: [-1, 1]});
        expect(parameter.getRange()).toEqual({min: -1, max: 1});
        expect(parameter.setValue({}, "-1", true)).toEqual({offset: -1});
        expect(parameter.setValue({}, "1", true)).toEqual({offset: 1});
        expect(() => parameter.setValue({}, "1.1", true)).toThrow("outside range");
        expect(() => parameter.setValue({}, "invalid", true)).toThrow("NaN");
    });

    test("honors read-only and validation settings", () => {
        const readOnly = new EditableStringParameter({name: "title", default: "old", readOnly: true});
        expect(readOnly.canEdit()).toBe(false);
        expect(readOnly.setValue({title: "old"}, "new")).toEqual({title: "old"});
        const required = new EditableStringParameter({name: "title", mandatory: true});
        expect(() => required.setValue({}, "", true)).toThrow("mandatory parameter");
        expect(required.setValue({}, "valid", true)).toEqual({title: "valid"});
    });

    test("creates a parameter without base overrides", () => {
        const parameter = editableParameterFactory.createParameterFromPlain({name: "count", type: "NUMBER"});
        expect(parameter.type).toBe(EditableParameterTypes.NUMBER);
        expect(parameter.name).toBe("count");
    });

    test("merges factory base values while preserving explicit definitions", () => {
        const parameter = editableParameterFactory.createParameterFromPlain(
            {name: "count", type: "NUMBER", default: 0},
            {name: "base", type: "STRING", default: 5, description: "base description"}
        );
        expect(parameter.name).toBe("count");
        expect(parameter.type).toBe(EditableParameterTypes.NUMBER);
        expect(parameter.getValue({})).toBe(0);
        expect(parameter["description"]).toBe("base description");
    });
});
