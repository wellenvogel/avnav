import {beforeAll, beforeEach, describe, expect, test, vi} from "vitest";
import layoutHandler, {ADD_MODES, LAYOUT_OPTIONS, layoutLoader} from "@/util/layouthandler";
import globalstore from "@/util/globalstore";
import keys from "@/util/keys";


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
                    name: "main", combination: [], list: [{name: "base",key:expect.anything()}]
                });
                expect(layoutHandler.getPanelData("page1", "main", {[small]: false, [anchor]: false})).toEqual({
                    name: "main", combination: [], list: [{name: "base",key:expect.anything()}]
                });
            });

            test("returns main_small when all panels exist and only small is true", () => {
                expect(layoutHandler.getPanelData("page1", "main", {[small]: true})).toEqual({
                    name: "main_small", combination: [small], list: [{name: "small",key:expect.anything()}]
                });
            });

            test("returns main_anchor when all panels exist and only anchor is true", () => {
                expect(layoutHandler.getPanelData("page1", "main", {[anchor]: true})).toEqual({
                    name: "main_anchor", combination: [anchor], list: [{name: "anchor",key:expect.anything()}]
                });
            });

            test("returns main_small_anchor when all panels exist and both options are true", () => {
                expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                    name: "main_small_anchor", combination: [small, anchor], list: [{name: "small+anchor",key:expect.anything()}]
                });
            });
        });

        test("returns main_anchor when both options are true and only main, main_small and main_anchor exist", () => {
            layoutHandler.setLayoutAndName(singleVariantsOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                name: "main_anchor", combination: [anchor], list: [{name: "anchor",key:expect.anything()}]
            });
        });

        test("returns main_small when both options are true and only main and main_small exist", () => {
            layoutHandler.setLayoutAndName(smallVariantOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                name: "main_small", combination: [small], list: [{name: "small",key:expect.anything()}]
            });
        });

        test("returns main when both options are true and only main exists", () => {
            layoutHandler.setLayoutAndName(baseOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true, [anchor]: true})).toEqual({
                name: "main", combination: [], list: [{name: "base",key:expect.anything()}]
            });
        });

        test("returns main when only small is true and only main and main_anchor exist", () => {
            layoutHandler.setLayoutAndName(anchorVariantOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[small]: true})).toEqual({
                name: "main", combination: [], list: [{name: "base",key:expect.anything()}]
            });
        });

        test("returns main when only anchor is true and only main and main_small exist", () => {
            layoutHandler.setLayoutAndName(smallVariantOnly, "user.test", true);
            expect(layoutHandler.getPanelData("page1", "main", {[anchor]: true})).toEqual({
                name: "main", combination: [], list: [{name: "base",key:expect.anything()}]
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
            globalstore["clear"](true)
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
            expect(layoutHandler.withTransaction('page1',()=>{
                return layoutHandler.moveItem("page1", "main", 0, 0)
            })).toBe(false);
            expect(layoutHandler.getDirectPanelData("page1", "main")?.map((item) => item.name)).toEqual(["base", "second"]);
        });
        test("delete an item from a panel and revert this", () => {
            layoutHandler.startEditing("user.test");
            const pageCallback = vi.fn();
            const storeCallback= vi.fn();
            globalstore.register(storeCallback,keys.gui.global.layoutReverts);
            expect(layoutHandler.withTransaction("page1", (handler) =>
                handler.replaceItem("page1", "main", 0, undefined)
            )).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).
                toEqual([{name: "second",key:expect.anything()}]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).
                toEqual([{name: "side",key:expect.anything()}]);
            expect(layoutHandler.hasRevertableActions()).toBe(true);
            expect(storeCallback).toHaveBeenCalledExactlyOnceWith([keys.gui.global.layoutReverts])
            expect(globalstore.getData(keys.gui.global.layoutReverts)).toEqual(1);
            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "base",key:expect.anything()}, {name: "second",key:expect.anything()}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).
                toEqual([{name: "side",key:expect.anything()}]);
            expect(layoutHandler.hasRevertableActions()).toBe(false);
            expect(pageCallback).toHaveBeenCalledTimes(1);
            expect(pageCallback).toHaveBeenCalledWith({location: "page1"});
            expect(storeCallback).toHaveBeenCalledTimes(2)
            expect(globalstore.getData(keys.gui.global.layoutReverts)).toEqual(0)
        });

        test("add an item, move it to another panel at the end and revert the steps one by one", () => {
            layoutHandler.startEditing("user.test");
            const pageCallback = vi.fn();

            expect(layoutHandler.withTransaction("page1", (handler) =>
                handler.replaceItem("page1", "main", 0, {name: "inserted"}, ADD_MODES.beginning)
            )).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "inserted",key:expect.anything()}, {name: "base",key:expect.anything()},
                {name: "second",key:expect.anything()}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).
              toEqual([{name: "side",key:expect.anything()}]);

            expect(layoutHandler.withTransaction("page1", (handler) =>
                handler.moveItem("page1", "main", 0, 1, "side")
            )).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "base",key:expect.anything()}, {name: "second",key:expect.anything()}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).toEqual([
                {name: "side",key:expect.anything()}, {name: "inserted",key:expect.anything()}
            ]);
            expect(layoutHandler.hasRevertableActions()).toBe(true);

            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "inserted",key:expect.anything()}, {name: "base",key:expect.anything()}, {name: "second",key:expect.anything()}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).
                toEqual([{name: "side",key:expect.anything()}]);
            expect(layoutHandler.hasRevertableActions()).toBe(true);
            expect(pageCallback).toHaveBeenCalledTimes(1);
            expect(pageCallback).toHaveBeenLastCalledWith({location: "page1"});

            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getDirectPanelData("page1", "main")).toEqual([
                {name: "base",key:expect.anything()}, {name: "second",key:expect.anything()}
            ]);
            expect(layoutHandler.getDirectPanelData("page1", "side")).
                toEqual([{name: "side",key:expect.anything()}]);
            expect(layoutHandler.hasRevertableActions()).toBe(false);
            expect(pageCallback).toHaveBeenCalledTimes(2);
            expect(pageCallback).toHaveBeenLastCalledWith({location: "page1"});
            expect(layoutHandler.revertAction(pageCallback)).toBe(false);
            expect(pageCallback).toHaveBeenCalledTimes(2);
        });
        test("adds a small panel and reverts the panel configuration and options", () => {
            layoutHandler.startEditing("user.test");
            layoutHandler.setTemporaryOptionValues({small: false, anchor: false});
            const pageCallback = vi.fn();
            const originalPanels = layoutHandler.getPagePanels("page1");

            expect(layoutHandler.getDirectPanelData("page1", "side_small")).toBeUndefined();
            layoutHandler.withTransaction("page1", (handler) => {
                handler.getDirectPanelData("page1", "side_small", true);
                handler.setTemporaryOptionValues({small: true});
                return true;
            });

            expect(layoutHandler.getPagePanels("page1")).toEqual([...originalPanels, "side_small"]);
            expect(layoutHandler.getPanelData("page1", "side", {small: true})).toEqual({
                name: "side_small", combination: [LAYOUT_OPTIONS.SMALL], list: []
            });
            expect(layoutHandler.getOptionValues(layoutHandler.getOptionsAsArray())).toMatchObject({small: true, anchor: false});
            expect(layoutHandler.hasRevertableActions()).toBe(true);
            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getPagePanels("page1")).toEqual(originalPanels);
            expect(layoutHandler.getDirectPanelData("page1", "side_small")).toBeUndefined();
            expect(layoutHandler.getPanelData("page1", "side", {small: true})).toEqual({
                name: "side", combination: [], list: [{name: "side",key:expect.anything()}]
            });
            expect(layoutHandler.getOptionValues(layoutHandler.getOptionsAsArray())).toMatchObject({small: false, anchor: false});
            expect(layoutHandler.hasRevertableActions()).toBe(false);
            expect(pageCallback).toHaveBeenCalledExactlyOnceWith({location: "page1"});
        });

        test("removes a small_anchor panel and restores its contents and options on revert", () => {
            layoutHandler.startEditing("user.test");
            layoutHandler.setTemporaryOptionValues({small: true, anchor: true});
            const pageCallback = vi.fn();
            const originalPanels = layoutHandler.getPagePanels("page1");

            layoutHandler.withTransaction("page1", (handler) => {
                expect(handler.removePanel("page1", "main_small_anchor")).toBe(true);
                handler.setTemporaryOptionValues({small: false, anchor: false});
                return true;
            });

            expect(layoutHandler.getPagePanels("page1")).toEqual(
                originalPanels.filter((panel) => panel !== "main_small_anchor")
            );
            expect(layoutHandler.getDirectPanelData("page1", "main_small_anchor")).toBeUndefined();
            expect(layoutHandler.getPanelData("page1", "main", {small: true, anchor: true})).toEqual({
                name: "main_anchor", combination: [LAYOUT_OPTIONS.ANCHOR], list: [{name: "anchor",key:expect.anything()}]
            });
            expect(layoutHandler.getOptionValues(layoutHandler.getOptionsAsArray())).toMatchObject({small: false, anchor: false});
            expect(layoutHandler.hasRevertableActions()).toBe(true);

            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getPagePanels("page1")).toEqual(originalPanels);
            expect(layoutHandler.getPanelData("page1", "main", {small: true, anchor: true})).toEqual({
                name: "main_small_anchor",
                combination: [LAYOUT_OPTIONS.SMALL, LAYOUT_OPTIONS.ANCHOR],
                list: [{name: "small+anchor",key:expect.anything()}]
            });
            expect(layoutHandler.getOptionValues(layoutHandler.getOptionsAsArray())).toMatchObject({small: true, anchor: true});
            expect(layoutHandler.hasRevertableActions()).toBe(false);
            expect(pageCallback).toHaveBeenCalledExactlyOnceWith({location: "page1"});
        });
        test("set some options with config transaction and revert them",()=>{
            layoutHandler.startEditing("user.test");
            const PAGE="page1"
            layoutHandler.setTemporaryOptionValues({small: true, anchor: true});
            const pageCallback = vi.fn();
            const originalOptions=layoutHandler.getLayoutOptions()
            const updatedOptions={buttons:{
                button1:{
                    name:'button1'
                }
                }}
            layoutHandler.withTransaction(PAGE,(handler)=>{
                handler.updateLayoutOptions({...originalOptions,...updatedOptions});
                return true;
            })
            expect(layoutHandler.getLayoutOptions()).toEqual({...originalOptions,...updatedOptions});
            expect(layoutHandler.hasRevertableActions()).toBe(true);
            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(pageCallback).toHaveBeenCalledExactlyOnceWith({location: PAGE});
            expect(layoutHandler.getLayoutOptions()).toEqual(originalOptions);
        })

        test("updates CSS in a transaction and restores the original stylesheet on revert", () => {
            const originalCss = ".test-widget { color: red; }";
            const updatedCss = ".test-widget { color: blue; }";
            layoutHandler.setLayoutAndName({...createLayout(), css: originalCss}, "user.test", true);
            layoutHandler.startEditing("user.test");
            const pageCallback = vi.fn();

            expect(layoutHandler.getCss()).toBe(originalCss);
            expect(document.querySelector("#layoutStyle")?.textContent).toBe(originalCss);
            expect(layoutHandler.withTransaction("page1", (handler) => handler.updateCss(updatedCss))).toBe(true);
            expect(layoutHandler.getCss()).toBe(updatedCss);
            expect(document.querySelector("#layoutStyle")?.textContent).toBe(updatedCss);
            expect(layoutHandler.hasRevertableActions()).toBe(true);
            expect(globalstore.getData(keys.gui.global.layoutReverts)).toBe(1);

            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getCss()).toBe(originalCss);
            expect(document.querySelector("#layoutStyle")?.textContent).toBe(originalCss);
            expect(layoutHandler.hasRevertableActions()).toBe(false);
            expect(globalstore.getData(keys.gui.global.layoutReverts)).toBe(0);
            expect(pageCallback).toHaveBeenCalledExactlyOnceWith({location: "page1"});
        });

        test("updates layout properties in a transaction and restores them on revert", () => {
            const originalProperties = {
                [keys.properties.dashboardNum]: 3,
                [keys.properties.baseFontSize]: 14,
                [keys.properties.layers.ais]: true
            };
            const updatedProperties = {
                [keys.properties.dashboardNum]: 5,
                [keys.properties.widgetFontSize]: 18,
                [keys.properties.layers.ais]: false
            };
            layoutHandler.setLayoutAndName({...createLayout(), properties: originalProperties}, "user.test", true);
            layoutHandler.startEditing("user.test");
            const pageCallback = vi.fn();

            expect(layoutHandler.getLayoutProperties()).toEqual(originalProperties);
            expect(Object.keys(layoutHandler.getAllowedLayoutProperties())).not.toContain(keys.properties.layoutName);
            expect(layoutHandler.withTransaction("page1", (handler) => {
                handler.updateLayoutProperties(updatedProperties);
                return true;
            })).toBe(true);
            expect(layoutHandler.getLayoutProperties()).toEqual(updatedProperties);
            expect(layoutHandler.hasRevertableActions()).toBe(true);
            expect(globalstore.getData(keys.gui.global.layoutReverts)).toBe(1);

            expect(layoutHandler.revertAction(pageCallback)).toBe(true);
            expect(layoutHandler.getLayoutProperties()).toEqual(originalProperties);
            expect(layoutHandler.hasRevertableActions()).toBe(false);
            expect(globalstore.getData(keys.gui.global.layoutReverts)).toBe(0);
            expect(pageCallback).toHaveBeenCalledExactlyOnceWith({location: "page1"});
        });

    })
    describe("widget keys",()=>{
        const TLAYOUT={
            layoutVersion: 1,
            widgets:{
                page1: {
                    panel1: [
                        {name: "w1"},
                        {name: "w2"}
                    ],
                    panel2: [
                        {name: "x1"},
                        {name: "x1"}
                    ]
                }
            }
        }
        const iterateWidgets=(layoutWidgets:any,callback:(widget:any,path:string)=>void)=>{
            for (const page in layoutWidgets) {
                let path=page;
                for (const pidx in layoutWidgets[page]){
                    path+="."+pidx
                    const panel=layoutWidgets[page][pidx]
                    Array.from(panel).forEach((widget,idx)=>{
                        path+="."+idx
                        callback(widget,path)
                    })

                }
            }
        }
        beforeEach(()=>{
            layoutHandler.resetEditing()
            layoutHandler.setLayoutAndName(TLAYOUT,"user.test")
        })
        test("the layouthandler sets unique keys at the widgets",()=>{
            const widgets=layoutHandler.getLayoutWidgets()
            const usedKeys=[]
            const count=vi.fn()
            iterateWidgets(widgets,(widget,path)=>{
                count()
                const key=widget.key
                expect(key,`no key in ${path}`).not.toBeNullable()
                expect(usedKeys,`key ${key} is not unique`).not.toContain(key)
                usedKeys.push(key)
            })
            expect(count,"not all widgets found").toHaveBeenCalledTimes(4)
        })
        test("uniqe keys in a layout do not change when reverting during edit",()=>{
            const widgets=layoutHandler.getLayoutWidgets()
            //remember used keys
            const usedKeys=[]
            const count=vi.fn()
            iterateWidgets(widgets,(widget,path)=> {
                count()
                const key = widget.key
                expect(key,`no key in ${path}`).not.toBeNullable()
                usedKeys.push(key)
            })
            layoutHandler.startEditing("user.test")
            layoutHandler.withTransaction('page1',()=>{
                layoutHandler.moveItem('page1','panel1',1,0)
                return true
            })
            //the widget w2 should have been moved to idx 0 in panel 1, key must remain
            expect(layoutHandler.getLayoutWidgets().page1.panel1[0].name).toEqual('w2')
            expect(layoutHandler.getLayoutWidgets().page1.panel1[0].key).toEqual(usedKeys[1])
            layoutHandler.revertAction()
            expect(layoutHandler.getLayoutWidgets().page1.panel1[0].name).toEqual('w1')
            let idx=0
            iterateWidgets(layoutHandler.getLayoutWidgets(),(widget,path)=> {
                const key = widget.key
                expect(key,`no key in ${path}`).not.toBeNullable()
                expect(key,`key of ${path} changed`).toEqual(usedKeys[idx])
                idx++
            })
        })
        test.each([
            ['modified'],
            ['added']
            ])("an %s widget should get a changed key",(mode)=>{
            const widgets=layoutHandler.getLayoutWidgets()
            //remember used keys
            const usedKeys=[]
            const count=vi.fn()
            iterateWidgets(widgets,(widget,path)=> {
                count()
                const key = widget.key
                expect(key,`no key in ${path}`).not.toBeNullable()
                usedKeys.push(key)
            })
            expect(count,"not all widgets found").toHaveBeenCalledTimes(4)
            layoutHandler.startEditing("user.test")
            layoutHandler.withTransaction('page1',()=>{
                layoutHandler.replaceItem('page1','panel1',0,{
                    name:'w3'
                },(mode === 'modified')?undefined:ADD_MODES.afterIndex
                )
                return true
            })
            const index=(mode === 'modified')?0:1
            const newItem=layoutHandler.getLayoutWidgets().page1.panel1[index]
            expect(newItem.name).toEqual('w3')
            expect(newItem.key).not.toBeNullable()
            expect(usedKeys).not.toContain(newItem.key)
        })
        test("when storing a layout the widget keys will be removed",async ()=>{
            iterateWidgets(layoutHandler.getLayoutWidgets(),(widget,path)=> {
                const key = widget.key
                expect(key,`no key in ${path}`).not.toBeNullable()
            })
            globalstore.storeData(keys.gui.capabilities.uploadLayout,false)
            await layoutLoader.uploadLayout('uploadtest',layoutHandler.getLayout())
            const layouts=await layoutLoader.listLayouts()
            expect(layouts.length).toEqual(2) //system.default and our
            expect(layouts[1].name).toEqual("user.uploadtest")
            expect(layouts[1].server).toBeFalsy()
            const restored=await layoutLoader.loadLayout('user.uploadtest')
            expect(restored).not.toBeNullable()
            const count=vi.fn()
            iterateWidgets(restored.widgets,(widget,path)=> {
                count()
                expect(widget.key,`widget ${path} should not have a key`).toBeNullable()
            })
            expect(count).toHaveBeenCalledTimes(4)
        })
    })
});
