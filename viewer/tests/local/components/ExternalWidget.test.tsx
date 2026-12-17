import React from "react";
import {cleanup, render, screen} from "@testing-library/react";
import {afterEach, describe, expect, test, vi} from "vitest";
import ExternalWidget from "@/components/ExternalWidget";
import type {WidgetFrameProps} from "@/components/WidgetBase";
import {userEvent} from "@testing-library/user-event";

vi.mock("@/components/WidgetBase", () => ({
    WidgetFrame: (props:WidgetFrameProps) => <div data-testid="widget-frame"
        data-class={props.addClass} data-resize={props.resizeSequence}>{props.children}</div>
}));
vi.mock("@/components/ErrorBoundary", () => ({
    ErrorBoundary: ({children}:{children:React.ReactNode}) => <>{children}</>
}));
vi.mock("@/components/UserHtml", () => ({
    UserHtml: ({userHtml}:{userHtml:React.ReactNode}) => <div data-testid="user-html">{userHtml}</div>
}));

afterEach(cleanup);

describe("external widget rendering", () => {
    test("initializes, translates, renders HTML and finalizes with a shared context", () => {
        const init = vi.fn();
        const finalize = vi.fn();
        const translate = vi.fn((props) => ({...props, caption: "translated"}));
        const renderHtml = vi.fn(function(this:object, props:Record<string, unknown>, context:object) {
            expect(this).toBe(context);
            return `<b>${String(props.caption)}</b>`;
        });
        const {rerender, unmount} = render(<ExternalWidget name="user" dragId={1}
            caption="original" initFunction={init} finalizeFunction={finalize}
            translateFunction={translate} renderHtml={renderHtml}/>);

        expect(init).toHaveBeenCalledOnce();
        expect(renderHtml).toHaveBeenCalledOnce();
        expect(renderHtml.mock.calls[0][0]).toMatchObject({caption: "translated"});
        expect(screen.getByTestId("user-html")).toHaveTextContent("translated");
        expect(screen.getByTestId("widget-frame")).toHaveAttribute("data-class", "externalWidget");

        rerender(<ExternalWidget name="user" dragId={1} caption="updated"
            initFunction={init} finalizeFunction={finalize}
            translateFunction={translate} renderHtml={renderHtml}/>);
        expect(init).toHaveBeenCalledOnce();
        expect(renderHtml).toHaveBeenCalledTimes(2);
        unmount();
        expect(finalize).toHaveBeenCalledOnce();
        expect(finalize.mock.calls[0][0]).toBe(init.mock.calls[0][0]);
    });

    test("renders canvases, supports explicit redraw and reports render errors", () => {
        const renderCanvas = vi.fn();
        const renderHtml = vi.fn(() => { throw new Error("broken"); });
        const tv=(new Date()).getTime()
        const init = vi.fn((ctx)=>{ctx.testval=tv});
        const finalize = vi.fn();
        const widgetDescription={
            name:'canvas',
            renderCanvas: renderCanvas,
            renderHtml:renderHtml,
            initFunction:init,
            finalizeFunction:finalize,
        }
        const {container, rerender,unmount} = render(<ExternalWidget key={1} {...widgetDescription} />);
        expect(container.querySelector("canvas")).toBeInTheDocument();
        expect(renderCanvas).toHaveBeenCalledOnce();
        expect(renderCanvas.mock.calls[0][0]).toBeInstanceOf(HTMLCanvasElement);
        expect(init).toHaveBeenCalledOnce()
        expect(screen.getByTestId("user-html")).toHaveTextContent("render error");
        rerender(<ExternalWidget key={1} {...widgetDescription}/>);
        expect(init).toHaveBeenCalledOnce()
        expect(renderCanvas).toHaveBeenCalledTimes(2);
        unmount();
        expect(finalize).toHaveBeenCalledOnce()
        expect(finalize.mock.calls[0][0]).toMatchObject({testval:tv})
    });
    test("widget re-renders on triggerRedraw", async () => {
        const renderHtml = vi.fn((_:any,ctx:any)=>`hello ${ctx.count}`);
        let context;
        const init = vi.fn((ctx)=>{context=ctx;ctx.count=0});
        const finalize = vi.fn();
        const widgetDescription={
            name:'canvas',
            renderHtml: renderHtml,
            initFunction:init,
            finalizeFunction:finalize,
        }
        const user=userEvent.setup()
        const {container, rerender,unmount} = render(<div>
            <ExternalWidget key={1} {...widgetDescription} />
            <button name={"testbutton"} onClick={()=>{
                if (context) {
                    context.count++;
                    context.triggerRedraw();
                    console.log("redraw trigger")
                }
            }}>TestButton</button>
            </div>
            );
        expect(init).toHaveBeenCalledOnce()
        expect(context).not.toBeNull()
        expect(renderHtml).toHaveBeenCalledOnce()
        expect(screen.getByTestId("user-html")).toHaveTextContent("hello 0")
        await user.click(screen.getByRole('button'))
        expect(renderHtml).toHaveBeenCalledTimes(2)
        expect(screen.getByTestId("user-html")).toHaveTextContent("hello 1")

    })

    test("omits a widget when the HTML renderer explicitly returns null", () => {
        const {container} = render(<ExternalWidget name="hidden" dragId={3} renderHtml={() => null}/>);
        expect(container.querySelector("[data-testid=widget-frame]")).toBeNull();
    });
});
