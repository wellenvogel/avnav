import React from "react";
import {render, screen} from "@testing-library/react";
import {describe, expect, test, vi} from "vitest";
import {defaultSelectSort} from "@/components/BasicDialogs";
import {Radio} from "@/components/Inputs";
import type {ListEntry, SelectListEntry} from "@/util/EditableParameter.types";

vi.mock("@/components/OverlayDialog", () => ({}));
vi.mock("@/util/itemFunctions", () => ({getItemIconProperties: vi.fn()}));

describe("select list labels", () => {
    test("accepts React labels in parameter and UI entries", () => {
        const label = <span>Option</span>;
        const parameterEntry: ListEntry = {value: "option", label};
        const uiEntry: SelectListEntry = {value: "option", label};
        expect(parameterEntry.label).toBe(label);
        render(<Radio value="option" itemList={[uiEntry]} onChange={vi.fn()}/>);
        expect(screen.getByText("Option")).toBeInTheDocument();
    });

    test("sorts text labels without failing on React labels", () => {
        const text = {value: "a", label: "Alpha"};
        const element = {value: "b", label: <span>Beta</span>};
        expect(defaultSelectSort(text, {value: "z", label: "zulu"})).toBeLessThan(0);
        expect(defaultSelectSort(element, text)).toBeLessThan(0);
    });
});
