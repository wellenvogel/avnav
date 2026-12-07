import {beforeAll, beforeEach, describe, expect, test, vi} from "vitest";
import layoutHandler, {ADD_MODES,LAYOUT_OPTIONS} from "@/util/layouthandler";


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
    });
    describe("edit functions", () => {
        beforeEach(() => {
            layoutHandler.setLayoutAndName(createLayout(), "user.test", true);
        });

        test("allows editing only for user layout names", () => {
            expect(layoutHandler.canEdit("user.custom")).toBe(true);
            expect(layoutHandler.canEdit("system.default")).toBe(false);
        });
        test("do not allow to edit an empty layout name", () => {
            expect(layoutHandler.canEdit(undefined)).toBe(false);
        })


        test("returns the most specific panel variant for active options", () => {
            const panel = layoutHandler.getPanelData("page1", "main", {
                [LAYOUT_OPTIONS.SMALL]: true,
                [LAYOUT_OPTIONS.ANCHOR]: true
            });
            expect(panel.name).toBe("main_small_anchor");
            expect(panel.combination).toEqual([LAYOUT_OPTIONS.SMALL, LAYOUT_OPTIONS.ANCHOR]);
            expect(panel.list?.map((item) => item.name)).toEqual(["small+anchor"]);
        });
        test("adds an item at the beginning and reverts it through transaction history", () => {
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

        test("rejects add operations when item payload is missing", () => {
            layoutHandler.startEditing("user.test");

            expect(layoutHandler.replaceItem("page1", "main", 0, undefined, ADD_MODES.beforeIndex)).toBe(false);
            expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base", "second"]);
        });

        test("moves an item to another panel and restores both panels on revert", () => {
            layoutHandler.startEditing("user.test");

            const changed = layoutHandler.withTransaction("page1", (handler) =>
                handler.moveItem("page1", "main", 1, 1, "side")
            );

            expect(changed).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base"]);
            expect(layoutHandler.getDirectPanelData("page1", "side")?.map((item) => item.name)).toEqual(["side", "second"]);

            expect(layoutHandler.revertAction(() => {
            })).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base", "second"]);
            expect(layoutHandler.getDirectPanelData("page1", "side")?.map((item) => item.name)).toEqual(["side"]);
        });

        test("treats identical source and target move as a no-op", () => {
            expect(layoutHandler.moveItem("page1", "main", 0, 0)).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base", "second"]);
        });
    })
});





