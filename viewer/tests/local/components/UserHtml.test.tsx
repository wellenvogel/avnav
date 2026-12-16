import React from "react";
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import {UserHtml} from "@/components/UserHtml";

const log = vi.hoisted(() => vi.fn());
vi.mock("@/base.ts", () => ({default: {log}}));

beforeEach(() => {
    log.mockReset();
});
afterEach(cleanup);

describe("UserHtml", () => {
    test("returns null for empty content", () => {
        const {container, rerender} = render(<UserHtml userHtml="" context={{}}/>);
        expect(container).toBeEmptyDOMElement();
        rerender(<UserHtml userHtml={null} context={{}}/>);
        expect(container).toBeEmptyDOMElement();
    });

    test("parses HTML strings into React elements", () => {
        render(<UserHtml userHtml="<strong>parsed <em>markup</em></strong>" context={{}}/>);
        expect(screen.getByText("parsed").tagName).toBe("STRONG");
        expect(screen.getByText("markup").tagName).toBe("EM");
    });

    test("renders valid React elements and a fallback for other React content", () => {
        const {rerender} = render(<UserHtml userHtml={<em>React content</em>} context={{}}/>);
        expect(screen.getByText("React content").tagName).toBe("EM");
        rerender(<UserHtml userHtml={{not: "an element"} as unknown as React.ReactNode} context={{}}/>);
        expect(screen.getByText("invalid user html")).toBeInTheDocument();
    });

    test("maps HTML event attributes to context handlers and stops propagation", () => {
        const handler = vi.fn();
        const context = {eventHandler: {activate: handler}};
        const parentClick = vi.fn();
        render(<div onClick={parentClick}>
            <UserHtml userHtml={'<button onClick="activate">Activate</button>'} context={context}/>
        </div>);
        fireEvent.click(screen.getByRole("button", {name: "Activate"}));
        expect(handler).toHaveBeenCalledOnce();
        const event = handler.mock.calls[0][0] as Event;
        expect(event.defaultPrevented).toBe(true);
        expect(parentClick).not.toHaveBeenCalled();
        expect(context.eventHandler.activate).toBe(handler);
    });

    test("logs missing HTML event handlers without crashing", () => {
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
        try {
            render(<UserHtml userHtml={'<button onClick="missing">No handler</button>'}
                context={{eventHandler: {}}}/>);
            expect(log).toHaveBeenCalledWith("external widget, no event handler for missing");
            expect(screen.getByRole("button", {name: "No handler"})).not.toHaveAttribute("onclick");
            expect(consoleError).not.toHaveBeenCalled();
        } finally {
            consoleError.mockRestore();
        }
    });
});
