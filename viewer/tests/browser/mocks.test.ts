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
import {afterEach, describe, vi,test,expect} from "vitest";
import {network} from "virtual:msw";
import {mockApiCalls, returnApiOk} from "@/tests/browser/mocks.tsx";
import { http, HttpResponse } from 'msw/http'
import Requests from "@/util/requests.ts";
afterEach(() => {
    network.resetHandlers()
});
describe('browser/mocks', async () => {
    network.configure({
        onUnhandledFrame:'error'
    })
    await network.enable()
    test("mock api without params", async () => {
        mockApiCalls({
            parameters: {
                type: 'test',
                command: 'one'
            },
            return: ()=>HttpResponse.json({
                'first':1,
                'status':'OK'
            })
        })
        const res=await Requests.getJson({
            type: 'test',
            command: 'one',
        })
        expect(res.first).toEqual(1)
    })
    test("mock api with params", async () => {
        mockApiCalls({
            parameters: {
                type: 'test',
                command: 'one',
                query1:'simple'
            },
            return: returnApiOk({
                'first':1
            })
        })
        const res=await Requests.getJson({
            type: 'test',
            command: 'one',
            query1:'simple'
        })
        expect(res.first).toEqual(1)
        await expect(Requests.getJson({
            type: 'test',
            command: 'one',
        })).rejects.toThrow()
        await expect(Requests.getJson({
            type: 'test',
            command: 'one',
            query1:'other'
        })).rejects.toThrow()
    })
    test("mock api with params multiple invocations", async () => {
        mockApiCalls({
            parameters: {
                type: 'test',
                command: 'one',
                query1: 'simple'
            },
            return: returnApiOk({
                'first': 1
            })
        })
        const res = await Requests.getJson({
            type: 'test',
            command: 'one',
            query1: 'simple'
        })
        expect(res.first).toEqual(1)
        const res2 = await Requests.getJson({
            type: 'test',
            command: 'one',
            query1: 'simple'
        })
        expect(res2.first).toEqual(1)
    })
})