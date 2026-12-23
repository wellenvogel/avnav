import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi} from "vitest";
import globalStore from "@/util/globalstore";
import keys, {KeyHelper} from "@/util/keys";
import {Point, WayPoint} from "@/nav/navobjects";
import {Leg, Route} from "@/nav/routeobjects";

vi.mock("@/nav/trackdata", () => ({default: class { startQuery() {} }}));
vi.mock("@/nav/routedata", () => ({default: class { startQuery() {} }}));
vi.mock("@/nav/aisdata", () => ({default: class { startQuery() {} }}));

describe("navdata", () => {
    let navData: typeof import("@/nav/navdata").default;
    let watchedKeys: string[];

    beforeAll(async () => {
        const register = vi.spyOn(globalStore, "register");
        navData = (await import("@/nav/navdata")).default;
        const subscription = register.mock.calls.find(([, ...storeKeys]) =>
            KeyHelper.flattenedKeys(storeKeys).includes(keys.map.centerPosition)
        );
        if (!subscription) throw new Error("NavData store subscription not found");
        watchedKeys = KeyHelper.flattenedKeys(subscription.slice(1));
        register.mockRestore();
    });

    beforeEach(() => {
        vi.useFakeTimers();
        globalStore["clear"]();
        globalStore.storeData(keys.gui.global.propertiesLoaded, true);
    });

    afterEach(() => {
        vi.clearAllTimers();
        vi.useRealTimers();
        vi.restoreAllMocks();
        globalStore["clear"]();
    });

    afterAll(() => {
        globalStore["clear"](true);
    });

    test("GPS changes compute and publish once asynchronously without feedback", () => {
        const compute = vi.spyOn(navData, "computeValues");
        const notified = vi.fn();
        globalStore.register(notified, keys.nav.center.distance, keys.nav.display.boatDirection);
        globalStore.storeMultiple({
            lat: 54, lon: 10, speed: 5, course: 90, valid: true
        }, keys.nav.gps, true);
        globalStore.storeData(keys.map.centerPosition, new Point(11, 54), true);
        const write = vi.spyOn(globalStore, "storeMultiple");

        globalStore.storeData(keys.nav.gps.sequence, 1);
        expect(compute).toHaveBeenCalledOnce();
        expect(write).not.toHaveBeenCalled();
        expect(notified).not.toHaveBeenCalled();

        vi.runAllTimers();
        expect(write).toHaveBeenCalledOnce();
        expect(write.mock.calls[0][2]).toBeUndefined();
        expect(compute).toHaveBeenCalledOnce();
        expect(notified).toHaveBeenCalledOnce();
        expect(globalStore.getData(keys.nav.center.distance)).toBeGreaterThan(0);
        expect(globalStore.getData(keys.nav.display.boatDirection)).toBe(90);

        const writtenKeys = KeyHelper.flattenedKeys(write.mock.calls[0][1]);
        expect(writtenKeys.filter((key) => watchedKeys.includes(key))).toEqual([]);
    });

    test("an active route and waypoint produce navigation data", () => {
        const target = new WayPoint(11, 54, "target");
        const leg = new Leg(new Point(9, 54), target, true);
        leg.currentRoute = new Route("route", [target, new WayPoint(12, 54, "next")]);
        globalStore.storeMultiple({
            lat: 54, lon: 10, speed: 5, course: 90, valid: true
        }, keys.nav.gps, true);
        globalStore.storeData(keys.map.centerPosition, new Point(10, 54), true);

        globalStore.storeData(keys.nav.routeHandler.currentLeg, leg);
        vi.runAllTimers();

        expect(globalStore.getData(keys.nav.wp.name)).toBe("target");
        expect(globalStore.getData(keys.nav.wp.position)).toEqual(target);
        expect(globalStore.getData(keys.nav.wp.distance)).toBeGreaterThan(0);
        expect(globalStore.getData(keys.nav.route.name)).toBe("route");
        expect(globalStore.getData(keys.nav.route.numPoints)).toBe(2);
        expect(globalStore.getData(keys.nav.route.remain)).toBeGreaterThan(0);
    });

    test("invalid GPS clears stale calculated distances", () => {
        globalStore.storeData(keys.nav.center.distance, 100, true);
        globalStore.storeData(keys.nav.gps.valid, false);
        vi.runAllTimers();

        expect(globalStore.getData(keys.nav.center.distance)).toBeUndefined();
    });

    test("unrelated store changes do not schedule a computation", () => {
        const compute = vi.spyOn(navData, "computeValues");
        globalStore.storeData(keys.gui.global.connectedMode, true);

        expect(compute).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });
});
