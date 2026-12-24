import {beforeEach, describe, expect, test, vi} from "vitest";
import Store from "@/util/store";
import keys from "@/util/keys";
import {type} from "node:os";

describe("Store", () => {
    let store: Store;

    beforeEach(() => {
        store = new Store("test");
    });

    describe("storing and retrieving values", () => {
        test("getData returns the stored value, including false and zero", () => {
            expect(store.storeData("enabled", false)).toBe(true);
            expect(store.storeData("count", 0)).toBe(true);

            expect(store.getData("enabled", true)).toBe(false);
            expect(store.getData("count", 1)).toBe(0);
        });

        test("getData returns the default or calls the default function when a value is undefined", () => {
            const defaultValue = vi.fn(() => "fallback");

            expect(store.getData("missing")).toBeUndefined();
            expect(store.getData("missing", 42)).toBe(42);
            expect(store.getData("missing", defaultValue)).toBe("fallback");
            expect(defaultValue).toHaveBeenCalledOnce();
            store.storeData("present", "value");
            expect(store.getData("present", defaultValue)).toBe("value");
            expect(defaultValue).toHaveBeenCalledOnce();
        });

        test("storeData returns false for a shallow-equal value and true for a changed value", () => {
            expect(store.storeData("position", {lat: 1, lon: 2})).toBe(true);
            expect(store.storeData("position", {lat: 1, lon: 2})).toBe(false);
            expect(store.storeData("position", {lat: 1, lon: 3})).toBe(true);
            expect(store.getData("position")).toEqual({lat: 1, lon: 3});
        });
    });

    describe("change callbacks", () => {
        test("storeData notifies a registered callback only when its key changes", () => {
            const callback = vi.fn();
            store.register(callback, "speed");

            expect(store.storeData("speed", 5)).toBe(true);
            expect(store.storeData("speed", 5)).toBe(false);
            expect(store.storeData("heading", 90)).toBe(true);

            expect(callback).toHaveBeenCalledExactlyOnceWith(["speed"]);
        });

        test("deregister stops notifications", () => {
            const callback = vi.fn();
            const speedCb=store.register(callback, "speed")
            expect(typeof speedCb).toEqual('function');
            const headingCb=store.register(callback, "heading")
            expect(typeof headingCb).toBe('function');

            store.storeData("speed", 5);
            store.storeData("heading", 90);
            expect(callback).toHaveBeenCalledTimes(2)
            expect(callback.mock.calls[0][0]).toEqual(['speed'])
            expect(callback.mock.calls[1][0]).toEqual(['heading'])
            speedCb()
            headingCb()
            store.storeData("heading", 180);
            expect(callback).toHaveBeenCalledTimes(2);
        });
        test("register a prefix callback",()=>{
            const callback=vi.fn();
            const propCb=store.registerPrefix(callback,keys.properties)
            expect(typeof propCb).toEqual("function")
            store.storeData(keys.properties.alarmVolume,100)
            store.storeData(keys.nav.gps.lat,1000);
            expect(callback).toHaveBeenCalledExactlyOnceWith([keys.properties.alarmVolume]);
            store.storeData('propertiesXX.test',99)
            expect(callback).toHaveBeenCalledOnce()
        })
        test("prefix callbacks are being called in mixed scenarios", ()=>{
            const callback=vi.fn();
            const propCb=store.registerPrefix(callback,keys.properties)
            expect(typeof propCb).toEqual("function")
            store.storeMultiple({
                lat: 99,
                alarm:100,
                lon:101
            },{
                lat:keys.nav.gps.lat,
                alarm: keys.properties.alarmVolume,
                lon: keys.nav.gps.lon
            })
            expect(callback).toHaveBeenCalledExactlyOnceWith([
                keys.nav.gps.lat,
                keys.properties.alarmVolume,
                keys.nav.gps.lon
            ]);
        })

    });

    describe("multiple values", () => {
        test("storeMultiple translates keys and notifies once with only changed keys", () => {
            const callback = vi.fn();
            store.register(callback, ["nav.speed", "nav.heading"]);
            store.storeData("nav.speed", 5, true);

            expect(store.storeMultiple(
                {speed: 5, heading: 90, course:90},
                {speed: "nav.speed", heading: "nav.heading",course:"nav.course"}
            )).toEqual(["nav.heading","nav.course"]);
            expect(store.getMultiple({speed: "nav.speed", heading: "nav.heading"})).toEqual({
                speed: 5, heading: 90
            });
            expect(callback).toHaveBeenCalledExactlyOnceWith(["nav.heading","nav.course"]);
        });

        test("storeMultiple omits undefined values when requested and leaves existing values intact", () => {
            store.storeData("speed", 5);

            expect(store.storeMultiple({speed: undefined, heading: 90}, undefined, false, true)).toEqual(["heading"]);
            expect(store.getMultiple(["speed", "heading"])).toEqual({speed: 5, heading: 90});
        });
    });

    describe("providers", () => {
        test("a matching provider overrides stored values until deregistered", () => {
            store.storeData("speed", 5);
            const has = vi.fn((key: string) => key === "speed");
            const getValue = vi.fn(() => 10);
            const id = store.registerProvider(has, getValue);

            expect(store.getData("speed")).toBe(10);
            expect(getValue).toHaveBeenCalledExactlyOnceWith("speed");
            expect(store.getData("speed", undefined, true)).toBe(5);
            expect(getValue).toHaveBeenCalledOnce();
            store.deregisterProvider(id);
            expect(store.getData("speed")).toBe(5);
        });

        test("a matching provider returning undefined uses the default rather than the stored value", () => {
            store.storeData("speed", 5);
            store.registerProvider((key) => key === "speed", () => undefined);

            expect(store.getData("speed", 10)).toBe(10);
            expect(store.getData("speed", undefined, true)).toBe(5);
        });
    });

    describe("prefix operations", () => {
        test("getKeysByPrefix selects matching keys and can exclude object values", () => {
            store.storeMultiple({"nav.speed": 5, "nav.position": {lat: 1}, "other.speed": 7});

            expect(store.getKeysByPrefix("nav.")).toEqual(["nav.speed", "nav.position"]);
            expect(store.getKeysByPrefix("nav.", true)).toEqual(["nav.speed"]);
            expect(store.getKeysByPrefix("")).toEqual([]);
        });

        test("deleteByPrefix removes matching keys and leaves other keys intact", () => {
            store.storeMultiple({"nav.speed": 5, "nav.heading": 90, "other.speed": 7});
            store.deleteByPrefix("nav.");

            expect(store.getKeysByPrefix("nav.")).toEqual([]);
            expect(store.getData("nav.speed")).toBeUndefined();
            expect(store.getData("other.speed")).toBe(7);
        });
    });

    describe("test-only clear", () => {
        test("clear removes all data and providers while retaining callbacks by default", () => {
            const callback = vi.fn();
            store.register(callback, "speed");
            store.storeData("speed", 5, true);
            store.storeData("other.value", 8, true);
            store.registerProvider((key) => key === "speed", () => 10);

            store["clear"]();

            expect(store.getData("speed")).toBeUndefined();
            expect(store.getData("other.value")).toBeUndefined();
            expect(callback).not.toHaveBeenCalled();
            store.storeData("speed", 6);
            expect(callback).toHaveBeenCalledExactlyOnceWith(["speed"]);
        });

        test("clear with includeCallbacks removes registered callbacks", () => {
            const callback = vi.fn();
            store.register(callback, "speed");

            store["clear"](true);
            store.storeData("speed", 5);

            expect(callback).not.toHaveBeenCalled();
        });
    });
});
