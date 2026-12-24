import { fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { comeBackToTheWindow, json, never, stubApi, visit, wait } from './app'

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: 'user-1', name: 'Ada', email: 'ada@example.com' } },
			isPending: false,
			error: null,
		}),
	},
}))

const MEMBERS = 'GET /api/v1/workspaces/workspace-1/members'
const ADD_MEMBER = 'POST /api/v1/workspaces/workspace-1/members'

const grace = {
	id: 'member-2',
	name: 'Grace',
	username: null,
	email: 'grace@example.com',
	role: 'editor',
	joinedAt: '2026-01-01T00:00:00.000Z',
}

const ownerOfATeam = {
	'GET /api/v1/members/me': () => json({ member: { id: 'member-1' } }),
	'GET /api/v1/workspaces/me': () =>
		json({
			workspaces: [
				{ id: 'workspace-1', name: 'Team', role: 'owner', isPersonal: false },
			],
		}),
	'GET /api/v1/workspaces/workspace-1/integrations': () =>
		json({ integrations: [] }),
	[MEMBERS]: () => json({ members: [grace] }),
}

it('says why the members could not be loaded', async () => {
	stubApi({
		...ownerOfATeam,
		[MEMBERS]: () => json({ message: 'Requires ability to read Member' }, 403),
	})

	const page = visit('/settings')

	const alert = await page.findByRole('alert')
	expect(alert.textContent).toBe('Requires ability to read Member')
})

it('keeps the members on the page when a later check of them fails', async () => {
	let checks = 0
	stubApi({
		...ownerOfATeam,
		[MEMBERS]: () =>
			checks++ === 0
				? json({ members: [grace] })
				: json({ message: 'Too many requests' }, 429),
	})

	const page = visit('/settings')
	await page.findByText('Grace')

	// The window loses the focus and gets it back: the list is read again.
	await comeBackToTheWindow()

	expect(checks).toBeGreaterThan(1)
	expect(page.queryByText('Grace')).not.toBeNull()
	expect((await page.findByRole('alert')).textContent).toBe('Too many requests')
})

it('adds a member once when Enter is pressed twice', async () => {
	const count = stubApi({ ...ownerOfATeam, [ADD_MEMBER]: never })

	const page = visit('/settings')
	const email = await page.findByLabelText('Email of the person to invite')
	fireEvent.change(email, { target: { value: 'linus@example.com' } })

	fireEvent.keyDown(email, { key: 'Enter' })
	await page.findByRole('button', { name: 'INVITING...' })
	fireEvent.keyDown(email, { key: 'Enter' })
	await wait(50)

	expect(count(ADD_MEMBER)).toBe(1)
})

it('offers to create a workspace to a member who has none', async () => {
	stubApi({
		...ownerOfATeam,
		'GET /api/v1/workspaces/me': () => json({ workspaces: [] }),
	})

	const page = visit('/settings')

	await page.findByText('You are not in a workspace yet.')
})

it('saves only what the person changed when the workspace changed elsewhere', async () => {
	const LIST = 'GET /api/v1/workspaces/me'
	let team = {
		id: 'workspace-1',
		name: 'Garden',
		description: null as string | null,
		isPublic: true,
		role: 'owner',
		isPersonal: false,
	}
	const sent: unknown[] = []
	const calls = stubApi({
		...ownerOfATeam,
		[LIST]: () => json({ workspaces: [team] }),
		'PATCH /api/v1/workspaces/workspace-1': (_url, init) => {
			const changes = JSON.parse(String(init?.body))
			sent.push(changes)
			team = { ...team, ...changes }
			return json({ workspace: team })
		},
	})

	const page = visit('/settings')
	await page.findByDisplayValue('Garden')
	// Another owner renames the workspace and makes it private.
	team = { ...team, name: 'Orchard', isPublic: false }
	await comeBackToTheWindow()

	// A field the person did not touch shows what the API has now.
	await page.findByDisplayValue('Orchard')
	const save = page.getByRole('button', { name: 'SAVE CHANGES' })
	expect(save).toHaveProperty('disabled', true)

	fireEvent.change(page.getByLabelText('Description'), {
		target: { value: 'About plants' },
	})
	const listReads = calls(LIST)
	fireEvent.click(save)

	await waitFor(() => expect(sent).toEqual([{ description: 'About plants' }]))

	// After a save nothing is waiting, so every field follows the API again.
	// The page reads the list once more after the save: let that finish first.
	await waitFor(() => expect(calls(LIST)).toBeGreaterThan(listReads))
	await wait(50)
	team = { ...team, description: 'About trees' }
	await comeBackToTheWindow()

	await page.findByDisplayValue('About trees')
})
