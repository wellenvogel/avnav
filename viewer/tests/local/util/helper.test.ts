import {describe, expect, test, vi} from "vitest";
import Helper, {
    avitem,
    buildButtonStyles,
    concat,
    concatsp,
    getNameAndExt,
    getav,
    Index,
    injectav,
    injectDateIntoUrl,
    isObject,
    isset,
    iterate,
    now,
    setav,
    toBoolean,
    unsetOrTrue
} from "@/util/helper";

describe("helper", () => {
    describe("string helpers", () => {
        test("escapeHtml escapes markup and quotes", () => {
            expect(Helper.escapeHtml(`<a href="/path">It's "safe"</a>`))
                .toBe("&lt;a href=&quot;&#x2F;path&quot;&gt;It&#39;s &quot;safe&quot;&lt;&#x2F;a&gt;");
            expect(Helper.escapeHtml(42)).toBe("42");
        });

        test("getExt returns a lowercase extension or undefined for no name", () => {
            expect(Helper.getExt("map.GPX")).toBe("gpx");
            expect(Helper.getExt("README")).toBe("readme");
            expect(Helper.getExt(undefined)).toBeUndefined();
        });

        test("templateReplace substitutes named values", () => {
            expect(Helper.templateReplace("Hello ${name}, ${place}!", {
                name: "Sailor",
                place: "AvNav"
            })).toBe("Hello Sailor, AvNav!");
        });

        test("getNameAndExt splits filenames at their final dot", () => {
            expect(getNameAndExt("tracks/sailing.day.GPX")).toEqual(["tracks/sailing.day", "GPX"]);
            expect(getNameAndExt("README")).toEqual(["README", ""]);
            expect(getNameAndExt(".hidden")).toEqual(["", "hidden"]);
            expect(getNameAndExt(undefined)).toEqual(["undefined", ""]);
        });
    });

    describe("collections and properties", () => {
        test("addEntryToListItem updates matching entries only", () => {
            const entries = [{id: 1, title: "first"}, {id: 2, title: "second"}];

            Helper.addEntryToListItem(entries, "id", 2, "title", "updated");

            expect(entries).toEqual([{id: 1, title: "first"}, {id: 2, title: "updated"}]);
        });

        test("compareProperties detects missing or changed properties", () => {
            const keys = {name: true, count: true};

            expect(Helper.compareProperties({name: "boat", count: 2}, {name: "boat", count: 2}, keys)).toBe(false);
            expect(Helper.compareProperties({name: "boat", count: 2}, {name: "boat", count: 3}, keys)).toBe(true);
            expect(Helper.compareProperties(undefined, {}, keys)).toBe(true);
        });

        test("filteredAssign copies only selected keys from its sources", () => {
            const cb=(x:any)=>x
            expect(Helper.filteredAssign(
                {name: true, enabled: true, cb:()=>{}},
                {name: "boat", ignored: 1},
                null,
                {enabled: false, other: 2,cb:cb}
            )).toEqual({name: "boat", enabled: false,cb:cb});
        });

        test("blackListAssign excludes selected keys from its sources", () => {
            expect(Helper.blackListAssign(
                {ignored: true,cb:()=>{}},
                {name: "boat", ignored: 1},
                {enabled: false},
                {cb:1}
            )).toEqual({name: "boat", enabled: false});
        });

        test("keysToStr maps object keys to their string names", () => {
            expect(Helper.keysToStr({name: "boat", count: 2})).toEqual({name: "name", count: "count"});
        });

        test("iterate visits arrays and plain-object values, excluding functions", () => {
            const arrayValues: Array<[unknown, unknown]> = [];
            iterate(["north", "south"], (value, key) => arrayValues.push([value, key]));
            expect(arrayValues).toEqual([["north", 0], ["south", 1]]);

            const objectValues: Array<[unknown, unknown]> = [];
            iterate({name: "boat", callback: () => undefined}, (value, key) => objectValues.push([value, key]));
            expect(objectValues).toEqual([["boat", "name"]]);
        });

        test("iterate passes non-plain values through once", () => {
            const callback = vi.fn();

            iterate("value", callback);

            expect(callback).toHaveBeenCalledExactlyOnceWith("value", undefined);
        });
    });

    describe("simple helpers", () => {
        test("idGen increments from its default or supplied initial value", () => {
            const defaultGenerator = new Helper.idGen();
            const initializedGenerator = new Helper.idGen(4);

            expect([defaultGenerator.next(), defaultGenerator.next()]).toEqual([1, 2]);
            expect(initializedGenerator.next()).toBe(5);
        });

        test("concat omits undefined while concatsp joins non-null values with spaces", () => {
            expect(concat("Av", undefined, "Nav", 2)).toBe("AvNav2");
            expect(concatsp("Av", null, undefined, "Nav", 2)).toBe("Av Nav 2");
        });

        test("unsetOrTrue is true only for true values or undefined", () => {
            expect(unsetOrTrue(undefined)).toBe(true);
            expect(unsetOrTrue(true)).toBe(true);
            expect(unsetOrTrue(false)).toBe(false);
            expect(unsetOrTrue(0)).toBe(false);
        });

        test("isset distinguishes undefined and optionally the empty string", () => {
            expect(isset(undefined)).toBe(false);
            expect(isset("")).toBe(true);
            expect(isset("", true)).toBe(false);
            expect(isset(false, true)).toBe(true);
        });

        test("now returns a timestamp", () => {
            expect(Number.isFinite(now())).toBe(true);
        });

        test("Index returns a property value", () => {
            expect(Index({name: "AvNav"}, "name")).toBe("AvNav");
        });

        test("toBoolean handles strings and other values", () => {
            expect(toBoolean(undefined)).toBe(false);
            expect(toBoolean(null)).toBe(false);
            expect(toBoolean("TRUE")).toBe(true);
            expect(toBoolean("yes")).toBe(false);
            expect(toBoolean(1)).toBe(true);
            expect(toBoolean(0)).toBe(false);
        });
    });

    describe("URL and object helpers", () => {
        test("injectDateIntoUrl adds a cache tag while preserving query and hash", () => {
            expect(injectDateIntoUrl(new URL("https://example.com/map?layer=base#legend"), 123))
                .toBe("https://example.com/map?layer=base&_=123#legend");
        });

        test("injectDateIntoUrl replaces an existing cache tag", () => {
            expect(injectDateIntoUrl(new URL("https://example.com/map?_=old&layer=base"), 456))
                .toBe("https://example.com/map?_=456&layer=base");
        });

        test("isObject accepts ordinary objects but rejects special object types", () => {
            expect(isObject({})).toBe(true);
            expect(isObject(null)).toBe(false);
            expect(isObject([])).toBe(false);
            expect(isObject(new Date())).toBe(false);
            expect(isObject(/pattern/)).toBe(false);
            expect(isObject(new Set())).toBe(false);
            expect(isObject(new Map())).toBe(false);
        });

        test("injectav and getav provide hidden metadata on an object", () => {
            const target = {};
            expect(injectav(target)).toBe(target);
            expect(getav(target)).toEqual({});
            expect(Object.keys(target)).toEqual([]);
            expect(injectav(undefined)).toEqual({});
        });

        test("injectav rejects non-object values", () => {
            expect(() => injectav("invalid")).toThrow(/expecting an object/);
        });

        test("avitem returns the requested metadata item or its default", () => {
            const target = {};
            setav(target, {selected: "route-1"});

            expect(avitem(target, "selected")).toBe("route-1");
            expect(avitem(target, "missing", "fallback")).toBe("fallback");
        });

        test("setav merges metadata and returns the original object", () => {
            const target = {};
            setav(target, {first: 1});

            expect(setav(target, {second: 2})).toBe(target);
            expect(getav(target)).toEqual({first: 1, second: 2});
            expect(() => setav(target, [])).toThrow(/expecting an object as data/);
        });
    });

    describe("button styles", () => {
        test("buildButtonStyles emits text and icon rules using the button name", () => {
            expect(buildButtonStyles({
                name: "route",
                shortText: "Navigate",
                longText: "Open route",
                icon: "route.svg"
            })).toBe(
                '.button.longText.route::after{\ncontent:"Open route";\n}\n' +
                '.button.route::after{\ncontent:"Navigat";\n}\n' +
                '.button.route .icon{\nbackground-image: url("route.svg");\n}\n'
            );
        });

        test("buildButtonStyles uses the supplied name and title when button values are absent", () => {
            expect(buildButtonStyles({name: "default"}, "custom", "Details"))
                .toBe('.button.custom::after{\ncontent:"Details";\n}\n');
        });

        test("buildButtonStyles returns an empty string when no style values are set", () => {
            expect(buildButtonStyles({name: "default"})).toBe("");
        });
    });

    test("default Helper aliases named utility exports", () => {
        expect(Helper.concat).toBe(concat);
        expect(Helper.concatsp).toBe(concatsp);
        expect(Helper.unsetorTrue).toBe(unsetOrTrue);
        expect(Helper.iterate).toBe(iterate);
        expect(Helper.getNameAndExt).toBe(getNameAndExt);
        expect(Helper.isObject).toBe(isObject);
        expect(Helper.injectav).toBe(injectav);
        expect(Helper.avitem).toBe(avitem);
        expect(Helper.setav).toBe(setav);
        expect(Helper.isset).toBe(isset);
        expect(Helper.toBoolean).toBe(toBoolean);
    });
});
