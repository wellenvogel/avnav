import {render} from 'vitest-browser-react';
import {describe, expect, test, vi} from 'vitest';
import {UserHtml} from '@/components/UserHtml';

describe('UserHtml in the browser', () => {
    test('parses nested markup and dispatches HTML event handlers', async () => {
        const handler = vi.fn();
        const parentClick = vi.fn();
        const context = {eventHandler: {activate: handler}};
        const screen = await render(<div onClick={parentClick}>
            <UserHtml userHtml={'<button onClick="activate">Open <strong>details</strong></button>'} context={context}/>
        </div>);

        await expect.element(screen.getByText('details')).toHaveTextContent('details');
        await screen.getByRole('button', {name: 'Open details'}).click();
        expect(handler).toHaveBeenCalledOnce();
        expect(handler.mock.calls[0][0].defaultPrevented).toBe(true);
        expect(parentClick).not.toHaveBeenCalled();
    });
});
