/**
 * # Copyright (c) 2012-2026 Andreas Vogel andreas@wellenvogel.net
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
//https://share.google/aimode/ItvGfrYA9WZpmIVpB
import React, {
    createContext,
    useContext,
    useState,
    useLayoutEffect,
    useRef,
    useCallback,
    useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import type {
    ShowDialogOptions,
    CloseOptions,
    PreventCloseGuard,
    DialogContextType,
    DialogNode,
    DialogShellRenderProps,
    DialogRootProps,
} from './dialogTypes';

export * from './dialogTypes';

const DialogContext = createContext<DialogContextType | null>(null);

export const useDialogContext = (): DialogContextType => {
    const ctx = useContext(DialogContext);
    if (!ctx) throw new Error('useDialogContext must be used within <DialogRoot> or a dialog');
    return ctx;
};

export function usePreventDialogClose(guard: PreventCloseGuard | null): void {
    const { setPreventClose } = useDialogContext();
    useLayoutEffect(() => {
        setPreventClose(guard);
        return () => setPreventClose(null);
    }, [guard, setPreventClose]);
}

let nextDialogId = 0;
const createId = () => `dialog-${++nextDialogId}`;

type Bridge = Pick<DialogContextType, 'showDialog' | 'closeAll'> & {
    closeTop: (options?: CloseOptions) => Promise<boolean>;
    hasOpen: () => boolean;
};

let externalBridge: Bridge | null = null;

export function showDialog<T = any>(
    render: () => React.ReactNode,
    options?: ShowDialogOptions<T>
): (closeOptions?: CloseOptions) => Promise<boolean> {
    if (!externalBridge) throw new Error('showDialog() called before <DialogRoot> mounted.');
    return externalBridge.showDialog(render, options);
}

export function closeTopDialog(options?: CloseOptions): Promise<boolean> {
    return externalBridge ? externalBridge.closeTop(options) : Promise.resolve(true);
}

export function closeAllDialogs(options?: CloseOptions): Promise<boolean> {
    return externalBridge ? externalBridge.closeAll(options) : Promise.resolve(true);
}

export function hasOpenDialogs(): boolean {
    return externalBridge ? externalBridge.hasOpen() : false;
}

const DefaultShell: React.FC<DialogShellRenderProps> = ({ children, onBackdropClick }) => (
    <div className="dialog-backdrop" onClick={onBackdropClick}>
        <div className="dialog-container" onClick={(e) => e.stopPropagation()}>
            {children}
        </div>
    </div>
);

export function DialogRoot({
                               children,
                               Shell = DefaultShell,
                               interceptContext,
                           }: DialogRootProps) {
    const [nodes, setNodes] = useState<DialogNode[]>([]);
    const nodesRef = useRef<DialogNode[]>([]);
    const guardsRef = useRef<Map<string, PreventCloseGuard>>(new Map());

    useLayoutEffect(() => {
        nodesRef.current = nodes;
    }, [nodes]);

    const registerGuard = useCallback((id: string, guard: PreventCloseGuard | null) => {
        if (guard) guardsRef.current.set(id, guard);
        else guardsRef.current.delete(id);
    }, []);

    const closeSubtree = useCallback(
        async (id: string, result?: any, options?: CloseOptions): Promise<boolean> => {
            const current = nodesRef.current;
            if (!current.some((n) => n.id === id)) return true;

            const toClose: DialogNode[] = [];
            const collect = (targetId: string) => {
                for (const child of current.filter((n) => n.parentId === targetId).reverse()) {
                    collect(child.id);
                    toClose.push(child);
                }
            };
            collect(id);
            const targetNode = current.find((n) => n.id === id);
            if (targetNode) toClose.push(targetNode);

            if (!options?.force) {
                for (const node of toClose) {
                    const guard = guardsRef.current.get(node.id);
                    if (guard && (await guard())) return false;
                }
            }

            const ids = new Set(toClose.map((n) => n.id));
            ids.forEach((removedId) => guardsRef.current.delete(removedId));
            nodesRef.current = nodesRef.current.filter((n) => !ids.has(n.id));
            setNodes((prev) => prev.filter((n) => !ids.has(n.id)));

            for (const node of toClose) {
                node.onClose?.(node.id === id ? result : undefined);
            }
            return true;
        },
        []
    );

    const closeTop = useCallback(
        async (options?: CloseOptions): Promise<boolean> => {
            const current = nodesRef.current;
            const topNode = current[current.length - 1];
            if (!topNode) return true;
            return closeSubtree(topNode.id, undefined, options);
        },
        [closeSubtree]
    );

    const closeAll = useCallback(async (options?: CloseOptions): Promise<boolean> => {
        const allTopDown = [...nodesRef.current].reverse();
        if (allTopDown.length === 0) return true;

        if (!options?.force) {
            for (const node of allTopDown) {
                const guard = guardsRef.current.get(node.id);
                if (guard && (await guard())) return false;
            }
        }

        guardsRef.current.clear();
        nodesRef.current = [];
        setNodes([]);
        for (const node of allTopDown) node.onClose?.(undefined);
        return true;
    }, []);

    const hasOpen = useCallback(() => nodesRef.current.length > 0, []);

    const spawn = useCallback(
        <T = any>(
            parentId: string | null,
            render: () => React.ReactNode,
            options?: ShowDialogOptions<T>
        ) => {
            const id = createId();
            const newNode: DialogNode = { id, parentId, render, onClose: options?.onClose };
            nodesRef.current = [...nodesRef.current, newNode];
            setNodes((prev) => [...prev, newNode]);
            return (closeOptions?: CloseOptions) => closeSubtree(id, undefined, closeOptions);
        },
        [closeSubtree]
    );

    const showRootDialog = useCallback(
        <T = any>(render: () => React.ReactNode, options?: ShowDialogOptions<T>) =>
            spawn(null, render, options),
        [spawn]
    );

    const rootContext = useMemo<DialogContextType>(() => {
        const base: DialogContextType = {
            showDialog: showRootDialog,
            replaceDialog: showRootDialog,
            closeDialog: (_res, opts) => closeAll(opts),
            closeAll,
            setPreventClose: () => {},
        };
        return interceptContext ? interceptContext(base) : base;
    }, [showRootDialog, closeAll, interceptContext]);

    useLayoutEffect(() => {
        externalBridge = {
            showDialog: rootContext.showDialog,
            closeTop,
            closeAll: rootContext.closeAll,
            hasOpen,
        };
        return () => {
            externalBridge = null;
        };
    }, [rootContext, closeTop, hasOpen]);

    return (
        <DialogContext.Provider value={rootContext}>
            {children}
            {typeof document !== 'undefined' &&
                nodes.length > 0 &&
                createPortal(
                    <>
                        {nodes.map((node, index) => (
                            <DialogInstance
                                key={node.id}
                                node={node}
                                index={index}
                                spawn={spawn}
                                closeSubtree={closeSubtree}
                                closeAll={closeAll}
                                registerGuard={registerGuard}
                                Shell={Shell}
                                interceptContext={interceptContext}
                            />
                        ))}
                    </>,
                    document.body
                )}
        </DialogContext.Provider>
    );
}

type DialogInstanceProps = {
    node: DialogNode;
    index: number;
    spawn: <T = any>(
        parentId: string | null,
        render: () => React.ReactNode,
        options?: ShowDialogOptions<T>
    ) => (closeOptions?: CloseOptions) => Promise<boolean>;
    closeSubtree: (id: string, result?: any, options?: CloseOptions) => Promise<boolean>;
    closeAll: (options?: CloseOptions) => Promise<boolean>;
    registerGuard: (id: string, guard: PreventCloseGuard | null) => void;
    Shell: React.ComponentType<DialogShellRenderProps>;
    interceptContext?: (context: DialogContextType) => DialogContextType;
};

const DialogInstance = React.memo(function DialogInstance({
                                                              node,
                                                              index,
                                                              spawn,
                                                              closeSubtree,
                                                              closeAll,
                                                              registerGuard,
                                                              Shell,
                                                              interceptContext,
                                                          }: DialogInstanceProps) {
    const closingRef = useRef(false);

    const closeDialog = useCallback(
        async (result?: any, options?: CloseOptions): Promise<boolean> => {
            if (closingRef.current) return true;
            closingRef.current = true;
            const didClose = await closeSubtree(node.id, result, options);
            if (!didClose) closingRef.current = false;
            return didClose;
        },
        [node.id, closeSubtree]
    );

    const showChildDialog = useCallback(
        <T = any>(render: () => React.ReactNode, options?: ShowDialogOptions<T>) =>
            spawn(node.id, render, options),
        [node.id, spawn]
    );

    const replaceDialog = useCallback(
        <T = any>(render: () => React.ReactNode, options?: ShowDialogOptions<T>) => {
            let closeReplacement: ((opts?: CloseOptions) => Promise<boolean>) | null = null;
            let cancelled = false;
            void closeDialog(undefined).then((didClose) => {
                if (didClose && !cancelled) closeReplacement = spawn(node.parentId, render, options);
            });
            return (closeOptions?: CloseOptions) => {
                if (closeReplacement) return closeReplacement(closeOptions);
                cancelled = true;
                return Promise.resolve(Boolean(closeOptions?.force));
            };
        },
        [node.parentId, closeDialog, spawn]
    );

    const setPreventClose = useCallback(
        (guard: PreventCloseGuard | null) => registerGuard(node.id, guard),
        [node.id, registerGuard]
    );

    const handleBackdropClick = useCallback(() => {
        void closeDialog(undefined);
    }, [closeDialog]);

    const contextValue = useMemo<DialogContextType>(() => {
        const base: DialogContextType = {
            showDialog: showChildDialog,
            replaceDialog,
            closeDialog,
            closeAll,
            setPreventClose,
        };
        return interceptContext ? interceptContext(base) : base;
    }, [showChildDialog, replaceDialog, closeDialog, closeAll, setPreventClose, interceptContext]);

    const content = useMemo(() => node.render(), [node]);

    return (
        <div
            role="dialog"
            style={{ zIndex: 1000 + index * 10 }}
            className="dialog-host"
        >
            <DialogContext.Provider value={contextValue}>
                <Shell onBackdropClick={handleBackdropClick}>{content}</Shell>
            </DialogContext.Provider>
        </div>
    );
});
