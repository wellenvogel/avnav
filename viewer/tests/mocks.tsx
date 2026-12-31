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
import History, {HistoryCallback} from "@/util/history.ts";
import {DialogContextType} from "@/components/dialogTypes.ts";
import {HistoryContext} from "@/components/HistoryProvider.tsx";
import {ToastDisplay} from "@/components/Toast.tsx";
import {DialogRoot} from "@/components/DialogProvider.tsx";
import {vi} from "vitest";

export interface TestFrameProps {
    history: History;
    dialogInterceptor?: (context: DialogContextType) => DialogContextType
    children?: React.ReactNode;
}

export const TestFrame = ({history, dialogInterceptor, children}: TestFrameProps) => {
    return <HistoryContext history={history}>
        <ToastDisplay/>
        <DialogRoot interceptContext={dialogInterceptor}>
            {children}
        </DialogRoot>
    </HistoryContext>
}
const DUMMY_PAGE = "dummy"

export class TestFrameHolder {
    history: History;
    dialogContextInterceptor: (context: DialogContextType) => DialogContextType;
    initialPage: string;
    historyCallback: HistoryCallback;

    constructor(initialPage: string = DUMMY_PAGE, contextId: number = 1) {
        this.initialPage = initialPage
        this.historyCallback = vi.fn()
        this.history = new History(
            initialPage)
        this.history.setCallback((current, previous) => this.historyCallback(current, previous))
        this.dialogContextInterceptor = undefined
        this.Render = this.Render.bind(this)
    }

    Render({children}: { children: React.ReactNode }) {
        return <TestFrame history={this.history} dialogInterceptor={this.dialogContextInterceptor}>
            {children}
        </TestFrame>
    }
}
