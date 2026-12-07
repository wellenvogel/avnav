import {beforeAll, beforeEach, describe, expect, it, vi} from "vitest";

let layoutHandler: any;
let ADD_MODES: any;
let LAYOUT_OPTIONS: any;

const createLayout = () => ({
    layoutVersion: 1,
    widgets: {
        page1: {
            main: [{name: "base"}, {name: "second"}],
            side: [{name: "side"}],
            main_anchor: [{name: "anchor"}],
            main_small: [{name: "small"}],
            main_small_anchor: [{name: "small+anchor"}]
        }
    }
});

describe("LayoutHandler", () => {
    beforeAll(async () => {
        vi.stubGlobal("Worker", class {
            onmessage: ((ev: MessageEvent) => void) | null = null;
            postMessage() {}
            terminate() {}
        });
        if (!(globalThis as any).CSS) {
            vi.stubGlobal("CSS", {supports: () => false});
        }
        else if (typeof (globalThis as any).CSS.supports !== "function") {
            (globalThis as any).CSS.supports = () => false;
        }
        const module = await import("@/util/layouthandler");
        layoutHandler = module.default;
        ADD_MODES = module.ADD_MODES;
        LAYOUT_OPTIONS = module.LAYOUT_OPTIONS;
    });

    beforeEach(() => {
        layoutHandler.setLayoutAndName(createLayout(), "user.test", true);
    });

    it("allows editing only for user layout names", () => {
        expect(layoutHandler.canEdit("user.custom")).toBe(true);
        expect(layoutHandler.canEdit("system.default")).toBe(false);
        expect(layoutHandler.canEdit(undefined)).toBe(false);
    });

    it("returns the most specific panel variant for active options", () => {
        const panel = layoutHandler.getPanelData("page1", "main", {
            [LAYOUT_OPTIONS.SMALL]: true,
            [LAYOUT_OPTIONS.ANCHOR]: true
        });

        expect(panel.name).toBe("main_small_anchor");
        expect(panel.combination).toEqual([LAYOUT_OPTIONS.SMALL, LAYOUT_OPTIONS.ANCHOR]);
        expect(panel.list?.map((item) => item.name)).toEqual(["small+anchor"]);
    });

    it("adds an item at the beginning and reverts it through transaction history", () => {
        layoutHandler.startEditing("user.test");
        const pageCallback = vi.fn();

        const changed = layoutHandler.withTransaction("page1", (handler) =>
            handler.replaceItem("page1", "main", 0, {name: "inserted"}, ADD_MODES.beginning)
        );

        expect(changed).toBe(true);
        expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["inserted", "base", "second"]);
        expect(layoutHandler.hasRevertableActions()).toBe(true);

        expect(layoutHandler.revertAction(pageCallback)).toBe(true);
        expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base", "second"]);
        expect(pageCallback).toHaveBeenCalledWith(expect.objectContaining({location: "page1"}));
    });

    it("rejects add operations when item payload is missing", () => {
        layoutHandler.startEditing("user.test");

        expect(layoutHandler.replaceItem("page1", "main", 0, undefined as any, ADD_MODES.beforeIndex)).toBe(false);
        expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base", "second"]);
    });

    it("moves an item to another panel and restores both panels on revert", () => {
        layoutHandler.startEditing("user.test");

        const changed = layoutHandler.withTransaction("page1", (handler) =>
            handler.moveItem("page1", "main", 1, 1, "side")
        );

        expect(changed).toBe(true);
        expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base"]);
        expect(layoutHandler.getDirectPanelData("page1", "side")?.map((item) => item.name)).toEqual(["side", "second"]);

        expect(layoutHandler.revertAction(() => {})).toBe(true);
        expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base", "second"]);
        expect(layoutHandler.getDirectPanelData("page1", "side")?.map((item) => item.name)).toEqual(["side"]);
    });

    it("treats identical source and target move as a no-op", () => {
        expect(layoutHandler.moveItem("page1", "main", 0, 0)).toBe(true);
        expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base", "second"]);
    });
});





