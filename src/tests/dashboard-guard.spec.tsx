import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { render, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { getRouter } from '#/router'

vi.mock('#/lib/auth-client', () => ({
	authClient: { useSession: () => ({ data: null, isPending: false }) },
}))

async function visitSignedOut(address: string) {
	// The app's own router, so its search parsing is part of the test.
	const router = getRouter()
	router.update({
		...router.options,
		history: createMemoryHistory({ initialEntries: [address] }),
	})
	render(<RouterProvider router={router} />)

	await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'))
	// The guard must not run again once the location is the sign-in page.
	await new Promise(resolve => setTimeout(resolve, 50))
	return router.state.location.search
}

it('sends a signed-out visitor to sign-in and remembers the page they asked for', async () => {
	expect(await visitSignedOut('/settings')).toEqual({ redirect: '/settings' })
})

it('remembers the search of the page too', async () => {
	expect(await visitSignedOut('/links?q=react')).toEqual({
		redirect: '/links?q=react',
	})
})
