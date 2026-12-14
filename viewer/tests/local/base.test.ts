// @vitest-environment node
import {afterEach, describe, expect, test, vi} from "vitest";
import base from "@/base";

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("base without window", () => {
    test("hasWindow returns false when window is not defined", () => {
        expect(typeof window).toBe("undefined");
        expect(base.hasWindow()).toBe(false);
    });

    test("log does not write to the console when window is not defined", () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});

        base.log("message", 42);

        expect(log).not.toHaveBeenCalled();
    });

    test("warning and error write to the console when window is not defined", () => {
        const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
        const error = vi.spyOn(console, "error").mockImplementation(() => {});

        base.warning("warning", 42);
        base.error("error", 43);

        expect(warning).toHaveBeenCalledExactlyOnceWith("warning", 42);
        expect(error).toHaveBeenCalledExactlyOnceWith("error", 43);
    });
});

describe("base with a mocked window", () => {
    test("hasWindow returns true when window exists", () => {
        vi.stubGlobal("window", {});

        expect(base.hasWindow()).toBe(true);
    });

    test("log does not write to the console when avnav is absent or debugMode is false", () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});
        vi.stubGlobal("window", {});

        base.log("without avnav");
        vi.stubGlobal("window", {avnav: {debugMode: false}});
        base.log("debug disabled");

        expect(log).not.toHaveBeenCalled();
    });

    test("log forwards arguments only while window.avnav.debugMode is true", () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {});
        const mockWindow = {avnav: {debugMode: true}};
        vi.stubGlobal("window", mockWindow);

        base.log("message", 42, {value: "test"});
        mockWindow.avnav.debugMode = false;
        base.log("debug disabled");

        expect(log).toHaveBeenCalledExactlyOnceWith("message", 42, {value: "test"});
    });

    test("log does not throw when console.log fails and debugMode is true", () => {
        vi.stubGlobal("window", {avnav: {debugMode: true}});
        vi.spyOn(console, "log").mockImplementation(() => {
            throw new Error("console unavailable");
        });

        expect(() => base.log("message")).not.toThrow();
    });

    test("warning and error write to the console when debugMode is false", () => {
        vi.stubGlobal("window", {avnav: {debugMode: false}});
        const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
        const error = vi.spyOn(console, "error").mockImplementation(() => {});

        base.warning("warning", 42);
        base.error("error", 43);

        expect(warning).toHaveBeenCalledExactlyOnceWith("warning", 42);
        expect(error).toHaveBeenCalledExactlyOnceWith("error", 43);
    });
});
