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
    describe("panel variants", () => {
        const small = LAYOUT_OPTIONS.SMALL;
        const anchor = LAYOUT_OPTIONS.ANCHOR;
        const allVariants = {
            layoutVersion: 1,
            widgets: {page1: {
                main: [{name: "base"}],
                main_small: [{name: "small"}],
                main_anchor: [{name: "anchor"}],
                main_small_anchor: [{name: "small+anchor"}]
            }}
        };
        const singleVariantsOnly = {
            layoutVersion: 1,
            widgets: {page1: {
                main: [{name: "base"}],
                main_small: [{name: "small"}],
                main_anchor: [{name: "anchor"}]
            }}
        };
        const smallVariantOnly = {
            layoutVersion: 1,
            widgets: {page1: {
                main: [{name: "base"}],
                main_small: [{name: "small"}]
            }}
        };
        const anchorVariantOnly = {
            layoutVersion: 1,
            widgets: {page1: {
                main: [{name: "base"}],
                main_anchor: [{name: "anchor"}]
            }}
        };
        const baseOnly = {
            layoutVersion: 1,
            widgets: {page1: {main: [{name: "base"}]}}
        };
        const emptyCombinedVariant = {
            layoutVersion: 1,
            widgets: {page1: {
                main: [{name: "base"}],
                main_small: [{name: "small"}],
                main_anchor: [{name: "anchor"}],
                main_small_anchor: []
            }}
        };
        const noPages = {layoutVersion: 1, widgets: {}};

        test("buildCandidateOptions returns an empty list when no options are set or both are false", () => {
            expect(layoutHandler.buildCandidateOptions({})).toEqual([]);
            expect(layoutHandler.buildCandidateOptions({[small]: false, [anchor]: false})).toEqual([]);
        });

        test("buildCandidateOptions returns only [small] or [anchor] when that option alone is true", () => {
            expect(layoutHandler.buildCandidateOptions({[small]: true})).toEqual([[small]]);
            expect(layoutHandler.buildCandidateOptions({[anchor]: true})).toEqual([[anchor]]);
        });

        test("buildCandidateOptions returns [small, anchor], [anchor], [small] in that order when both are true", () => {
            expect(layoutHandler.buildCandidateOptions({[anchor]: true, [small]: true})).toEqual([
                [small, anchor], [anchor], [small]
            ]);
        });

        describe("when all variants exist", () => {
            beforeEach(() => {
                layoutHandler.setLayoutAndName(allVariants, "user.test", true);
            });

            test("returns main when all panels exist and no options are set or both are false", () => {
                expect(layoutHandler.getPanelData("page1", "main", {})).toEqual({
                    name: "main", combination: [], list: [{name: "base"}]
                });
                expect(layoutHandler.getPanelData("page1", "main", {[small]: false, [anchor]: false})).toEqual({
                    name: "main", combination: [], list: [{name: "base"}]
                });
            });

            test("returns main_small when all panels exist and only small is true", () => {
                expect(layoutHandler.getPanelData("page1", "main", {[small]: true})).toEqual({
                    name: "main_small", combination: [small], list: [{name: "small"}]
                });
            });

            test("returns main_anchor when all panels exist and only anchor is true", () => {
                expect(layoutHandler.getPanelData("page1", "main", {[anchor]: true})).toEqual({
                    name: "main_anchor", combination: [anchor], list: [{name: "anchor"}]
                });
            });

            test("returns main_small_anchor when all panels exist and both options are true", () => {
                expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                    name: "main_small_anchor", combination: [small, anchor], list: [{name: "small+anchor"}]
                });
            });
        });

        test("returns main_anchor when both options are true and only main, main_small and main_anchor exist", () => {
            layoutHandler.setLayoutAndName(singleVariantsOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                name: "main_anchor", combination: [anchor], list: [{name: "anchor"}]
            });
        });

        test("returns main_small when both options are true and only main and main_small exist", () => {
            layoutHandler.setLayoutAndName(smallVariantOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                name: "main_small", combination: [small], list: [{name: "small"}]
            });
        });

        test("returns main when both options are true and only main exists", () => {
            layoutHandler.setLayoutAndName(baseOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                name: "main", combination: [], list: [{name: "base"}]
            });
        });

        test("returns main when only small is true and only main and main_anchor exist", () => {
            layoutHandler.setLayoutAndName(anchorVariantOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true})).toEqual({
                name: "main", combination: [], list: [{name: "base"}]
            });
        });

        test("returns main when only anchor is true and only main and main_small exist", () => {
            layoutHandler.setLayoutAndName(smallVariantOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[anchor]: true})).toEqual({
                name: "main", combination: [], list: [{name: "base"}]
            });
        });

        test("returns empty main_small_anchor when both options are true and all panels exist", () => {
            layoutHandler.setLayoutAndName(emptyCombinedVariant, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                name: "main_small_anchor",
                combination: [small, anchor],
                list: []
            });
        });

        test("returns only the name main when small is true and the requested page does not exist", () => {
            layoutHandler.setLayoutAndName(noPages, "user.test", true);
            expect(layoutHandler.getPanelData("missing", "main", {[small]: true})).toEqual({name: "main"});
        });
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
        test("delete an item from a panel and revert this", () => {
            layoutHandler.startEditing("user.test");
            const pageCallback = vi.fn();

            expect(layoutHandler.withTransaction("page1", (handler) =>
                handler.replaceItem("page1", "main", 0, undefined)
            )).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([{name: "second"}]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).toEqual([{name: "side"}]);
            expect(layoutHandler.hasRevertableActions()).toBe(true);

            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "base"}, {name: "second"}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).toEqual([{name: "side"}]);
            expect(layoutHandler.hasRevertableActions()).toBe(false);
            expect(pageCallback).toHaveBeenCalledTimes(1);
            expect(pageCallback).toHaveBeenCalledWith({location: "page1"});
        });

        test("add an item, move it to another panel at the end and revert the steps one by one", () => {
            layoutHandler.startEditing("user.test");
            const pageCallback = vi.fn();

            expect(layoutHandler.withTransaction("page1", (handler) =>
                handler.replaceItem("page1", "main", 0, {name: "inserted"}, ADD_MODES.beginning)
            )).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "inserted"}, {name: "base"}, {name: "second"}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).toEqual([{name: "side"}]);

            expect(layoutHandler.withTransaction("page1", (handler) =>
                handler.moveItem("page1", "main", 0, 1, "side")
            )).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "base"}, {name: "second"}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).toEqual([
                {name: "side"}, {name: "inserted"}
            ]);
            expect(layoutHandler.hasRevertableActions()).toBe(true);

            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "inserted"}, {name: "base"}, {name: "second"}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).toEqual([{name: "side"}]);
            expect(layoutHandler.hasRevertableActions()).toBe(true);
            expect(pageCallback).toHaveBeenCalledTimes(1);
            expect(pageCallback).toHaveBeenLastCalledWith({location: "page1"});

            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "base"}, {name: "second"}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).toEqual([{name: "side"}]);
            expect(layoutHandler.hasRevertableActions()).toBe(false);
            expect(pageCallback).toHaveBeenCalledTimes(2);
            expect(pageCallback).toHaveBeenLastCalledWith({location: "page1"});
            expect(layoutHandler.revertAction(pageCallback)).toBe(false);
            expect(pageCallback).toHaveBeenCalledTimes(2);
        });
        test.todo("add a panel for small and revert this")
        test.todo("remove a panel for small_anchor and revert this")
    })
});
