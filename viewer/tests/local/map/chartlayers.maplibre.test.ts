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
import {describe, expect, test} from "vitest";
// Match the viewer's module initialization order (without starting its UI).
import "@/map/avnavchartsource";
import {layerFactory} from "@/map/chartlayers";
import {encodeUrlForPath} from "@/util/requests";

describe("pr739,#715: MapLibre sprite URLs", () => {
    const base = "https://charts.example/seamap/style.json";
    const cases = [
        {
            name: "string",
            sprite: "./sprites/base",
            expected: "https://charts.example/seamap/sprites/base"
        },
        {
            name: "array",
            sprite: [
                {id: "base", url: "https://tiles.versatiles.org/assets/sprites/base"},
                {id: "freenauticalchart", url: "./sprites/freenauticalchart"}
            ],
            expected: [
                {id: "base", url: "https://tiles.versatiles.org/assets/sprites/base"},
                {id: "freenauticalchart", url: "https://charts.example/seamap/sprites/freenauticalchart"}
            ]
        },
        {name: "empty array", sprite: [], expected: []},
        {name: "absent", sprite: undefined, expected: undefined}
    ];

    describe.each([false, true])("pr739,#715: proxy %s", (useproxy) => {
        test.each(cases)("$name sprites", async ({sprite, expected}) => {
            const layer = layerFactory.layerClass("maplibre", {overviewUrl: base});
            const style = {
                version: 8,
                sources: {},
                layers: [],
                glyphs: "./fonts/{fontstack}/{range}.pbf",
                ...(sprite !== undefined ? {sprite} : {})
            };
            const options = await layer.prepare({style, useproxy}, {});
            layer.createOL(options);

            expect(options.maplibre.style.sprite).toEqual(expected);
            if (sprite === undefined) expect(options.maplibre.style).not.toHaveProperty("sprite");
            expect(style.glyphs).toBe("https://charts.example/seamap/fonts/{fontstack}/{range}.pbf");

            const url = "https://charts.example/seamap/sprites/base@2x.png";
            const translated = options.maplibre.transformRequest(url, "SpriteImage").url;
            const wanted = useproxy ? location.origin + "/proxy/" + encodeUrlForPath(url) : url;
            expect(translated).toBe(wanted);
        });
    });
});
