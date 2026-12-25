import { fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { json, stubApi, visit } from './app'

const { signOut, loadPage } = vi.hoisted(() => ({
	signOut: vi.fn(),
	loadPage: vi.fn(),
}))

vi.mock('#/lib/load-page', () => ({ loadPage }))

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: 'user-1', name: 'Ada', email: 'ada@example.com' } },
			isPending: false,
			error: null,
		}),
		signOut,
	},
}))

beforeEach(() => {
	signOut.mockReset()
	loadPage.mockReset()
})

// The cached data of this person must not be there for the next one, so the
// app is loaded again. A request that fails is no reason to keep it.
it.each([
	['works', () => Promise.resolve({ data: { success: true }, error: null })],
	['fails', () => Promise.reject(new TypeError('Failed to fetch'))],
])('loads the sign-in page in full when the sign-out %s', async (_outcome, answer) => {
	signOut.mockImplementation(answer)
	stubApi({
		'GET /api/v1/members/me': () => json({ member: { id: 'member-1' } }),
		'GET /api/v1/workspaces/me': () =>
			json({
				workspaces: [{ id: 'workspace-1', name: 'Team', role: 'owner' }],
			}),
	})
	const page = visit('/help')

	fireEvent.click(await page.findByRole('button', { name: 'Sign out' }))

	await waitFor(() => expect(loadPage.mock.calls).toEqual([['/sign-in']]))
	expect(signOut).toHaveBeenCalledTimes(1)
})
