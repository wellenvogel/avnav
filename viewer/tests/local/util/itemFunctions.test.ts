import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import Requests from "@/util/requests";
import {fetchItem, fetchItemInfo, listItems, type ItemType} from "@/util/itemFunctions";

vi.mock("@/util/requests", () => ({
    default: {
        getHtmlOrText: vi.fn(),
        getJson: vi.fn()
    }
}));

describe("itemFunctions", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe("fetchItem", () => {

        test("fetchItem downloads and returns the data for a track", async () => {
            const trackData = "<gpx>track data</gpx>";
            vi.mocked(Requests.getHtmlOrText).mockResolvedValue(trackData);

            await expect(fetchItem({type: "track", name: "2026-12-08.gpx"})).resolves.toBe(trackData);
            expect(Requests.getHtmlOrText).toHaveBeenCalledExactlyOnceWith({
                type: "track",
                command: "download",
                name: "2026-12-08.gpx"
            });
        });

        test("fetchItem propagates the Requests ResponseError for a 404 track download", async () => {
            const actualRequests = await vi.importActual<typeof import("@/util/requests")>("@/util/requests");
            vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
                status: 404,
                statusText: "Not Found",
                ok: false
            }));
            const notFound = await actualRequests.default.getHtmlOrText("/missing.gpx", {timeout: 1000}).then(
                () => {
                    throw new Error("Expected the request to reject");
                },
                error => error
            );
            expect(notFound).toBeInstanceOf(Error);
            expect(notFound.constructor.name).toBe("ResponseError");
            expect(notFound.code).toBe(404);
            expect(notFound.toString()).toBe("Not Found");
            vi.mocked(Requests.getHtmlOrText).mockRejectedValue(notFound);

            await expect(fetchItem({type: "track", name: "missing.gpx"})).rejects.toBe(notFound);
            expect(Requests.getHtmlOrText).toHaveBeenCalledExactlyOnceWith({
                type: "track",
                command: "download",
                name: "missing.gpx"
            });
        });

        test("fetchItem propagates a string rejection when downloading a track", async () => {
            vi.mocked(Requests.getHtmlOrText).mockRejectedValue("network unavailable");

            await expect(fetchItem({type: "track", name: "track.gpx"})).rejects.toBe("network unavailable");
            expect(Requests.getHtmlOrText).toHaveBeenCalledExactlyOnceWith({
                type: "track",
                command: "download",
                name: "track.gpx"
            });
        });

        test("fetchItem returns an empty string when the track download response is empty", async () => {
            vi.mocked(Requests.getHtmlOrText).mockResolvedValue("");

            await expect(fetchItem({type: "track", name: "empty.gpx"})).resolves.toBe("");
            expect(Requests.getHtmlOrText).toHaveBeenCalledExactlyOnceWith({
                type: "track",
                command: "download",
                name: "empty.gpx"
            });
        });

        test.each([
            {type: "route", name: "route.gpx", data: "<gpx>route data</gpx>"},
            {type: "layout", name: "layout.json", data: '{"layoutVersion":1}'},
            {type: "settings", name: "settings.json", data: '{"settings":{}}'},
            {type: "overlay", name: "overlay.geojson", data: '{"type":"FeatureCollection","features":[]}'},
            {type: "images", name: "image.svg", data: "<svg></svg>"},
            {type: "user", name: "user.css", data: "body { color: red; }"},
            {type: "plugins", name: "plugin.js", data: "export default {};"}
        ] satisfies { type: ItemType, name: string, data: string }[])(
            "fetchItem downloads and returns the data for $type",
            async ({type, name, data}) => {
                vi.mocked(Requests.getHtmlOrText).mockResolvedValue(data);

                await expect(fetchItem({type, name})).resolves.toBe(data);
                expect(Requests.getHtmlOrText).toHaveBeenCalledExactlyOnceWith({
                    type,
                    command: "download",
                    name
                });
            }
        );

        test("fetchItem rejects charts without making a download request", async () => {
            await expect(fetchItem({type: "chart", name: "chart"})).rejects.toThrow("fetch not supported for charts");
            expect(Requests.getHtmlOrText).not.toHaveBeenCalled();
            expect(Requests.getJson).not.toHaveBeenCalled();
        });

        test("fetchItem returns a registered track handler's data without making a request", async () => {
            vi.resetModules();
            const items = await import("@/util/itemFunctions");
            const fetch = vi.fn().mockResolvedValue("<gpx>local track</gpx>");
            items.registerItemHandler({
                getType: () => "track",
                listItems: vi.fn(),
                fetchItem: fetch,
                info: vi.fn()
            });

            await expect(items.fetchItem({type: "track", name: "local.gpx"})).resolves.toBe("<gpx>local track</gpx>");
            expect(fetch).toHaveBeenCalledExactlyOnceWith("local.gpx");
            expect(Requests.getHtmlOrText).not.toHaveBeenCalled();
            expect(Requests.getJson).not.toHaveBeenCalled();
        });
    })
    describe("listItems", () => {
        test("listItems returns one track with its type and server flag", async () => {
            vi.mocked(Requests.getJson).mockResolvedValue({
                items: [{name: "first.gpx", size: 120}]
            });

            await expect(listItems("track")).resolves.toEqual([
                {name: "first.gpx", size: 120, type: "track", server: true}
            ]);
            expect(Requests.getJson).toHaveBeenCalledExactlyOnceWith({type: "track", command: "list"});
        });

        test("listItems returns both tracks in server order with their type and server flag", async () => {
            vi.mocked(Requests.getJson).mockResolvedValue({
                items: [{name: "first.gpx", size: 120}, {name: "second.gpx", size: 240}]
            });

            await expect(listItems("track")).resolves.toEqual([
                {name: "first.gpx", size: 120, type: "track", server: true},
                {name: "second.gpx", size: 240, type: "track", server: true}
            ]);
            expect(Requests.getJson).toHaveBeenCalledExactlyOnceWith({type: "track", command: "list"});
        });

        test("listItems returns an empty list when the server returns no tracks", async () => {
            vi.mocked(Requests.getJson).mockResolvedValue({items: []});

            await expect(listItems("track")).resolves.toEqual([]);
            expect(Requests.getJson).toHaveBeenCalledExactlyOnceWith({type: "track", command: "list"});
        });

        test("listItems adds the track type to registered handler results that omit it", async () => {
            vi.resetModules();
            const items = await import("@/util/itemFunctions");
            const list = vi.fn().mockResolvedValue([{name: "local.gpx", size: 30}]);
            items.registerItemHandler({
                getType: () => "track",
                listItems: list,
                fetchItem: vi.fn(),
                info: vi.fn()
            });

            await expect(items.listItems("track")).resolves.toEqual([
                {name: "local.gpx", size: 30, type: "track"}
            ]);
            expect(list).toHaveBeenCalledExactlyOnceWith();
            expect(Requests.getJson).not.toHaveBeenCalled();
            expect(Requests.getHtmlOrText).not.toHaveBeenCalled();
        });
    })
    describe("itemInfo",()=>{
        test("fetchItemInfo requests and returns the info for a track returned by listItems", async () => {
            vi.mocked(Requests.getJson)
                .mockResolvedValueOnce({items: [{name: "first.gpx"}, {name: "second.gpx"}]})
                .mockResolvedValueOnce({item: {name: "second.gpx", size: 240, time: 12345}});

            const tracks = await listItems("track");
            expect(tracks).toEqual([
                {name: "first.gpx", type: "track", server: true},
                {name: "second.gpx", type: "track", server: true}
            ]);
            await expect(fetchItemInfo(tracks[1])).resolves.toEqual({
                name: "second.gpx", size: 240, time: 12345, type: "track"
            });
            expect(Requests.getJson).toHaveBeenCalledTimes(2);
            expect(Requests.getJson).toHaveBeenNthCalledWith(1, {type: "track", command: "list"});
            expect(Requests.getJson).toHaveBeenNthCalledWith(2, {
                type: "track", command: "info", name: "second.gpx"
            });
            expect(Requests.getHtmlOrText).not.toHaveBeenCalled();
        });

        test("fetchItemInfo returns undefined when info is absent for a track returned by listItems", async () => {
            vi.mocked(Requests.getJson)
                .mockResolvedValueOnce({items: [{name: "missing.gpx"}]})
                .mockResolvedValueOnce({});

            const tracks = await listItems("track");
            await expect(fetchItemInfo(tracks[0])).resolves.toBeUndefined();
            expect(Requests.getJson).toHaveBeenCalledTimes(2);
            expect(Requests.getJson).toHaveBeenNthCalledWith(2, {
                type: "track", command: "info", name: "missing.gpx"
            });
            expect(Requests.getHtmlOrText).not.toHaveBeenCalled();
        });

        test("fetchItemInfo adds the track type when the registered handler's info omits it", async () => {
            vi.resetModules();
            const items = await import("@/util/itemFunctions");
            const info = vi.fn().mockResolvedValue({name: "local.gpx", size: 30});
            const fetch = vi.fn();
            items.registerItemHandler({
                getType: () => "track",
                listItems: async () => [{type: "track", name: "local.gpx"}],
                fetchItem: fetch,
                info
            });

            const tracks = await items.listItems("track");
            await expect(items.fetchItemInfo(tracks[0])).resolves.toEqual({
                type: "track", name: "local.gpx", size: 30
            });
            expect(info).toHaveBeenCalledExactlyOnceWith("local.gpx");
            expect(fetch).not.toHaveBeenCalled();
            expect(Requests.getJson).not.toHaveBeenCalled();
        });

    })
});
