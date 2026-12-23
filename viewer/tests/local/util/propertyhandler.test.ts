import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import handler from "@/util/propertyhandler";
import store from "@/util/globalstore";
import keys, {KeyHelper as keyHelper} from "@/util/keys";
import storage, {STORAGE_NAMES as storageNames} from "@/util/localStorageManager";

vi.mock("@/util/splitsupport", () => ({
    default: {subscribe: vi.fn(), sendToFrame: vi.fn()}
}));

vi.mock("@/util/itemFunctions", () => ({
    registerItemHandler: vi.fn()
}));

describe("propertyhandler", () => {
    const originalStorage = storage["impl"];
    const splitKeys = Object.entries(keyHelper.getPropertyDescriptions())
        .filter(([, description]) => description.isSplit())
        .map(([key]) => key);

    beforeEach(() => {
        const values = new Map<string, string>();
        const memoryStorage: Storage = {
            getItem: (key: string) => values.get(key) ?? null,
            setItem: (key: string, value: string) => { values.set(key, String(value)); },
            removeItem: (key: string) => { values.delete(key); },
            clear: () => { values.clear(); },
            key: (index: number) => Array.from(values.keys())[index] ?? null,
            get length() { return values.size; }
        };
        storage["setImpl"](memoryStorage);
        storage.setPrefix("");
        handler.setPrefixKeys(splitKeys);
        store["clear"]();
        vi.clearAllMocks();
    });

    afterEach(() => {
        storage.setPrefix("");
        storage["setImpl"](originalStorage);
        handler.setPrefixKeys(splitKeys);
        store["clear"]();
    });

    describe("firstStart", () => {
        test("sets initial values, including zero and false, without changing properties without an initial value", () => {
            const descriptions = keyHelper.getPropertyDescriptions();
            const fontSize = descriptions[keys.properties.baseFontSize];
            const sound = descriptions[keys.properties.localAlarmSound];
            const originalFontInitial = fontSize.initialValue;
            const originalSoundInitial = sound.initialValue;
            try {
                fontSize.initialValue = 0;
                sound.initialValue = false;
                store.storeData(keys.properties.baseFontSize, 20, true);
                store.storeData(keys.properties.localAlarmSound, true, true);
                store.storeData(keys.properties.alarmVolume, 77, true);

                handler.firstStart();

                expect(store.getData(keys.properties.baseFontSize)).toBe(0);
                expect(store.getData(keys.properties.localAlarmSound)).toBe(false);
                expect(store.getData(keys.properties.alarmVolume)).toBe(77);
            } finally {
                fontSize.initialValue = originalFontInitial;
                sound.initialValue = originalSoundInitial;
            }
        });
    });

    describe("resetToSaved", () => {
        test("restores saved values and defaults for missing properties and loads the saved changed flag", () => {
            storage.setItem(storageNames.SETTINGS, undefined, JSON.stringify({baseFontSize: 22}));
            storage.setItem(storageNames.SETTINGS_CHANGED, undefined, "true");
            store.storeData(keys.properties.baseFontSize, 10, true);
            store.storeData(keys.properties.alarmVolume, 90, true);

            handler.resetToSaved();

            expect(store.getData(keys.properties.baseFontSize)).toBe(22);
            expect(store.getData(keys.properties.alarmVolume)).toBe(50);
            expect(store.getData(keys.gui.global.propertiesLoaded)).toBe(true);
            expect(store.getData(keys.gui.global.settingsChanged)).toBe(true);
            expect(storage.getItem(storageNames.SETTINGS)).toBe('{"baseFontSize":22}');
        });

        test("uses split settings for prefix properties and normal settings for other properties", () => {
            storage.setPrefix("split.");
            handler.setPrefixKeys(["baseFontSize"]);
            storage.setItem(storageNames.SETTINGS, undefined, JSON.stringify({baseFontSize: 18, alarmVolume: 70}));
            storage.setItem(storageNames.SPLITSETTINGS, undefined, JSON.stringify({baseFontSize: 24, alarmVolume: 99}));

            handler.resetToSaved();

            expect(store.getData(keys.properties.baseFontSize)).toBe(24);
            expect(store.getData(keys.properties.alarmVolume)).toBe(70);
            expect(store.getData(keys.gui.global.settingsChanged)).toBe(false);
        });
    });

    describe("resetToDefaults", () => {
        test("clears saved settings, restores defaults and resets the changed flag", () => {
            storage.setItem(storageNames.SETTINGS, undefined, JSON.stringify({baseFontSize: 22, alarmVolume: 70}));
            storage.setItem(storageNames.SETTINGS_CHANGED, undefined, "true");
            store.storeData(keys.properties.baseFontSize, 22, true);
            store.storeData(keys.properties.alarmVolume, 70, true);
            store.storeData(keys.gui.global.settingsChanged, true, true);

            handler.resetToDefaults();

            expect(store.getData(keys.properties.baseFontSize)).toBe(14);
            expect(store.getData(keys.properties.alarmVolume)).toBe(50);
            expect(store.getData(keys.gui.global.propertiesLoaded)).toBe(true);
            expect(store.getData(keys.gui.global.settingsChanged)).toBe(false);
            expect(storage.getItem(storageNames.SETTINGS)).toBe("{}");
            expect(storage.getItem(storageNames.SETTINGS_CHANGED)).toBe("false");
        });

        test("clears both normal and split settings when a storage prefix is active", () => {
            storage.setPrefix("split.");
            handler.setPrefixKeys(["baseFontSize"]);
            storage.setItem(storageNames.SETTINGS, undefined, JSON.stringify({baseFontSize: 18, alarmVolume: 70}));
            storage.setItem(storageNames.SPLITSETTINGS, undefined, JSON.stringify({baseFontSize: 24}));
            storage.setItem(storageNames.SETTINGS_CHANGED, undefined, "true");

            handler.resetToDefaults();

            expect(store.getData(keys.properties.baseFontSize)).toBe(14);
            expect(store.getData(keys.properties.alarmVolume)).toBe(50);
            expect(storage.getItem(storageNames.SETTINGS)).toBe("{}");
            expect(storage.getItem(storageNames.SPLITSETTINGS)).toBe("{}");
            expect(storage.getItem(storageNames.SETTINGS_CHANGED)).toBe("false");
            expect(store.getData(keys.gui.global.settingsChanged)).toBe(false);
        });
        test("values are written to local storage on change",()=>{
            store.storeData(keys.properties.baseFontSize, 99);
            expect(storage.getItem(storageNames.SETTINGS)).not.toBeNullable()
            expect(storage.getItem(storageNames.SETTINGS)).not.toBe("{}")
            const values=JSON.parse(storage.getItem(storageNames.SETTINGS))
            expect(values.baseFontSize).toEqual(99)
        })
    });
});
