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

import React, { useState } from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
    DialogRoot,
    useDialogContext,
    usePreventDialogClose,
    showDialog,
    closeTopDialog,
    closeAllDialogs,
    hasOpenDialogs,
    type DialogContextType,
    type DialogShellRenderProps,
} from '@/components/DialogProvider';

describe('DialogProvider', () => {
    beforeEach(async () => {
        await closeAllDialogs({ force: true });
    });

    test('opens and closes a root dialog via useDialogContext and passes result to onClose', async () => {
        const onClose = vi.fn();

        function Trigger() {
            const { showDialog } = useDialogContext();
            return (
                <button
                    onClick={() =>
                        showDialog<string>(() => <SampleDialog label="Root Dialog" />, { onClose })
                    }
                >
                    Open Root
                </button>
            );
        }

        function SampleDialog({ label }: { label: string }) {
            const { closeDialog } = useDialogContext();
            return (
                <div>
                    <span>{label}</span>
                    <button onClick={() => void closeDialog('saved-result')}>Confirm</button>
                </div>
            );
        }

        render(
            <DialogRoot>
                <Trigger />
            </DialogRoot>
        );

        expect(hasOpenDialogs()).toBe(false);
        fireEvent.click(screen.getByText('Open Root'));

        expect(screen.getByText('Root Dialog')).toBeInTheDocument();
        expect(hasOpenDialogs()).toBe(true);

        fireEvent.click(screen.getByText('Confirm'));

        await waitFor(() => {
            expect(screen.queryByText('Root Dialog')).not.toBeInTheDocument();
        });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith('saved-result');
        expect(hasOpenDialogs()).toBe(false);
    });

    test('supports module-level showDialog() outside React context (legacy bridge)', async () => {
        const onClose = vi.fn();

        function LegacyModal() {
            const { closeDialog } = useDialogContext();
            return (
                <div>
                    <span>Legacy Modal</span>
                    <button onClick={() => void closeDialog(42)}>Done</button>
                </div>
            );
        }

        render(
            <DialogRoot>
                <div>App Content</div>
            </DialogRoot>
        );

        const closeHandle = showDialog<number>(() => <LegacyModal />, { onClose });
        expect(typeof closeHandle).toBe('function');
        expect(await screen.findByText('Legacy Modal')).toBeInTheDocument();

        fireEvent.click(screen.getByText('Done'));

        await waitFor(() => {
            expect(screen.queryByText('Legacy Modal')).not.toBeInTheDocument();
        });
        expect(onClose).toHaveBeenCalledWith(42);
    });

    test('stacks nested dialogs with increasing z-index and closes descendants top-down when parent closes', async () => {
        const callOrder: string[] = [];

        function ChildDialog() {
            const { closeDialog } = useDialogContext();
            return (
                <div>
                    <span>Child Level</span>
                    <button onClick={() => void closeDialog('child-res')}>Close Child</button>
                </div>
            );
        }

        function ParentDialog() {
            const { showDialog, closeDialog } = useDialogContext();
            return (
                <div>
                    <span>Parent Level</span>
                    <button
                        onClick={() =>
                            showDialog(() => <ChildDialog />, {
                                onClose: () => callOrder.push('child-closed'),
                            })
                        }
                    >
                        Open Child
                    </button>
                    <button onClick={() => void closeDialog('parent-res')}>Close Parent</button>
                </div>
            );
        }

        render(
            <DialogRoot>
                <div>App</div>
            </DialogRoot>
        );

        showDialog(() => <ParentDialog />, {
            onClose: (res) => callOrder.push(`parent-closed:${res}`),
        });

        expect(await screen.findByText('Parent Level')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Open Child'));
        expect(await screen.findByText('Child Level')).toBeInTheDocument();

        const dialogs = screen.getAllByRole('dialog');
        expect(dialogs).toHaveLength(2);
        expect(Number(dialogs[1].style.zIndex)).toBeGreaterThan(Number(dialogs[0].style.zIndex));

        fireEvent.click(screen.getByText('Close Parent'));

        await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });

        expect(callOrder).toEqual(['child-closed', 'parent-closed:parent-res']);
    });

    test('replaces a dialog in-place via replaceDialog and spawns under the same parent', async () => {
        const events: string[] = [];

        function StepTwo() {
            const { closeDialog } = useDialogContext();
            return (
                <div>
                    <span>Step Two</span>
                    <button onClick={() => void closeDialog('step-2-done')}>Finish</button>
                </div>
            );
        }

        function StepOne() {
            const { replaceDialog } = useDialogContext();
            return (
                <div>
                    <span>Step One</span>
                    <button
                        onClick={() =>
                            replaceDialog(() => <StepTwo />, {
                                onClose: (res) => events.push(`step2:${res}`),
                            })
                        }
                    >
                        Next Step
                    </button>
                </div>
            );
        }

        render(
            <DialogRoot>
                <div>App</div>
            </DialogRoot>
        );

        showDialog(() => <StepOne />, {
            onClose: (res) => events.push(`step1:${res}`),
        });

        expect(await screen.findByText('Step One')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Next Step'));

        await waitFor(() => {
            expect(screen.queryByText('Step One')).not.toBeInTheDocument();
            expect(screen.getByText('Step Two')).toBeInTheDocument();
        });

        expect(events).toEqual(['step1:undefined']);

        fireEvent.click(screen.getByText('Finish'));

        await waitFor(() => {
            expect(screen.queryByText('Step Two')).not.toBeInTheDocument();
        });

        expect(events).toEqual(['step1:undefined', 'step2:step-2-done']);
    });
    test('closes top-most dialog via closeTopDialog() and all dialogs via closeAllDialogs()', async () => {
        const closed: string[] = [];

        render(
            <DialogRoot>
                <div>App</div>
            </DialogRoot>
        );

        showDialog(() => <div>Dialog 1</div>, { onClose: () => closed.push('d1') });
        showDialog(() => <div>Dialog 2</div>, { onClose: () => closed.push('d2') });
        showDialog(() => <div>Dialog 3</div>, { onClose: () => closed.push('d3') });

        await screen.findByText('Dialog 3');
        expect(screen.getAllByRole('dialog')).toHaveLength(3);

        await closeTopDialog();
        await waitFor(() => {
            expect(screen.queryByText('Dialog 3')).not.toBeInTheDocument();
        });
        expect(closed).toEqual(['d3']);

        await closeAllDialogs();
        await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });
        expect(closed).toEqual(['d3', 'd2', 'd1']);
    });

    test('blocks closing when usePreventDialogClose returns true unless force: true is passed', async () => {
        const onClose = vi.fn();

        function DirtyDialog() {
            const { closeDialog } = useDialogContext();
            const [dirty, setDirty] = useState(true);

            usePreventDialogClose(dirty ? () => true : null);

            return (
                <div>
                    <span>Dirty Form</span>
                    <button onClick={() => void closeDialog('normal')}>Normal Close</button>
                    <button onClick={() => void closeDialog('forced', { force: true })}>
                        Force Close
                    </button>
                    <button onClick={() => setDirty(false)}>Clean Form</button>
                </div>
            );
        }

        render(
            <DialogRoot>
                <div>App</div>
            </DialogRoot>
        );

        showDialog(() => <DirtyDialog />, { onClose });
        await screen.findByText('Dirty Form');

        fireEvent.click(screen.getByText('Normal Close'));
        expect(screen.getByText('Dirty Form')).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();

        const allClosed = await closeAllDialogs();
        expect(allClosed).toBe(false);
        expect(screen.getByText('Dirty Form')).toBeInTheDocument();

        fireEvent.click(screen.getByText('Force Close'));
        await waitFor(() => {
            expect(screen.queryByText('Dirty Form')).not.toBeInTheDocument();
        });
        expect(onClose).toHaveBeenCalledWith('forced');
    });

    test('supports async preventClose guards (e.g. nested confirmation)', async () => {
        let resolveGuard!: (prevent: boolean) => void;

        function AsyncGuardedDialog() {
            const { closeDialog } = useDialogContext();
            usePreventDialogClose(
                () =>
                    new Promise<boolean>((resolve) => {
                        resolveGuard = resolve;
                    })
            );
            return (
                <div>
                    <span>Async Guarded</span>
                    <button onClick={() => void closeDialog()}>Attempt Close</button>
                </div>
            );
        }

        render(
            <DialogRoot>
                <div>App</div>
            </DialogRoot>
        );

        showDialog(() => <AsyncGuardedDialog />);
        await screen.findByText('Async Guarded');

        fireEvent.click(screen.getByText('Attempt Close'));
        expect(screen.getByText('Async Guarded')).toBeInTheDocument();

        resolveGuard(true);
        await waitFor(() => {
            expect(screen.getByText('Async Guarded')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Attempt Close'));
        resolveGuard(false);

        await waitFor(() => {
            expect(screen.queryByText('Async Guarded')).not.toBeInTheDocument();
        });
    });

    test('renders custom Shell component and handles backdrop clicks', async () => {
        const onClose = vi.fn();

        function CustomShell({ children, onBackdropClick }: DialogShellRenderProps) {
            return (
                <div data-testid="custom-backdrop" onClick={onBackdropClick}>
                    <div data-testid="custom-card" onClick={(e) => e.stopPropagation()}>
                        {children}
                    </div>
                </div>
            );
        }

        render(
            <DialogRoot Shell={CustomShell}>
                <div>App</div>
            </DialogRoot>
        );

        showDialog(() => <span>Custom Shell Content</span>, { onClose });
        await screen.findByText('Custom Shell Content');

        fireEvent.click(screen.getByTestId('custom-card'));
        expect(screen.getByText('Custom Shell Content')).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('custom-backdrop'));
        await waitFor(() => {
            expect(screen.queryByText('Custom Shell Content')).not.toBeInTheDocument();
        });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('allows spying and mocking via interceptContext on DialogRoot', async () => {
        const showSpy = vi.fn();
        const closeSpy = vi.fn();

        const intercept = (ctx: DialogContextType): DialogContextType => ({
            ...ctx,
            showDialog: (...args) => {
                showSpy(...args);
                return ctx.showDialog(...args);
            },
            closeDialog: (...args) => {
                closeSpy(...args);
                return ctx.closeDialog(...args);
            },
        });

        function Inner() {
            const { closeDialog } = useDialogContext();
            return <button onClick={() => void closeDialog('intercepted-ok')}>Close Inner</button>;
        }

        function Outer() {
            const { showDialog } = useDialogContext();
            return <button onClick={() => showDialog(() => <Inner />)}>Launch Inner</button>;
        }

        render(
            <DialogRoot interceptContext={intercept}>
                <Outer />
            </DialogRoot>
        );

        fireEvent.click(screen.getByText('Launch Inner'));
        expect(showSpy).toHaveBeenCalledTimes(1);

        fireEvent.click(await screen.findByText('Close Inner'));
        await waitFor(() => {
            expect(closeSpy).toHaveBeenCalledWith('intercepted-ok');
        });
    });
    test('returned close handle respects preventClose guards, supports force: true, and is idempotent', async () => {
        const onRootClose = vi.fn();
        const onReplacedClose = vi.fn();

        function GuardedStepOne() {
            const { replaceDialog } = useDialogContext();
            usePreventDialogClose(() => true);

            return (
                <div>
                    <span>Guarded Step 1</span>
                    <button
                        onClick={() =>
                            replaceDialog(() => <span>Replacement Step 2</span>, {
                                onClose: onReplacedClose,
                            })
                        }
                    >
                        Trigger Replace
                    </button>
                </div>
            );
        }

        render(
            <DialogRoot>
                <div>App</div>
            </DialogRoot>
        );

        const closeRootHandle = showDialog(() => <GuardedStepOne />, {
            onClose: onRootClose,
        });

        await screen.findByText('Guarded Step 1');

        // 1. Calling returned handle without `force` is blocked by the guard
        const blockedResult = await closeRootHandle();
        expect(blockedResult).toBe(false);
        expect(screen.getByText('Guarded Step 1')).toBeInTheDocument();
        expect(onRootClose).not.toHaveBeenCalled();

        // 2. Calling returned handle with `{ force: true }` bypasses guard and closes
        const forcedResult = await closeRootHandle({ force: true });
        expect(forcedResult).toBe(true);
        await waitFor(() => {
            expect(screen.queryByText('Guarded Step 1')).not.toBeInTheDocument();
        });
        expect(onRootClose).toHaveBeenCalledTimes(1);
        expect(onRootClose).toHaveBeenCalledWith(undefined);

        // 3. Calling the same close handle a second time is a safe no-op
        const secondCallResult = await closeRootHandle();
        expect(secondCallResult).toBe(true);
        expect(onRootClose).toHaveBeenCalledTimes(1);
    });
    test('returned close handle from replaceDialog() closes the replacement dialog and respects guards', async () => {
        const onOriginalClose = vi.fn();
        const onReplacementClose = vi.fn();
        let closeReplacementHandle!: ReturnType<DialogContextType['replaceDialog']>;

        function ReplacementView() {
            usePreventDialogClose(() => true);
            return <span>Replacement View</span>;
        }

        function OriginalView() {
            const { replaceDialog } = useDialogContext();
            return (
                <div>
                    <span>Original View</span>
                    <button
                        onClick={() => {
                            closeReplacementHandle = replaceDialog(() => <ReplacementView />, {
                                onClose: onReplacementClose,
                            });
                        }}
                    >
                        Swap Dialog
                    </button>
                </div>
            );
        }

        render(
            <DialogRoot>
                <div>App</div>
            </DialogRoot>
        );

        showDialog(() => <OriginalView />, { onClose: onOriginalClose });
        await screen.findByText('Original View');

        fireEvent.click(screen.getByText('Swap Dialog'));

        await waitFor(() => {
            expect(screen.queryByText('Original View')).not.toBeInTheDocument();
            expect(screen.getByText('Replacement View')).toBeInTheDocument();
        });
        expect(onOriginalClose).toHaveBeenCalledTimes(1);

        // 1. Calling replacement close handle without `force` is blocked by ReplacementView's guard
        const blocked = await closeReplacementHandle();
        expect(blocked).toBe(false);
        expect(screen.getByText('Replacement View')).toBeInTheDocument();
        expect(onReplacementClose).not.toHaveBeenCalled();

        // 2. Calling replacement close handle with `{ force: true }` closes ReplacementView
        const forced = await closeReplacementHandle({ force: true });
        expect(forced).toBe(true);
        await waitFor(() => {
            expect(screen.queryByText('Replacement View')).not.toBeInTheDocument();
        });
        expect(onReplacementClose).toHaveBeenCalledTimes(1);
        expect(onReplacementClose).toHaveBeenCalledWith(undefined);
    });

});

 
