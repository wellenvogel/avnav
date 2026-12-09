/**
 * # Copyright (c) 2012-2025 Andreas Vogel andreas@wellenvogel.net
 #
 #  Permission is hereby granted, free of charge, to any person obtaining a
 #  copy of this software and associated documentation files (the "Software"),
 #  to deal in the Software without restriction, including without limitation
 #  the rights to use, copy, modify, merge, publish, distribute, sublicense,
 #  and/or sell copies of the Software, and to permit persons to whom the
 #  Software is furnished to do so, subject to the following conditions:
 #
 #  The above copyright notice and this permission notice shall be included
 #  in all copies or substantial portions of the Software.
 #
 #  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
 #  OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 #  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
 #  THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHERtime
 #  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 #  FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 #  DEALINGS IN THE SOFTWARE.
 #
 */
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import keys, {KeyHelper, Property} from '@/util/keys'

describe('keys', () => {
    describe("key values are set up correctly", () => {
        test("type K", () => {
            expect(keys.gui.capabilities.addons).toBe("gui.capabilities.addons")
        })
        test("type V", () => {
            expect(keys.nav.gps.valid).toBe("nav.gps.valid")
        })
        test("type D", () => {
            expect(keys.gui.global.soundEnabled).toBe("gui.global.soundEnabled")
        })
        test("Property", () => {
            expect(keys.properties.alarmVolume).toBe("properties.alarmVolume")
        })
    })
    describe("KeyHelper",()=>{
        test("keyNodeToString",()=>{
            expect(KeyHelper.keyNodeToString(keys.nav)).toBe("nav")
        })
        test("invalid node",()=>{
            expect(KeyHelper.keyNodeToString(keys.nav.gps.valid)).toBeUndefined()
        })
        test("propertyDescriptions",()=>{
            const description=KeyHelper.getPropertyDescriptions()[keys.properties.baseFontSize]
            expect(description).toBeDefined()
            expect(description).toBeInstanceOf(Property)
            expect(description.defaultv).toBe(14)
        })
        test("getDefaultKeyValues for properties",()=>{
            const defaults=KeyHelper.getDefaultKeyValues()
            expect(defaults[keys.properties.baseFontSize]).toBe(14)
        })
        test("keyNodeToString valid node",()=>{
            const kns=KeyHelper.keyNodeToString(keys.properties);
            expect(kns).toBe("properties")
        })
        test("keyNodeToString subKey",()=>{
            const kns=KeyHelper.keyNodeToString(keys.properties,'baseFontSize');
            expect(kns).toBe("properties.baseFontSize");
        })
        test("keyNodeToString subKey non existent",()=>{
            expect(()=>KeyHelper.keyNodeToString(keys.properties,'__does_not_exist__')).toThrow(Error)
        })
        test("keyNodeToString invalid",()=>{
            const kns=KeyHelper.keyNodeToString(keys.properties.baseFontSize);
            expect(kns).toBeUndefined()
        })
        test("flattenedKeys single key",()=>{
            const res=KeyHelper.flattenedKeys(keys.properties.baseFontSize);
            expect(res).toEqual(['properties.baseFontSize'])
        })
        test("flattenedKeys object",()=>{
            const storeKeys={test:keys.properties.baseFontSize,test2:keys.properties.alarmVolume};
            const res=KeyHelper.flattenedKeys(storeKeys);
            expect(res).toEqual(['properties.baseFontSize','properties.alarmVolume']);
        })
        test("flattenedKeys keyNode expand",()=>{
            const storeKeys=keys.properties;
            const res=KeyHelper.flattenedKeys(storeKeys);
            expect(res).toContain('properties.baseFontSize');
            expect(res).toContain('properties.alarmVolume');
            expect(res).toContain('properties.layers.ais')
        })
        test("flattenedKeys keyNode noexpand",()=>{
            const storeKeys=keys.properties;
            const res=KeyHelper.flattenedKeys(storeKeys,false);
            expect(res).toEqual(['properties']);

        })
        test("flattenedKeys array",()=>{
            const storeKeys=[keys.properties.baseFontSize,keys.properties.alarmVolume];
            const res=KeyHelper.flattenedKeys(storeKeys);
            expect(res).toEqual(['properties.baseFontSize','properties.alarmVolume']);
        })
        test("flattenedKeys array with nested objects",()=>{
            const storeKeys=[keys.properties.baseFontSize,
                keys.properties.alarmVolume,
                {
                    dummy: keys.nav.gps.valid
                }
            ]
            const res=KeyHelper.flattenedKeys(storeKeys);
            expect(res).toEqual(['properties.baseFontSize','properties.alarmVolume','nav.gps.valid']);
        })
        test("flattenedKeys object with array",()=>{
            const storeKeys={
                test:keys.properties.baseFontSize,
                test2:keys.properties.alarmVolume,
                test3:[keys.nav.gps.valid,keys.nav.gps.position],
                test4:{
                    test5: keys.nav.gps.lat
                }
            };
            const res=KeyHelper.flattenedKeys(storeKeys);
            expect(res).toEqual(['properties.baseFontSize',
                'properties.alarmVolume',
                'nav.gps.valid',
                'nav.gps.position',
                'nav.gps.lat'
            ]);
        })
        test("getValue simple",()=>{
            const data={baseFontSize:12};
            const res=KeyHelper.getValue(data,keys.properties.baseFontSize,1);
            expect(res).toBe(12);
        })
        test("getValue nested",()=>{
            const data={
                nav: {
                    gps: {
                        valid:true
                    }
                }
            }
            const res=KeyHelper.getValue(data,keys.nav.gps.valid)
            expect(res).toBe(true)
        })
        test("getValueKeys",()=>{
            const res=KeyHelper.getValueKeys();
            expect(res).toBeDefined()
            expect(res).toContain(keys.nav.gps.speed) //V
            expect(res).toContain(keys.nav.gps.position) //D
            expect(res).not.toContain(keys.nav.gps.sequence)
            expect(res).not.toContain(keys.nav.gps.updateconfig)
        })
    })
})
