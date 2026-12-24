import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { fireEvent, render, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { getRouter } from '#/router'

const social = vi.hoisted(() => vi.fn())

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({ data: null, isPending: false, error: null }),
		signIn: { social },
	},
}))

async function clickGoogleOn(address: string) {
	const router = getRouter()
	router.update({
		...router.options,
		history: createMemoryHistory({ initialEntries: [address] }),
	})
	// Its own container: the devtools in the root route cannot unmount.
	const container = document.body.appendChild(document.createElement('div'))
	render(<RouterProvider router={router} />, { container })
	const page = within(container)

	fireEvent.click(await page.findByRole('button', { name: 'GOOGLE' }))
	return page
}

beforeEach(() => {
	social.mockReset()
	social.mockResolvedValue({ data: { redirect: true }, error: null })
})

it.each([
	['/sign-in', '/callback'],
	['/sign-in?redirect=%2Finvite%2Fabc', '/invite/abc'],
	['/sign-in?redirect=https%3A%2F%2Fevil.example', '/callback'],
	['/sign-in?redirect=%2F.%2F%2Fevil.example', '/callback'],
	['/sign-up?redirect=%2F%2Fevil.example', '/callback'],
])('on %s the provider returns to %s of this app', async (address, path) => {
	await clickGoogleOn(address)

	expect(social).toHaveBeenCalledWith({
		provider: 'google',
		callbackURL: `${window.location.origin}${path}`,
	})
})

it('says so when the provider sign-in cannot start', async () => {
	social.mockResolvedValue({ data: null, error: { status: 404 } })

	const page = await clickGoogleOn('/sign-in')

	expect((await page.findByRole('alert')).textContent).toContain(
		'not available right now'
	)
})

it('says so when the request to start the sign-in fails', async () => {
	social.mockRejectedValue(new TypeError('Failed to fetch'))

	const page = await clickGoogleOn('/sign-up')

	expect((await page.findByRole('alert')).textContent).toContain(
		'not available right now'
	)
})
