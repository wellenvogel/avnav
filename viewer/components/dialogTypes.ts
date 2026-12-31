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
import type React from 'react';

export type ShowDialogOptions<T = any> = {
    onClose?: (result?: T) => void;
};

export type CloseOptions = {
    force?: boolean;
};

export type PreventCloseGuard = () => boolean | Promise<boolean>;

export type DialogContextType = {
    showDialog: <T = any>(
        render: () => React.ReactNode,
        options?: ShowDialogOptions<T>
    ) => (closeOptions?: CloseOptions) => Promise<boolean>;
    replaceDialog: <T = any>(
        render: () => React.ReactNode,
        options?: ShowDialogOptions<T>
    ) => (closeOptions?: CloseOptions) => Promise<boolean>;
    closeDialog: <T = any>(result?: T, options?: CloseOptions) => Promise<boolean>;
    closeAll: (options?: CloseOptions) => Promise<boolean>;
    setPreventClose: (guard: PreventCloseGuard | null) => void;
};

export type DialogNode = {
    id: string;
    parentId: string | null;
    render: () => React.ReactNode;
    onClose?: (result?: any) => void;
};

export type DialogShellRenderProps = {
    children: React.ReactNode;
    onBackdropClick: () => void;
};

export type DialogRootProps = {
    children: React.ReactNode;
    Shell?: React.ComponentType<DialogShellRenderProps>;
    /** Optional hook/wrapper for testing to spy on or mock DialogContext methods */
    interceptContext?: (context: DialogContextType) => DialogContextType;
};

