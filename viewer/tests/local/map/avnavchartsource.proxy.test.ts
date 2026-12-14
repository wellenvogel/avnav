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
import {beforeAll, beforeEach, afterEach, describe, expect, test, vi} from "vitest";
// Match the viewer's module initialization order (without starting its UI).
import AvnavChartSource from '@/map/avnavchartsource';
import {layerFactory} from '@/map/chartlayers';
import globalStore from '@/util/globalstore';
import keys from '@/util/keys';
import {encodeUrlForPath} from '@/util/requests';
interface Options extends Record<string, any> {
    xml?:string
}
const th=(name:string,options:Options,expectedProxy:boolean)=>{
    return {
        ...options,
        name:name,
        expectedProxy:expectedProxy,
    }
}
afterEach(() => {
    vi.unstubAllGlobals();
});
const mockFetch=(res:any)=>{
    return vi.fn().mockResolvedValue(new Response(res));
}
describe("pr739: chartsource proxy",()=>{
    test.each([
            th('camel-case enabled', {useProxy: true}, true),
            th('camel-case disabled', {useProxy: false}, false),
            th('lower-case enabled', {useproxy: true}, true),
            th('lower-case disabled', {useproxy: false}, false),
            th('XML true', {xml: '<TileMap useProxy="true"/>'}, true),
            th('XML false', {xml: '<TileMap useProxy="false"/>'}, false),
            th('absent', {}, false),
            th('lower-case precedence', {useproxy: false, useProxy: true}, false)
        ])(
            `$name`,
            async (options)=>{
            const remote = 'https://charts.example/style.json';
            const mf=mockFetch(JSON.stringify({version: 8, sources: {}, layers: []}))
            vi.stubGlobal('fetch',mf)
            const layer = layerFactory.layerClass('maplibre', {overviewUrl: location.href});
            const parsed = options.xml
                ? AvnavChartSource.prototype.parseOverviewXml.call(
                    {parseXmlNode: AvnavChartSource.prototype.parseXmlNode}, options.xml)[0]
                : options;
            await layer.prepare({...parsed, style: remote}, {});
            const expected = options.expectedProxy ? location.origin + '/proxy/' + encodeUrlForPath(remote) : remote;
            expect(mf).toHaveBeenCalled()
            const urlArg=mf.mock.calls[0][0]
            expect(urlArg,`expected ${expected}`).toSatisfy((val)=>{
                if (val instanceof URL){return val.toString() == expected}
                return val == expected
            })

            const tile = 'https://charts.example/0/0/0.pbf?api_key=test&scale=1';
            const translated = layer._translateUrl(tile, true);
            const expectedTile = options.expectedProxy ? location.origin + '/proxy/' + encodeUrlForPath(tile) : tile;
            expect(translated).toEqual(expectedTile)
            const local = location.origin + '/local/0/0/0.pbf';
            expect(layer._translateUrl(local, true)).toEqual(local) ;
        })

})

