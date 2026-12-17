import React, {useEffect, useState} from "react";
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {userEvent} from "@testing-library/user-event";
import {afterEach, describe, expect, onTestFinished, test, vi} from "vitest";
import WidgetFactory, {filterByEditables, getFormatterParameters} from "@/components/WidgetFactory";
import {EditableKeyParameter, EditableStringParameter} from "@/util/EditableParameter";
import type {EditableParameterUI} from "@/components/EditableParameterUI";
import keys from "@/util/keys.ts";
import {FormatterFunction, ParametersWithName, WidgetDefinition} from "@/api/api.interface.ts";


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
//vi.mock("@/components/ExternalWidget", () => ({default: () => null}));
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

describe("formatter parameter editor", () => {
    const getParameter = () => WidgetFactory.getEditableWidgetParameters("test-speed")
        .find((item) => item.name === "formatterParameters") as EditableParameterUI;

    describe("formatter definitions", () => {
        test("renders editable fields for a named formatter and emits updates as an array", () => {
            const parameters = getFormatterParameters({formatter: "formatSpeed"});
            expect(parameters.map((parameter) => parameter.name)).toEqual(["unit", "numDigits", "prefixZero"]);

            const param = getParameter();
            const onChange = vi.fn();
            const Render = param.render;
            const {container} = render(<Render
                currentValues={{formatter: "formatSpeed", formatterParameters: ["kn", 3, false]}}
                onChange={onChange}
            />);

            const number = container.querySelector("input[type=number]");
            expect(number).not.toBeNull();
            fireEvent.change(number, {target: {value: "4"}});
            expect(onChange).toHaveBeenCalledWith({formatterParameters: ["kn", 4, false]});
        });

        test("uses parameters attached to a formatter function", () => {
            const parameters:ParametersWithName[]=[
                {name: "suffix", type: "STRING"},
                {name: "precision", type: "NUMBER"}
            ]
            const formatter:FormatterFunction = Object.assign((value: unknown) => String(value), {
                parameters: parameters
            });
            expect(getFormatterParameters({formatter}).map((parameter) => parameter.name))
                .toEqual(["suffix", "precision"]);

            const param = getParameter();
            const onChange = vi.fn();
            const Render = param.render;
            const {container} = render(<Render
                currentValues={{formatter, formatterParameters: ["kn", 3]}}
                onChange={onChange}
            />);
            fireEvent.change(container.querySelector("input[type=number]"), {target: {value: "4"}});
            expect(onChange).toHaveBeenCalledWith({formatterParameters: ["kn", 4]});
        });

        test("normalizes comma-separated values and detects changes", () => {
            const param = getParameter();
            expect(param.setValue({}, "kn,4")).toEqual({formatterParameters: ["kn", "4"]});
            expect(param.isChanged({formatterParameters: ["kn", 3]}, {formatterParameters: ["kn", 3]})).toBe(false);
            expect(param.isChanged({formatterParameters: ["kn", 4]}, {formatterParameters: ["kn", 3]})).toBe(true);
        });
    });

    describe("read-only parameters", () => {
        test("does not allow values to be set or reset", () => {
            const param = getParameter().clone({readOnly: true}) as EditableParameterUI;
            const values = {formatterParameters: ["kn", 3]};

            expect(param.setValue(values, ["ms", 4])).toEqual({formatterParameters: ["kn", 3]});
            expect(param.setValue(values, undefined)).toEqual({formatterParameters: ["kn", 3]});
            expect(param.reset(values)).toEqual({formatterParameters: ["kn", 3]});
        });

        test("renders formatter fields without editable controls or change callbacks", () => {
            const param = getParameter().clone({readOnly: true}) as EditableParameterUI;
            const onChange = vi.fn();
            const Render = param.render;
            const {container} = render(<Render
                currentValues={{formatter: "formatSpeed", formatterParameters: ["kn", 3, false]}}
                onChange={onChange}
            />);

            expect(container.querySelector("input")).toBeNull();
            expect(container.querySelector(".paramButtons .DefaultValue")).toBeNull();
            expect(screen.getByText("kn")).toBeInTheDocument();
            expect(screen.getByText("3")).toBeInTheDocument();
            expect(onChange).not.toHaveBeenCalled();
        });

        test("retains a formatter child's own read-only setting", () => {
            const parameters:ParametersWithName[]=[
                {name: "locked", type: "STRING", readOnly: true},
                {name: "editable", type: "STRING"}
            ]
            const formatter:FormatterFunction = Object.assign((value: unknown) => String(value), {
                parameters:parameters
            });
            const param = getParameter();
            const Render = param.render;
            const onChange = vi.fn();

            render(<Render currentValues={{formatter, formatterParameters: ["fixed", "open"]}}
                onChange={onChange}/>);
            expect(screen.getByText("fixed")).toBeInTheDocument();
            expect(screen.queryByDisplayValue("fixed")).not.toBeInTheDocument();
            fireEvent.change(screen.getByDisplayValue("open"), {target: {value: "changed"}});
            expect(onChange).toHaveBeenCalledWith({formatterParameters: ["fixed", "changed"]});
        });

        test("shows comma-separated read-only values when no formatter is selected", () => {
            const param = getParameter().clone({readOnly: true}) as EditableParameterUI;
            const values = {formatterParameters: ["kn", 3]};
            const onChange = vi.fn();
            const Render = param.render;
            const {container, rerender} = render(<Render
                currentValues={{...values, formatter: "formatSpeed"}}
                onChange={onChange}
            />);
            rerender(<Render currentValues={values} onChange={onChange}/>);
            expect(screen.getByText("kn,3")).toBeInTheDocument();
            expect(container.querySelector("input")).toBeNull();
            expect(onChange).not.toHaveBeenCalled();
        });
    });

    describe("validation", () => {
        test("reports invalid formatter child values", () => {
            const param = getParameter();
            const validValues = {formatter: "formatSpeed", formatterParameters: ["kn", 3, false]};
            const invalidValues = {formatter: "formatSpeed", formatterParameters: ["kn", "not-a-number", false]};

            expect(param.hasError(validValues)).toBe(false);
            expect(param.hasError(invalidValues)).toBe(true);
            expect(() => param.setValue(validValues, invalidValues.formatterParameters, true))
                .toThrow("invalid value");
        });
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

    })
    test("expect a re-registered widget to be handled as a new instance",async ()=>{
        const createSpy=vi.spyOn(WidgetFactory,'createWidget');
        onTestFinished(()=>{
            createSpy.mockReset()
        })

        const testWidget:WidgetDefinition={
            name:'lifecycle',
            caption:'lt1',
            renderHtml:vi.fn(()=>"text1"),
            initFunction:vi.fn()
        }
        const testWidget2:WidgetDefinition={
            name:'lifecycle',
            caption:'lt2',
            renderHtml:vi.fn(()=>"text2"),
            initFunction:vi.fn()
        }
        WidgetFactory.registerWidget(testWidget)
        const list1=[
            {
                name:"lifecycle",
            }
        ]
        //the keyFunction changes the key whenever important parameters are changing - here the caption
        const List=<T extends TWidgetBase> ({items}:{items:T[]}) => <DynamicList
            factory={WidgetFactory.createWidget}
            className={"testlist"} items={items}
            keyFunction={(idx:number,item:T) => `${idx}`}
        />
        const {container, rerender} = render(<List items={list1}/>)
        expect(screen.getByText("text1")).toBeInTheDocument()
        expect(testWidget.initFunction).toHaveBeenCalledOnce()
        expect(testWidget.renderHtml).toHaveBeenCalledOnce()
        rerender(<List items={list1}/>)
        expect(screen.getByText("text1")).toBeInTheDocument()
        expect(container.querySelector('.widget.lifecycle')).not.toBeNull()
        expect(testWidget.initFunction).toHaveBeenCalledOnce()
        expect(testWidget.renderHtml).toHaveBeenCalledTimes(2)
        //now deregister and re-register
        WidgetFactory.deregisterWidget(testWidget.name)
        WidgetFactory.registerWidget(testWidget2)
        rerender(<List items={list1}/>)
        expect(screen.getByText("text2")).toBeInTheDocument()
        expect(testWidget2.initFunction).toHaveBeenCalledOnce()
        expect(testWidget2.renderHtml).toHaveBeenCalledOnce()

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
        //screen.debug()
        expect(screen.queryByText("d1")).toBeInTheDocument()
        expect(screen.queryByText("s1")).toBeInTheDocument()
        expect(screen.queryByText("i1")).toBeInTheDocument()
        const ti=screen.queryByText("t1")
        expect(ti).toBeInTheDocument()
        ti.click()
        rerender(<DynamicList factory={factory} items={list1}/>)
        //screen.debug()
    })
})
