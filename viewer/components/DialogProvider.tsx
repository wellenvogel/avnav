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
//https://share.google/aimode/1npfBCC3lx0h1WvCE
import React, {
    createContext,
    useContext,
    useState,
    useEffect,
    useLayoutEffect,
    useRef,
    useCallback,
    useMemo,
} from 'react';

type ShowDialogOptions<T = any> = {
    onClose?: (result?: T) => void;
};

type DialogContextType = {
    showDialog: <T = any>(
        render: () => React.ReactNode,
        options?: ShowDialogOptions<T>
    ) => () => void;
    replace: <T = any>(
        render: () => React.ReactNode,
        options?: ShowDialogOptions<T>
    ) => () => void;
    close: <T = any>(result?: T) => void;
    closeAll: () => void;
};

type DialogNode = {
    id: string;
    parentId: string | null;
    render: () => React.ReactNode;
    onClose?: (result?: any) => void;
};

const DialogContext = createContext<DialogContextType | null>(null);

export const useDialog = () => {
    const ctx = useContext(DialogContext);
    if (!ctx) throw new Error('useDialog must be used within <DialogRoot> or a <Dialog>');
    return ctx;
};

// ============================================================================
// MODULE-LEVEL COUNTER & IMPERATIVE BRIDGE
// ============================================================================
let nextDialogId = 0;
function createId(): string {
    nextDialogId += 1;
    return `dialog-${nextDialogId}`;
}

type ExternalDialogBridge = {
    showDialog: DialogContextType['showDialog'];
    closeAll: () => void;
};

let externalBridge: ExternalDialogBridge | null = null;

/**
 * Can be called from anywhere (legacy code, plain JS/TS functions, callbacks)
 * without needing useDialog() or access to a parent component.
 */
export function showDialog<T = any>(
    render: () => React.ReactNode,
    options?: ShowDialogOptions<T>
): () => void {
    if (!externalBridge) {
        throw new Error('showDialog() called before <DialogRoot> was mounted.');
    }
    return externalBridge.showDialog(render, options);
}

export function closeAllDialogs(): void {
    externalBridge?.closeAll();
}

// ============================================================================
// 1. ROOT PROVIDER (Single source of truth for the dialog tree)
// ============================================================================
export function DialogRoot({ children }: { children: React.ReactNode }) {
    const [nodes, setNodes] = useState<DialogNode[]>([]);
    const nodesRef = useRef<DialogNode[]>(nodes);

    // React 18 & 19 Compiler-safe ref sync (avoids mutating refs during render)
    useLayoutEffect(() => {
        nodesRef.current = nodes;
    }, [nodes]);

    // Prevent background scroll bleed-through (specifically fixes iOS 15.4–16.3)
    const hasOpenDialogs = nodes.length > 0;
    useEffect(() => {
        if (!hasOpenDialogs) return;

        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [hasOpenDialogs]);

    // Recursively closes all descendants (deepest first), then closes `id` itself
    const closeSubtree = useCallback((id: string, result?: any) => {
        const current = nodesRef.current;
        if (!current.some((n) => n.id === id)) return;

        const toClose: DialogNode[] = [];
        const collectDescendants = (targetId: string) => {
            const children = current.filter((n) => n.parentId === targetId).reverse();
            for (const child of children) {
                collectDescendants(child.id);
                toClose.push(child);
            }
        };

        collectDescendants(id);
        const targetNode = current.find((n) => n.id === id);
        if (targetNode) toClose.push(targetNode);

        const idsToRemove = new Set(toClose.map((n) => n.id));
        setNodes((prev) => prev.filter((n) => !idsToRemove.has(n.id)));

        // Fire onClose callbacks from deepest child up to `id`
        for (const node of toClose) {
            node.onClose?.(node.id === id ? result : undefined);
        }
    }, []);

    const closeAll = useCallback(() => {
        const allTopDown = [...nodesRef.current].reverse();
        if (allTopDown.length === 0) return;

        setNodes([]);
        for (const node of allTopDown) {
            node.onClose?.(undefined);
        }
    }, []);

    const spawn = useCallback(
        <T = any>(
            parentId: string | null,
            render: () => React.ReactNode,
            options?: ShowDialogOptions<T>
        ) => {
            const id = createId();
            const newNode: DialogNode = { id, parentId, render, onClose: options?.onClose };

            // Keep nodesRef immediately consistent if multiple dialogs spawn synchronously in the same tick
            nodesRef.current = [...nodesRef.current, newNode];
            setNodes((prev) => [...prev, newNode]);

            return () => closeSubtree(id, undefined);
        },
        [closeSubtree]
    );

    const showRootDialog = useCallback(
        <T = any>(render: () => React.ReactNode, options?: ShowDialogOptions<T>) =>
            spawn(null, render, options),
        [spawn]
    );

    // Register module-level bridge synchronously before child effects run
    useLayoutEffect(() => {
        externalBridge = { showDialog: showRootDialog, closeAll };
        return () => {
            externalBridge = null;
        };
    }, [showRootDialog, closeAll]);

    const rootContext = useMemo<DialogContextType>(
        () => ({
            showDialog: showRootDialog,
            replace: showRootDialog,
            close: closeAll,
            closeAll,
        }),
        [showRootDialog, closeAll]
    );

    return (
        <DialogContext.Provider value={rootContext}>
            {children}
            {nodes.map((node) => (
                <DialogShell
                    key={node.id}
                    node={node}
                    spawn={spawn}
                    closeSubtree={closeSubtree}
                    closeAll={closeAll}
                />
            ))}
        </DialogContext.Provider>
    );
}

// ============================================================================
// 2. DIALOG SHELL (Memoized native <dialog> wrapper per node)
// ============================================================================
type DialogShellProps = {
    node: DialogNode;
    spawn: <T = any>(
        parentId: string | null,
        render: () => React.ReactNode,
        options?: ShowDialogOptions<T>
    ) => () => void;
    closeSubtree: (id: string, result?: any) => void;
    closeAll: () => void;
};

const DialogShell = React.memo(function DialogShell({
                                                        node,
                                                        spawn,
                                                        closeSubtree,
                                                        closeAll,
                                                    }: DialogShellProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const closingRef = useRef(false);

    useEffect(() => {
        const el = dialogRef.current;
        if (el && !el.open) {
            closingRef.current = false;
            el.showModal();
        }
    }, []);

    const close = useCallback(
        (result?: any) => {
            if (closingRef.current) return;
            closingRef.current = true;
            closeSubtree(node.id, result);
        },
        [node.id, closeSubtree]
    );

    const showChildDialog = useCallback(
        <T = any>(render: () => React.ReactNode, options?: ShowDialogOptions<T>) =>
            spawn(node.id, render, options),
        [node.id, spawn]
    );

    // Semantic replace: close this dialog (+ children) and spawn on its parent
    const replace = useCallback(
        <T = any>(render: () => React.ReactNode, options?: ShowDialogOptions<T>) => {
            close(undefined);
            return spawn(node.parentId, render, options);
        },
        [node.parentId, close, spawn]
    );

    const contextValue = useMemo<DialogContextType>(
        () => ({
            showDialog: showChildDialog,
            replace,
            close,
            closeAll,
        }),
        [showChildDialog, replace, close, closeAll]
    );

    const content = useMemo(() => node.render(), [node]);

    return (
        <dialog
            ref={dialogRef}
            onClose={() => {
                if (!closingRef.current) close(undefined);
            }}
            onClick={(e) => {
                if (e.target === dialogRef.current) close(undefined);
            }}
            className="rounded-lg p-6 shadow-xl backdrop:bg-black/50"
        >
            <DialogContext.Provider value={contextValue}>
                {content}
            </DialogContext.Provider>
        </dialog>
    );
});
