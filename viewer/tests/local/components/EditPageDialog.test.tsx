import React from "react";
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, test} from "vitest";
import {EditPageDialog, EditPageDialogProps} from "@/components/EditPageDialog";
import {EditableStringParameterUI} from "@/components/EditableParameterUI";
import ButtonDefs from "@/components/ButtonDefs";
import iconClasses from "@/style/icons.module.less";
import layoutHandler, {LAYOUT_OPTIONS} from "@/util/layouthandler";
import globalstore from "@/util/globalstore";
import keys from "@/util/keys";
import {TestFrameHolder} from "@/tests/mocks.tsx";

const PAGE = "page1";
const LAYOUT_NAME = "user.test";
const {SMALL, ANCHOR} = LAYOUT_OPTIONS;
const BOTH = [SMALL, ANCHOR];

// all tests use the real layouthandler in editing mode
const startLayout = (panels: Record<string, {name: string}[]> = {main: [{name: "base"}]}) => {
    layoutHandler.setLayoutAndName({layoutVersion: 1, widgets: {[PAGE]: panels}}, LAYOUT_NAME, true);
    layoutHandler.startEditing(LAYOUT_NAME);
};

const setConditions = (small: boolean, anchor: boolean) => {
    globalstore.storeData(keys.gui.global.smallDisplay, small);
    globalstore.storeData(keys.nav.anchor.watchDistance, anchor ? 10 : undefined);
};

const renderDialog = (props: Partial<EditPageDialogProps> = {}) => {
    const FrameHolder=new TestFrameHolder()
    render(
        <FrameHolder.Render>
        <EditPageDialog page={PAGE} panelNames={["main"]} handledOptions={BOTH} {...props}/>
        </FrameHolder.Render>
    );
}

const panelElement = (panel: string) => document.querySelector<HTMLElement>(`.editPanel.${panel}`)!;
const combination = (label: string, panel = "main") =>
    Array.from(panelElement(panel).querySelectorAll<HTMLElement>(".combinationSelect"))
        .find((el) => el.textContent === label)!;
const combinationLabels = () =>
    Array.from(panelElement("main").querySelectorAll(".combinationSelect")).map((el) => el.textContent);
const selectedLabels = () =>
    Array.from(panelElement("main").querySelectorAll(".selectedItem")).map((el) => el.textContent);
const isChecked = (element: HTMLElement) => element.querySelector("." + iconClasses.Checked) !== null;
const condition = (label: string) =>
    Array.from(document.querySelectorAll<HTMLElement>(".modeSelect")).find((el) => el.textContent === label)!;

const button = (name: string) => document.querySelector<HTMLElement>("." + name)!;
const clickOk = () => fireEvent.click(button(ButtonDefs.DBOk.name));
const clickCancel = () => fireEvent.click(button(ButtonDefs.DBCancel.name));
const panelData = (panel: string) => layoutHandler.getDirectPanelData(PAGE, panel);
const reverts = () => globalstore.getData(keys.gui.global.layoutReverts);

beforeEach(() => {
    setConditions(false, false);
    startLayout();
});
afterEach(cleanup);

describe("EditPageDialog display", () => {
    test("shows title and page name for a string page", () => {
        renderDialog({title: "Edit Page Layout"});
        expect(screen.getByText("Edit Page Layout")).toBeInTheDocument();
        expect(screen.getByText(PAGE)).toBeInTheDocument();
    });

    test("uses layoutPage of a page object", () => {
        renderDialog({page: {location: "gpspage", layoutPage: PAGE}});
        expect(screen.getByText(PAGE)).toBeInTheDocument();
        expect(isChecked(combination("default"))).toBe(true);
    });

    test("offers only the default combination without handled options", () => {
        renderDialog({handledOptions: []});
        expect(combinationLabels()).toEqual(["default"]);
    });

    test("offers only anchor combinations if only anchor is handled", () => {
        renderDialog({handledOptions: [ANCHOR]});
        expect(combinationLabels()).toEqual(["default", "anchor"]);
    });

    test("offers all combinations if small and anchor are handled", () => {
        renderDialog();
        expect(combinationLabels()).toEqual(["default", "small", "anchor", "anchor+small"]);
    });

    test("checks the combinations for which a panel exists", () => {
        startLayout({main: [], main_small: [], main_small_anchor: []});
        renderDialog();
        expect(isChecked(combination("default"))).toBe(true);
        expect(isChecked(combination("small"))).toBe(true);
        expect(isChecked(combination("anchor"))).toBe(false);
        expect(isChecked(combination("anchor+small"))).toBe(true);
    });

    test("highlights the most specific combination for the current conditions", () => {
        setConditions(true, true);
        startLayout({main: [], main_small: [], main_anchor: [], main_small_anchor: []});
        renderDialog();
        expect(selectedLabels()).toEqual(["anchor+small"]);
    });

    test("highlights default if no variant matches the current conditions", () => {
        setConditions(true, false);
        startLayout({main: [], main_anchor: []});
        renderDialog();
        expect(selectedLabels()).toEqual(["default"]);
    });

    test("highlights nothing if neither a matching variant nor default is active", () => {
        startLayout({main_anchor: []});
        renderDialog();
        expect(selectedLabels()).toEqual([]);
    });

    test("moves the highlight when a condition is toggled without changing the layout", () => {
        startLayout({main: [], main_small: []});
        renderDialog();
        expect(selectedLabels()).toEqual(["default"]);

        fireEvent.click(condition(SMALL));

        expect(isChecked(condition(SMALL))).toBe(true);
        expect(selectedLabels()).toEqual(["small"]);
        expect(layoutHandler.getOptionValues(BOTH)[SMALL]).toBe(false);
    });
});

describe("EditPageDialog saving", () => {
    test("creates an enabled panel variant on OK", () => {
        renderDialog();
        fireEvent.click(combination("small"));
        clickOk();
        expect(panelData("main_small")).toEqual([]);
        expect(reverts()).toBe(1);
    });

    test("removes a disabled panel variant on OK", () => {
        startLayout({main: [], main_anchor: [{name: "anchor"}]});
        renderDialog();
        fireEvent.click(combination("anchor"));
        clickOk();
        expect(panelData("main_anchor")).toBeUndefined();
        expect(reverts()).toBe(1);
    });

    test("changes nothing on Cancel", () => {
        renderDialog();
        fireEvent.click(combination("small"));
        fireEvent.click(condition(SMALL));
        clickCancel();
        expect(panelData("main_small")).toBeUndefined();
        expect(layoutHandler.getOptionValues(BOTH)[SMALL]).toBe(false);
        expect(reverts()).toBe(0);
    });

    test("adds no revert step on OK without changes", () => {
        renderDialog();
        clickOk();
        expect(reverts()).toBe(0);
    });

    test("stores a condition change as temporary option", () => {
        renderDialog();
        fireEvent.click(condition(SMALL));
        clickOk();
        expect(layoutHandler.getOptionValues(BOTH)).toEqual({[SMALL]: true, [ANCHOR]: false});
        expect(reverts()).toBe(1);
    });

    test("can revert the changes and provides the page", () => {
        renderDialog();
        fireEvent.click(combination("small"));
        clickOk();
        let revertedPage;

        layoutHandler.revertAction((page) => revertedPage = page);

        expect(revertedPage).toEqual({location: PAGE});
        expect(panelData("main_small")).toBeUndefined();
        expect(reverts()).toBe(0);
    });

    test("saves changes of several panels", () => {
        startLayout({main: [], side: []});
        renderDialog({panelNames: ["main", "side"]});
        fireEvent.click(combination("small", "main"));
        fireEvent.click(combination("small", "side"));
        clickOk();
        expect(panelData("main_small")).toEqual([]);
        expect(panelData("side_small")).toEqual([]);
    });

    test("saves panel and parameter changes", () => {
        const updates: Record<string, any>[] = [];
        renderDialog({
            parameters: [new EditableStringParameterUI({name: "title"})],
            pvalues: {title: "old"},
            updateValues: (values) => {
                updates.push(values);
                return true;
            }
        });
        fireEvent.click(combination("small"));
        fireEvent.change(screen.getByDisplayValue("old"), {target: {value: "new"}});
        clickOk();
        expect(panelData("main_small")).toEqual([]);
        expect(updates).toEqual([{title: "new"}]);
    });

    test("saves panel and condition changes", () => {
        renderDialog();
        fireEvent.click(combination("small"));
        fireEvent.click(condition(SMALL));
        clickOk();
        expect(panelData("main_small")).toEqual([]);
        expect(layoutHandler.getOptionValues(BOTH)[SMALL]).toBe(true);
    });
});

describe("EditPageDialog parameters", () => {
    test("shows the values and passes edits to updateValues", () => {
        const updates: Record<string, any>[] = [];
        renderDialog({
            parameters: [new EditableStringParameterUI({name: "title"})],
            pvalues: {title: "old"},
            updateValues: (values) => {
                updates.push(values);
                return true;
            }
        });
        fireEvent.change(screen.getByDisplayValue("old"), {target: {value: "new"}});
        clickOk();
        expect(updates).toEqual([{title: "new"}]);
    });

    test("disables OK for an invalid value until the parameter is hidden", () => {
        renderDialog({
            parameters: [
                new EditableStringParameterUI({name: "mode"}),
                new EditableStringParameterUI({name: "title", mandatory: true, condition: {mode: "on"}})
            ],
            pvalues: {mode: "on", title: ""}
        });
        expect(button(ButtonDefs.DBOk.name)).toHaveAttribute("disabled");

        fireEvent.change(screen.getByDisplayValue("on"), {target: {value: "off"}});

        expect(button(ButtonDefs.DBOk.name)).not.toHaveAttribute("disabled");
    });

    test("adds a revert step if only updateValues reports a change", () => {
        renderDialog({updateValues: () => true});
        clickOk();
        expect(reverts()).toBe(1);
    });
});
