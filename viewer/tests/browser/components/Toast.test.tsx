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
import Toast, {hideToast, ToastComponent, ToastDisplay} from '@/components/Toast'
beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers(); // Wichtig: Setzt Timer nach dem Test zurück
});
const TOAST_CLASS='toast'
describe("Toast", () => {
    test("show toast", async () => {
        const TST="initial toast"
        const screen=await render(<ToastComponent
            html={TST}
        />)
        const toastElement=screen.getByText(TST)
        await expect.element(toastElement).toBeVisible()
        await expect.element(toastElement).toHaveClass(TOAST_CLASS)
    })
    test("hide toast by timeout", async () => {
        const TST="toast to hide"
        const screen=await render(<ToastDisplay/>)
        const toastElement=screen.container.querySelector('.'+TOAST_CLASS)
        expect(toastElement).toBeNull()
        const mockTimeout=vi.fn().mockResolvedValue(1)
        Toast(TST,100)
        const visibleToast=screen.getByText(TST)
        await expect.element(visibleToast).toBeVisible()
        const domEl=screen.container.querySelector('.'+TOAST_CLASS)
        expect(domEl).not.toBeNull()
        await vi.advanceTimersByTimeAsync(120);
        await expect.element(visibleToast).not.toBeInTheDocument()
        expect(screen.container.querySelector('.'+TOAST_CLASS)).toBeNull()
    })
    test("hide toast by click", async () => {
        const TST="toast to hide by click"
        const screen=await render(<ToastDisplay/>)
        const toastElement=screen.container.querySelector('.'+TOAST_CLASS)
        expect(toastElement).toBeNull()
        const mockTimeout=vi.fn().mockResolvedValue(1)
        const cb=vi.fn()
        Toast(TST,100,cb)
        const visibleToast=screen.getByText(TST)
        await expect.element(visibleToast).toBeVisible()
        const domEl=screen.container.querySelector('.'+TOAST_CLASS)
        expect(domEl).not.toBeNull()
        const timeoutSpy = vi.spyOn(window, 'clearTimeout');
        await visibleToast.click()
        await expect.element(visibleToast).not.toBeInTheDocument()
        expect(screen.container.querySelector('.'+TOAST_CLASS)).toBeNull()
        expect(cb).toHaveBeenCalledTimes(1)
        expect(timeoutSpy).toHaveBeenCalledTimes(1)
    })
    test("hide toast by hide method", async () => {
        const TST="toast to hide by method"
        const screen=await render(<ToastDisplay/>)
        const toastElement=screen.container.querySelector('.'+TOAST_CLASS)
        expect(toastElement).toBeNull()
        const mockTimeout=vi.fn().mockResolvedValue(1)
        const cb=vi.fn()
        Toast(TST,100,cb)
        const visibleToast=screen.getByText(TST)
        await expect.element(visibleToast).toBeVisible()
        const timeoutSpy = vi.spyOn(window, 'clearTimeout');
        hideToast()
        await expect.element(visibleToast).not.toBeInTheDocument()
        expect(screen.container.querySelector('.'+TOAST_CLASS)).toBeNull()
        expect(cb).toHaveBeenCalledTimes(0)
        expect(timeoutSpy).toHaveBeenCalledTimes(1)
    })
    test.todo("hide the toast and ensure the callback is called")
    //currently the hide_callback is only called when clicking the toast
    //this should be ok as it is only intended for furtehr user actions
})