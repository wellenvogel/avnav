import React, {useEffect, useState} from "react";
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {userEvent} from "@testing-library/user-event";
import {afterEach, describe, expect, onTestFinished, test, vi} from "vitest";
import WidgetFactory, {filterByEditables, getFormatterParameters} from "@/components/WidgetFactory";
import {EditableKeyParameter, EditableStringParameter} from "@/util/EditableParameter";
import type {EditableParameterUI} from "@/components/EditableParameterUI";
import keys from "@/util/keys.ts";


const mocks = vi.hoisted(() => ({storeOptions: vi.fn(), storeData: {}}));
vi.mock("@/components/WidgetList", () => {
    const StateWidget=(props:any)=>{
        const [id,setId]=useState<number>(0);
        return <div className={"stateWidget"}
                    data-unit={props.unit}
                    data-caption={props.caption}
                    data-name={props.name}
                    data-storekeys={JSON.stringify(props.storeKeys||{})}
                    data-state={id}
                    onClick={()=>setId((id)=>id+1)}
        >{props.caption},{id}</div>
    }
    StateWidget.editableParameters= {
        caption: {}
    }
    return {
    default: [
        {name: "test-speed", caption: "Speed", formatter: "formatSpeed",
            formatterParameters: ["kn", 3], storeKeys: {value: "test.speed"}},
        {name: "test-default"},
        {name: "test-state",wclass:StateWidget},
    ]
    }
});
vi.mock("@/hoc/Dynamic", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/hoc/Dynamic")>(),
    useStore: (props, options) => {
        mocks.storeOptions(options);
        return {...props, ...mocks.storeData};
    }
}));
vi.mock("@/components/DirectWidget", () => ({
    default: Object.assign((props) => <div data-testid="direct" data-unit={props.unit} data-mode={props.mode}>{props.formatter?.(10)}</div>, {
        editableParameters: {caption: true, unit: true, formatter: true, formatterParameters: true, value: true}
    })
}));
vi.mock("@/components/UndefinedWidget", () => ({
    default: (props) => <div data-testid="undefined">{props.name}</div>
}));
vi.mock("@/components/ExternalWidget.jsx", () => ({default: () => null}));
vi.mock("@/components/CanvasGauges.jsx", () => ({GaugeRadial: () => null, GaugeLinear: () => null}));
vi.mock("@/components/MapWidget", () => ({default: () => null}));
vi.mock("@/components/OverlayDialog", () => ({}));
vi.mock("@/components/IconDialog", () => ({}));
vi.mock("@/util/itemFunctions", () => ({getItemIconProperties: vi.fn()}));
vi.mock("@/components/DialogContext", () => ({useDialogContext: () => ({showDialog: vi.fn()})}));

afterEach(() => {
    cleanup();
    mocks.storeOptions.mockClear();
    mocks.storeData = {};
});

describe("widget factory", () => {
    test("looks up widgets, falls back for unknown names and retains definitions", () => {
        expect(WidgetFactory.findWidget("Speed").name).toBe("test-speed");
        expect(WidgetFactory.findWidget("unknown")).toBeUndefined();
        expect(WidgetFactory.findWidgetDefinition(undefined)).toBe(-1);
        const fallback = WidgetFactory.createWidget({name: "unknown"});
        render(React.createElement(fallback, {}));
        expect(screen.getByTestId("undefined")).toHaveTextContent("unknown");
        expect(WidgetFactory.getAvailableWidgets().map((entry) => entry.name))
            .toEqual(["test-speed", "test-default","test-state"]);
    });

    test("filters editable values and preserves mapped store keys", () => {
        const parameters = [
            new EditableStringParameter({name: "caption"}),
            new EditableStringParameter({name: "locked", readOnly: true}),
            new EditableKeyParameter({name: "value"})
        ];
        expect(filterByEditables(parameters, {
            caption: "Heading", locked: "ignored", storeKeys: {value: "nav.gps.course"}
        })).toEqual({caption: "Heading", storeKeys: {value: "nav.gps.course"}});
    });

    test("creates direct widgets with merged store keys and configured formatter", () => {
        const Widget = WidgetFactory.createWidget({name: "test-speed"}, {storeKeys: {extra: "test.extra"}});
        render(<Widget/>);
        expect(screen.getByTestId("direct")).toHaveTextContent("19.4");
        expect(screen.getByTestId("direct")).toHaveAttribute("data-unit", "kn");
        expect(mocks.storeOptions).toHaveBeenLastCalledWith(expect.objectContaining({
            storeKeys: expect.objectContaining({value: "test.speed", extra: "test.extra",
                nightMode: expect.any(String), editing: expect.any(String)})
        }));
        const parameters = WidgetFactory.getEditableWidgetParameters("test-speed");
        expect(parameters.some((item) => item.name === "value")).toBe(false);
        expect(parameters.find((item) => item.name === "formatter").readOnly).toBe(true);
        expect(WidgetFactory.getEditableWidgetParameters("test-speed")).toBe(parameters);
    });

    test("renders formatter parameters and propagates changes as an array", () => {
        const params = getFormatterParameters({formatter: "formatSpeed"});
        expect(params.length).toBeGreaterThan(0);
        const param = WidgetFactory.getEditableWidgetParameters("test-speed")
            .find((item) => item.name === "formatterParameters") as EditableParameterUI;
        const onChange = vi.fn();
        const Render = param.render;
        const {container} = render(<Render currentValues={{formatter: "formatSpeed", formatterParameters: ["kn", 3]}}
            onChange={onChange}/>);
        const number = container.querySelector("input[type=number]");
        expect(number).not.toBeNull();
        fireEvent.change(number, {target: {value: "4"}});
        expect(onChange).toHaveBeenCalledWith({formatterParameters: ["kn", 4]});
        expect(param.setValue({}, "kn,4")).toEqual({formatterParameters: ["kn", "4"]});
        expect(param.isChanged({formatterParameters: ["kn", 3]}, {formatterParameters: ["kn", 3]})).toBe(false);
        expect(param.isChanged({formatterParameters: ["kn", 4]}, {formatterParameters: ["kn", 3]})).toBe(true);
    });

    test("read-only formatter parameters cannot be changed or reset", () => {
        const param = WidgetFactory.getEditableWidgetParameters("test-speed")
            .find((item) => item.name === "formatterParameters").clone({readOnly: true}) as EditableParameterUI;
        const values = {formatterParameters: ["kn", 3]};
        expect(param.setValue(values, ["ms", 4])).toEqual({formatterParameters: ["kn", 3]});
        expect(param.setValue(values, undefined)).toEqual({formatterParameters: ["kn", 3]});
        expect(param.reset(values)).toEqual({formatterParameters: ["kn", 3]});
        const onChange = vi.fn();
        const Render = param.render;
        const {container, rerender} = render(<Render currentValues={{...values, formatter: "formatSpeed"}} onChange={onChange}/>);
        expect(container.querySelector("input")).toBeNull();
        expect(container.querySelector(".paramButtons .DefaultValue")).toBeNull();
        expect(screen.getByText("kn")).toBeInTheDocument();
        expect(screen.getByText("3")).toBeInTheDocument();
        rerender(<Render currentValues={values} onChange={onChange}/>);
        expect(screen.getByText("kn,3")).toBeInTheDocument();
        expect(container.querySelector("input")).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
    });

    test("retains a formatter child parameter's own read-only setting", () => {
        const formatterName = "test-readonly-child";
        const formatter = Object.assign((value:unknown) => String(value), {
            parameters: [
                {name: "locked", type: "STRING", readOnly: true},
                {name: "editable", type: "STRING"}
            ]
        });
        try {
            WidgetFactory.registerFormatter(formatterName, formatter);
            const param = WidgetFactory.getEditableWidgetParameters("test-speed")
                .find((item) => item.name === "formatterParameters");
            const Render = param.render;
            const onChange = vi.fn();
            render(<Render currentValues={{formatter: formatterName, formatterParameters: ["fixed", "open"]}}
                onChange={onChange}/>);
            expect(screen.getByText("fixed")).toBeInTheDocument();
            fireEvent.change(screen.getByDisplayValue("open"), {target: {value: "changed"}});
            expect(onChange).toHaveBeenCalledWith({formatterParameters: ["fixed", "changed"]});
        } finally {
            WidgetFactory.deregisterFormatter(formatterName);
        }
    });

    test("filters reserved properties returned by update functions", () => {
        const Widget = WidgetFactory.createWidget({name: "test-default"}, {
            updateFunction: () => ({name: "changed", nightMode: false, editing: false, value: 5})
        });
        render(React.createElement(Widget, {}));
        const {updateFunction} = mocks.storeOptions.mock.calls[0][0];
        expect(updateFunction({nightMode: true, editing: true})).toEqual({value: 5});
    });

    test("registers custom widgets and formatters and rejects duplicates", () => {
        const widgetName = "test-registered-widget";
        const formatterName = "test-registered-formatter";
        const formatter = vi.fn((value) => `formatted ${value}`);
        try {
            WidgetFactory.registerFormatter(formatterName, formatter);
            expect(() => WidgetFactory.registerFormatter(formatterName, formatter)).toThrow("already exists");
            WidgetFactory.registerWidget({name: widgetName, formatter: formatterName});
            expect(() => WidgetFactory.registerWidget({name: widgetName, formatter: formatterName})).toThrow("already exists");
            const Widget = WidgetFactory.createWidget({name: widgetName});
            render(React.createElement(Widget, {}));
            expect(screen.getByTestId("direct")).toHaveTextContent("formatted 10");
            expect(formatter).toHaveBeenCalledWith(10);
            expect(() => WidgetFactory.registerWidget({name: "invalid"})).toThrow("formatter must be set");
        } finally {
            WidgetFactory.deregisterWidget(widgetName);
            WidgetFactory.deregisterFormatter(formatterName);
        }
    });
});

describe("widget component lifecycle", () => {
    type TWidgetBase=Record<string, unknown> & {
        name:string;
    }
    interface DynamicListProps<T> {
        items?: readonly T[];
        factory: (item: T) => ((props:Record<string,any>)=>React.ReactNode);
        className?: string;
        addParam?:Record<string, any>,
        keyFunction?:(idx:number,item:T) => string;
    }
    function DynamicList<T extends TWidgetBase>({
                                                    items = [],
                                                    factory,
                                                    className = 'dynamic-list',
                                                    addParam,keyFunction,
                                                }: DynamicListProps<T>): React.JSX.Element {
        return (
            <div className={className}>
                {items.map((item, idx) => {
                    //const key = `${idx}:${item.key ?? serializeItemKey(item)}`;
                    const key=keyFunction?keyFunction(idx,item):`${idx}`
                    const render=factory(item);
                    return <div key={key} data-key={key}>{render({...addParam,_pos:key})}</div>;
                })}
            </div>
        );
    }
    const user=userEvent.setup()
    const wlist1=[
        {
            name:"test-state",
            caption:'test state',
            storeKeys: {
                value:keys.nav.gps.lon
            }
        }
    ]
    const wlist2=[
        {
            name:"DirectWidget",
            storeKeys: {
                value:keys.nav.gps.lon
            }
        }
    ]
    test("instantiate the state widget and render 2x - ensure state is kept",async ()=>{
        const createSpy=vi.spyOn(WidgetFactory,'createWidget');
        onTestFinished(()=>{
            createSpy.mockReset()
        })
        const {container, rerender} = render(<DynamicList addParam={{mode:'test'}} factory={WidgetFactory.createWidget} items={wlist1}/>)
        //screen.debug()
        let stateWidget=container.querySelector('.stateWidget')
        expect(stateWidget).not.toBeNull()
        expect(stateWidget.getAttribute('data-state')).toEqual("0")
        expect(createSpy).toHaveBeenCalledTimes(1)
        expect(createSpy.mock.calls[0][0]).toMatchObject({name:"test-state"})
        await user.click(stateWidget)
        console.log("second")
        rerender(<DynamicList addParam={{mode:'test'}} factory={WidgetFactory.createWidget} items={[...wlist1,...wlist2]
        }/>)
        expect(createSpy).toHaveBeenCalledTimes(3)
        expect(createSpy.mock.calls[1][0]).toMatchObject({name:"test-state"})
        stateWidget=container.querySelector('.stateWidget')
        expect(stateWidget).not.toBeNull()
        expect(stateWidget.getAttribute('data-state')).toEqual("1")
        //screen.debug()

    })
    test("change parameters for a widget and expect it to be recreated when the key changes",async ()=>{
        const createSpy=vi.spyOn(WidgetFactory,'createWidget');
        onTestFinished(()=>{
            createSpy.mockReset()
        })
        const updatedList=[
            {...wlist1[0],
                caption:'test state updated',
            }
        ]
        //the keyFunction changes the key whenever important parameters are changing - here the caption
        const List=<T extends TWidgetBase> ({items}:{items:T[]}) => <DynamicList
            factory={WidgetFactory.createWidget}
            className={"testlist"} items={items}
            keyFunction={(idx:number,item:T) => `${idx}${item.caption||""}`}
        />
        const {container, rerender} = render(<List items={wlist1}/>)
        //screen.debug()
        let stateWidget=container.querySelector('.stateWidget')
        expect(stateWidget).not.toBeNull()
        expect(stateWidget.getAttribute('data-state')).toEqual("0")
        expect(createSpy).toHaveBeenCalledTimes(1)
        expect(createSpy.mock.calls[0][0]).toMatchObject({name:"test-state"})
        expect(stateWidget.getAttribute('data-caption')).toEqual("test state")
        await user.click(stateWidget)
        //console.log("second")
        rerender(<List
            items={updatedList        }/>)
        expect(createSpy).toHaveBeenCalledTimes(2)
        expect(createSpy.mock.calls[1][0]).toMatchObject({name:"test-state"})
        stateWidget=container.querySelector('.stateWidget')
        expect(stateWidget).not.toBeNull()
        expect(stateWidget.getAttribute('data-caption')).toEqual("test state updated")
        expect(stateWidget.getAttribute('data-state')).toEqual("0")
        //screen.debug()
    })
})

describe("Playground",()=>{
    type KeyableItem = Record<string, unknown> & {
        key?: string | number;
    };
    interface DynamicListProps<T extends KeyableItem> {
        items?: readonly T[];
        factory: (item: T,key?:string|number) => ((props:Record<string,any>)=>React.ReactNode);
        className?: string;
    }
    function serializeItemKey(item:KeyableItem){
        return item.key||(new Date().getTime()).toString();
    }
    function DynamicList<T extends KeyableItem>({
                                                           items = [],
                                                           factory,
                                                           className = 'dynamic-list',
                                                       }: DynamicListProps<T>): React.JSX.Element {
        return (
            <div className={className}>
                {items.map((item, idx) => {
                    //const key = `${idx}:${item.key ?? serializeItemKey(item)}`;
                    const key=`${idx}`
                    const render=factory(item);
                    return <div key={key} data-key={key}>{render({runtime:key})}</div>;
                })}
            </div>
        );
    }
    function TestItem(item):React.ReactNode{
        const [id,setId]=useState<number>(0);
        return <div
            className="testitem"
            onClick={() => {
                setId((id) => id + 1)
                console.log("testitem click", id);
            }}
            data-id={id}
            data-runtime={item.runtime}>
            {item.label}</div>
    }
    function factory(item:KeyableItem):((props:Record<string,any>)=>React.ReactNode) {
        const Default=(item)=><div>{item.label+""}</div>;
        if (item.type ==='div') return ()=><div>{item.label+""}</div>
        else if (item.type === 'span') return ()=><span>{item.label+""}</span>
        else if (item.type === 'test') return ({runtime})=><TestItem {...item} runtime={runtime}></TestItem>
        else return ()=><Default  {...item}/>
    }
    const list1=[
        {type:'div',label:'d1'},
        {type:'div',label:'d2'},
        {type:'span',label:'s1'},
        {type:'invalid',label:'i1'},
        {type:'test',label:'t1'},
    ]
    test("dynlist1",async ()=>{
        const {container, rerender} = render(<DynamicList factory={factory} items={list1}/>)
        screen.debug()
        expect(screen.queryByText("d1")).toBeInTheDocument()
        expect(screen.queryByText("s1")).toBeInTheDocument()
        expect(screen.queryByText("i1")).toBeInTheDocument()
        const ti=screen.queryByText("t1")
        expect(ti).toBeInTheDocument()
        ti.click()
        rerender(<DynamicList factory={factory} items={list1}/>)
        screen.debug()
    })
})
