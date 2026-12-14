import {describe, expect, test, vi} from "vitest";
import {verifySettingsData} from "@/util/settingshelper";

vi.mock("@/util/itemFunctions", () => ({
    fetchItem: vi.fn(),
    registerItemHandler: vi.fn()
}));
vi.mock("@/util/layouthandler", () => ({
    default: {},
    layoutLoader: {}
}));

describe("settings select validation", () => {
    test("accepts known object and primitive select values", async () => {
        const input = {
            settingsVersion: 1,
            properties: {aisFirstLabel: "nameOrmmsi", buttonIconSet: "default"}
        };
        await expect(verifySettingsData(input, true)).resolves.toEqual({
            warnings: [],
            data: input
        });
    });

    test("rejects unknown select values in strict mode", async () => {
        await expect(verifySettingsData({
            settingsVersion: 1,
            properties: {aisFirstLabel: "unknown"}
        }, true)).rejects.toContain("not a valid value");
    });
});
