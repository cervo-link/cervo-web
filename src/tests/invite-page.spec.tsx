import { focusManager } from '@tanstack/react-query'
import { fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { getGetInvitesTokenQueryKey } from '#/api/invites/invites'
import { queryClient } from '#/integrations/tanstack-query/root-provider'
import { json, stubApi, visit, wait } from './app'

const signedIn = {
	data: { user: { id: 'user-1', name: 'Ada', email: 'ada@example.com' } },
	isPending: false,
	error: null as { status: number } | null,
}

const session = vi.hoisted(() => ({ current: {} as unknown }))

vi.mock('#/lib/auth-client', () => ({
	authClient: { useSession: () => session.current },
}))

beforeEach(() => {
	session.current = signedIn
})

const INVITE = 'GET /api/v1/invites/abc'
const ACCEPT = 'POST /api/v1/invites/abc/accept'

const invite = {
	workspaceName: 'Design team',
	inviterName: 'Grace',
	role: 'editor',
	expiresAt: '2099-01-01T00:00:00.000Z',
	expired: false,
}

const openInvite = () => json(invite)

const visitInvite = () => visit('/invite/abc')

it('joins the workspace only when the person accepts', async () => {
	const count = stubApi({
		[INVITE]: openInvite,
		[ACCEPT]: () => json({ role: 'editor' }),
		// Joining opens the links page, which asks who the member is.
		'GET /api/v1/members/me': () => json({ member: { id: 'member-1' } }),
		'GET /api/v1/workspaces/me': () =>
			json({
				workspaces: [
					{ id: 'workspace-1', name: 'Design team', role: 'editor' },
				],
			}),
	})

	const page = visitInvite()
	const accept = await page.findByRole('button', { name: 'ACCEPT INVITE' })
	expect(page.getByText('Design team')).toBeTruthy()
	// Opening the link is not a decision to join.
	await wait(100)
	expect(count(ACCEPT)).toBe(0)

	fireEvent.click(accept)

	await waitFor(() =>
		expect(page.router.state.location.pathname).toBe('/links')
	)
	expect(count(ACCEPT)).toBe(1)
})

it('says the invite does not exist when the API answers 404', async () => {
	stubApi({ [INVITE]: () => json({ message: 'Invite not found' }, 404) })

	const page = visitInvite()

	await page.findByText('INVITE NOT FOUND')
})

it('does not call a failed request a missing invite', async () => {
	stubApi({
		[INVITE]: () =>
			json({ message: 'Rate limit exceeded, retry in 1 minute' }, 429),
	})

	const page = visitInvite()

	const alert = await page.findByRole('alert')
	expect(alert.textContent).toBe('Rate limit exceeded, retry in 1 minute')
	expect(page.queryByText('INVITE NOT FOUND')).toBeNull()
})

it('keeps the invite on the page when a later check of it fails', async () => {
	let checks = 0
	stubApi({
		[INVITE]: () =>
			checks++ === 0
				? openInvite()
				: json({ message: 'Rate limit exceeded, retry in 1 minute' }, 429),
	})

	const page = visitInvite()
	await page.findByText('Design team')

	// The window loses the focus and gets it back: the invite is read again.
	focusManager.setFocused(false)
	focusManager.setFocused(true)
	await wait(100)
	focusManager.setFocused(undefined)

	// The check has failed, not only started.
	await waitFor(() =>
		expect(
			queryClient.getQueryState(getGetInvitesTokenQueryKey('abc'))?.status
		).toBe('error')
	)
	expect(page.queryByText('Design team')).not.toBeNull()
	expect(page.queryByText('COULD NOT LOAD THE INVITE')).toBeNull()
})

it('shows that the invite has expired when that is why joining failed', async () => {
	let checks = 0
	stubApi({
		[INVITE]: () => json({ ...invite, expired: checks++ > 0 }),
		[ACCEPT]: () => json({ message: 'Invite has expired' }, 400),
	})

	const page = visitInvite()
	fireEvent.click(await page.findByRole('button', { name: 'ACCEPT INVITE' }))

	await page.findByText('This invite has expired or has already been used.')
	expect(page.queryByRole('button', { name: 'ACCEPT INVITE' })).toBeNull()
})

it('says so when it could not check whether the person is signed in', async () => {
	session.current = { data: null, isPending: false, error: { status: 503 } }
	stubApi({ [INVITE]: openInvite })

	const page = visitInvite()

	const alert = await page.findByRole('alert')
	expect(alert.textContent).toContain(
		'Could not check whether you are signed in'
	)
})
