import { act, fireEvent } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { json, stubApi, visit } from './app'

const linkSocial = vi.hoisted(() => vi.fn())

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: 'user-1', name: 'Ada', email: 'ada@example.com' } },
			isPending: false,
			error: null,
		}),
		linkSocial,
	},
}))

const signedIn = {
	'GET /api/v1/members/me': () => json({ member: { id: 'member-1' } }),
	'GET /api/v1/members/me/identities': () => json({ identities: [] }),
	'GET /api/v1/workspaces/me': () =>
		json({ workspaces: [{ id: 'workspace-1', name: 'Home', role: 'owner' }] }),
}

it('explains a connection that the API refused to finish', async () => {
	stubApi(signedIn)

	// The page is up before the error arrives, as in the browser: there the
	// session check comes first, so the toasts are listening by then.
	const page = visit('/account')
	await page.findByRole('button', { name: 'CONNECT' })
	await act(() =>
		page.router.navigate({
			to: '/account',
			search: { error: 'link_session_mismatch' },
		})
	)

	await page.findByText(
		/not finished in the browser and session that started it/
	)
})

it('says so when the Discord connection cannot start', async () => {
	stubApi(signedIn)
	linkSocial.mockRejectedValue(new TypeError('Failed to fetch'))

	const page = visit('/account')
	fireEvent.click(await page.findByRole('button', { name: 'CONNECT' }))

	await page.findByText('Discord sign-in is not available right now.')
	expect(linkSocial).toHaveBeenCalledWith({
		provider: 'discord',
		callbackURL: `${window.location.origin}/account?discord_success=true`,
		errorCallbackURL: `${window.location.origin}/account`,
	})
})
