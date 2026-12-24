import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { fireEvent, render, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { getRouter } from '#/router'

type SessionState = {
	data: null
	isPending: boolean
	error: { status: number } | null
	refetch: () => void
}

const session = vi.hoisted(() => ({ current: {} as SessionState }))

vi.mock('#/lib/auth-client', () => ({
	authClient: { useSession: () => session.current },
}))

function visit(address: string, state: Partial<SessionState> = {}) {
	session.current = {
		data: null,
		isPending: false,
		error: null,
		refetch: vi.fn(),
		...state,
	}
	// The app's own router, so its search parsing is part of the test.
	const router = getRouter()
	router.update({
		...router.options,
		history: createMemoryHistory({ initialEntries: [address] }),
	})
	// Each visit gets its own container: the devtools in the root route
	// cannot be unmounted, so earlier pages stay in the document.
	const container = document.body.appendChild(document.createElement('div'))
	render(<RouterProvider router={router} />, { container })
	return { router, ...within(container) }
}

async function visitSignedOut(address: string) {
	const { router } = visit(address)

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

it('waits on the page while the session is still being checked', async () => {
	const { router, findByText } = visit('/settings', { isPending: true })

	await findByText('Loading...')
	await new Promise(resolve => setTimeout(resolve, 50))
	expect(router.state.location.pathname).toBe('/settings')
})

it('keeps the page and offers a retry when the session check fails', async () => {
	const refetch = vi.fn()
	const { router, findByRole } = visit('/settings', {
		error: { status: 503 },
		refetch,
	})

	const alert = await findByRole('alert')
	expect(alert.textContent).toContain('Could not check your session')
	await new Promise(resolve => setTimeout(resolve, 50))
	expect(router.state.location.pathname).toBe('/settings')

	fireEvent.click(await findByRole('button', { name: 'TRY AGAIN' }))
	expect(refetch).toHaveBeenCalledOnce()
})
