import {describe, expect, test, vi} from "vitest";
import {CallbackHandler, registerMulti, registerMultiArray} from "@/util/callbackhandler";

describe("CallbackHandler", () => {
    test("calls registered callbacks with the supplied value", () => {
        const handler = new CallbackHandler<number>();
        const callback = vi.fn(() => undefined);
        const cleanup = handler.register(callback);

        expect(handler.call(42)).toBe(false);
        expect(callback).toHaveBeenCalledExactlyOnceWith(42);

        cleanup();
        handler.call(7);
        expect(callback).toHaveBeenCalledOnce();
    });

    test("checks each callback condition before invoking it", () => {
        const handler = new CallbackHandler<number, string>();
        const first = vi.fn(() => undefined);
        const second = vi.fn(() => undefined);
        handler.register(first, "first");
        handler.register(second, "second");

        expect(handler.call(1, (condition) => condition === "second")).toBe(false);
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledExactlyOnceWith(1);
    });

    test("accumulates truthy callback results and still calls remaining callbacks", () => {
        const handler = new CallbackHandler<number>();
        const first = vi.fn(() => true);
        const second = vi.fn(() => false);
        const third = vi.fn(() => undefined);
        handler.register(first);
        handler.register(second);
        handler.register(third);

        expect(handler.call(5)).toBe(true);
        expect(first).toHaveBeenCalledExactlyOnceWith(5);
        expect(second).toHaveBeenCalledExactlyOnceWith(5);
        expect(third).toHaveBeenCalledExactlyOnceWith(5);
    });

    test("removeByCallback removes all registrations for that callback", () => {
        const handler = new CallbackHandler<number>();
        const callback = vi.fn(() => undefined);
        const other = vi.fn(() => undefined);
        handler.register(callback);
        handler.register(callback);
        handler.register(other);

        handler.removeByCallback(callback);
        handler.call(3);

        expect(callback).not.toHaveBeenCalled();
        expect(other).toHaveBeenCalledExactlyOnceWith(3);
    });

    test("clear removes all registrations", () => {
        const handler = new CallbackHandler<number>();
        const callback = vi.fn(() => undefined);
        handler.register(callback);

        handler.clear();
        handler.call(3);

        expect(callback).not.toHaveBeenCalled();
    });
    test("registerMulti removes all registrations", () => {
        const handler = new CallbackHandler<number,string>();
        const handler2 = new CallbackHandler<string,string>();
        const callback = vi.fn(() => undefined);
        const other = vi.fn(() => undefined);
        const cleanup = registerMulti(
            handler.register(callback,"test"),
            handler2.register(other,"test2"),
        )
        handler.call(1,(condition) => condition === "test");
        handler2.call('test2',(condition) => condition === "test2");
        expect(callback).toHaveBeenCalledExactlyOnceWith(1)
        expect(other).toHaveBeenCalledExactlyOnceWith('test2')
        cleanup()
        handler.call(1,(condition) => condition === "test");
        handler2.call('test2',(condition) => condition === "test2");
        expect(callback).toHaveBeenCalledOnce()
        expect(other).toHaveBeenCalledOnce()

    })
    test("registerMultiArray removes all registrations", () => {
        const handler = new CallbackHandler<number>();
        const callback = vi.fn(() => undefined);
        const other = vi.fn(() => undefined);
        const cleanup = registerMultiArray([
            handler.register(callback),
            handler.register(other)
        ])
        handler.call(1)
        expect(callback).toHaveBeenCalledOnce()
        expect(other).toHaveBeenCalledOnce()
    })
});
