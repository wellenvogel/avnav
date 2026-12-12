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
 
import { render } from 'vitest-browser-react'
import { expect, test,describe,vi, beforeEach,afterEach } from 'vitest'
import {network} from 'virtual:msw'
import { http, HttpResponse } from 'msw/http'
import WarningPage from '@/gui/WarningPage'
import {PAGEIDS} from "@/util/pageids";
beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers(); // Wichtig: Setzt Timer nach dem Test zurück
    network.resetHandlers()
});

describe("WarningPage", async () => {
    const WARNING_TEXT="TestWarning"
    network.configure({
    })
    await network.enable()
    test("show warning page with test text", async () => {
        network.use(
                http.get('../static/warning.html',()=>{
                    return HttpResponse.text(WARNING_TEXT)
                })
        )
        const screen=await render(<WarningPage history={undefined} location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />);
        await expect.element(screen.getByText(WARNING_TEXT)).toBeInTheDocument();
    })
    test("show warning page with original text", async () => {
        const screen=await render(<WarningPage history={undefined} location={""} small={false} id={PAGEIDS.WARNING} pageColumns={1} />);
        await expect.element(screen.getByText("Important Hint")).toBeInTheDocument();
    })

})