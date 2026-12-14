import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { UserHtml } from '@/components/UserHtml'

test('pr_741: render user HTML and dispatch a widget click', async () => {
    const select = vi.fn()
    const screen = await render(<UserHtml
        context={{eventHandler: {select}}}
        userHtml='<button onclick="select">Show details</button>'
    />)
    const button = screen.getByRole('button', {name: 'Show details'})
    await expect.element(button).toBeVisible()
    await button.click()
    expect(select).toHaveBeenCalledTimes(1)
})
