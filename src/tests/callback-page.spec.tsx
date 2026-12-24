import { waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { json, stubApi, visit } from './app'

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: 'user-1', name: 'Ada', email: 'ada@example.com' } },
			isPending: false,
			error: null,
		}),
	},
}))

const SYNC = 'POST /api/v1/members/sync'

const signedIn = {
	[SYNC]: () => json({ member: { id: 'member-1' } }),
	'GET /api/v1/members/me': () => json({ member: { id: 'member-1' } }),
	'GET /api/v1/workspaces/me': () =>
		json({ workspaces: [{ id: 'workspace-1', name: 'Team', role: 'owner' }] }),
}

it.each([
	['/callback?redirect=%2Fhelp', '/help'],
	['/callback', '/links'],
	['/callback?redirect=%2F%2Fevil.example%2Fhelp', '/links'],
])('on %s it makes sure the member exists, then opens %s', async (address, next) => {
	const calls = stubApi(signedIn)

	const page = visit(address)

	await waitFor(() => expect(page.router.state.location.pathname).toBe(next))
	expect(calls(SYNC)).toBe(1)
})

// The page asked for says what is wrong, if anything is.
it('opens the page also when the member could not be checked', async () => {
	stubApi({ ...signedIn, [SYNC]: () => json({ message: 'Down' }, 503) })

	const page = visit('/callback?redirect=%2Fhelp')

	await waitFor(() => expect(page.router.state.location.pathname).toBe('/help'))
})
