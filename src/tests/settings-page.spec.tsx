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

const LIST = 'GET /api/v1/workspaces/me'
const SAVE = 'PATCH /api/v1/workspaces/workspace-1'

/** The API of a workspace the member owns. A save changes what it has. */
function aTeam(start: { description?: string; isPublic?: boolean } = {}) {
	const api = {
		team: {
			id: 'workspace-1',
			name: 'Garden',
			description: null as string | null,
			isPublic: false,
			role: 'owner',
			isPersonal: false,
			...start,
		},
		sent: [] as unknown[],
		routes: {} as Parameters<typeof stubApi>[0],
	}
	api.routes = {
		...ownerOfATeam,
		[LIST]: () => json({ workspaces: [api.team] }),
		[SAVE]: (_url, init) => {
			const changes = JSON.parse(String(init?.body))
			api.sent.push(changes)
			api.team = { ...api.team, ...changes }
			// As the API answers: the workspace without the member's role in it.
			return json({ workspace: { ...api.team, role: undefined } })
		},
	}
	return api
}

/** Holds the answer of a call until the test lets it go. */
function hold(routes: Parameters<typeof stubApi>[0], call: string) {
	let release = () => {}
	const gate = new Promise<void>(resolve => {
		release = resolve
	})
	const answer = routes[call]
	routes[call] = async (url, init) => {
		await gate
		return answer(url, init)
	}
	return release
}

/** The requests the settings page makes for a second workspace. */
const second = {
	'GET /api/v1/workspaces/workspace-2/integrations': () =>
		json({ integrations: [] }),
	'GET /api/v1/workspaces/workspace-2/members': () => json({ members: [] }),
}

it('saves only what the person changed when the workspace changed elsewhere', async () => {
	const api = aTeam({ isPublic: true })
	const calls = stubApi(api.routes)

	const page = visit('/settings')
	await page.findByDisplayValue('Garden')
	// Another owner renames the workspace and makes it private.
	api.team = { ...api.team, name: 'Orchard', isPublic: false }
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

	await waitFor(() =>
		expect(api.sent).toEqual([{ description: 'About plants' }])
	)

	// After a save nothing is waiting, so every field follows the API again.
	// The page reads the list once more after the save: let that finish first.
	await waitFor(() => expect(calls(LIST)).toBeGreaterThan(listReads))
	await wait(50)
	api.team = { ...api.team, description: 'About trees' }
	await comeBackToTheWindow()

	await page.findByDisplayValue('About trees')
})

it('saves a visibility the person changed, and nothing when they changed it back', async () => {
	const api = aTeam()
	stubApi(api.routes)
	const page = visit('/settings')
	const save = await page.findByRole('button', { name: 'SAVE CHANGES' })

	fireEvent.click(page.getByRole('button', { name: 'PRIVATE' }))
	fireEvent.click(page.getByRole('button', { name: 'PUBLIC' }))
	expect(save).toHaveProperty('disabled', true)

	fireEvent.click(page.getByRole('button', { name: 'PRIVATE' }))
	fireEvent.click(save)

	await waitFor(() => expect(api.sent).toEqual([{ isPublic: true }]))
})

it('follows the API in a field the person changed and put back', async () => {
	const api = aTeam({ isPublic: true })
	stubApi(api.routes)
	const page = visit('/settings')

	fireEvent.click(await page.findByRole('button', { name: 'PUBLIC' }))
	fireEvent.click(page.getByRole('button', { name: 'PRIVATE' }))
	// A space at the end is not a change: a save would not send it.
	fireEvent.change(page.getByDisplayValue('Garden'), {
		target: { value: 'Garden ' },
	})
	const save = page.getByRole('button', { name: 'SAVE CHANGES' })
	expect(save).toHaveProperty('disabled', true)
	// Another owner renames the workspace and makes it private.
	api.team = { ...api.team, name: 'Orchard', isPublic: false }
	await comeBackToTheWindow()

	await page.findByDisplayValue('Orchard')
	expect(page.queryByRole('button', { name: 'PRIVATE' })).not.toBeNull()
	expect(save).toHaveProperty('disabled', true)

	fireEvent.change(page.getByLabelText('Description'), {
		target: { value: 'About plants' },
	})
	fireEvent.click(save)

	await waitFor(() =>
		expect(api.sent).toEqual([{ description: 'About plants' }])
	)
})

it('keeps a change the person has not saved when the field changes elsewhere', async () => {
	const api = aTeam()
	stubApi(api.routes)
	const page = visit('/settings')

	fireEvent.change(await page.findByDisplayValue('Garden'), {
		target: { value: 'Meadow' },
	})
	// Another owner renames the workspace. The last save wins.
	api.team = { ...api.team, name: 'Orchard' }
	await comeBackToTheWindow()
	await page.findByRole('button', { name: 'Orchard' })

	expect(page.queryByDisplayValue('Meadow')).not.toBeNull()
	fireEvent.click(page.getByRole('button', { name: 'SAVE CHANGES' }))

	await waitFor(() => expect(api.sent).toEqual([{ name: 'Meadow' }]))
})

it('sends a name without the spaces around it and an emptied description as none', async () => {
	const api = aTeam({ description: 'About plants' })
	stubApi(api.routes)
	const page = visit('/settings')

	fireEvent.change(await page.findByDisplayValue('Garden'), {
		target: { value: ' Orchard ' },
	})
	fireEvent.change(page.getByLabelText('Description'), {
		target: { value: '  ' },
	})
	fireEvent.click(page.getByRole('button', { name: 'SAVE CHANGES' }))

	await waitFor(() =>
		expect(api.sent).toEqual([{ name: 'Orchard', description: null }])
	)
})

it('lets nothing in the form change while a save is on its way', async () => {
	const api = aTeam()
	const answerSave = hold(api.routes, SAVE)
	stubApi(api.routes)
	const page = visit('/settings')

	const name = await page.findByDisplayValue('Garden')
	fireEvent.change(name, { target: { value: 'Orchard' } })
	fireEvent.click(page.getByRole('button', { name: 'SAVE CHANGES' }))
	await page.findByRole('button', { name: 'SAVING...' })

	// A change made now would be compared with a value that is about to change.
	const description = page.getByLabelText('Description')
	const visibility = page.getByRole('button', { name: 'PRIVATE' })
	expect(name).toHaveProperty('disabled', true)
	expect(description).toHaveProperty('disabled', true)
	expect(visibility).toHaveProperty('disabled', true)
	answerSave()

	await page.findByRole('button', { name: 'SAVE CHANGES' })
	expect(name).toHaveProperty('disabled', false)
	expect(description).toHaveProperty('disabled', false)
	expect(visibility).toHaveProperty('disabled', false)
	expect(page.queryByDisplayValue('Orchard')).not.toBeNull()
})

it('stays on the workspace the person chose while a save of another was on its way', async () => {
	const api = aTeam()
	const shed = { ...api.team, id: 'workspace-2', name: 'Shed' }
	const routes = {
		...api.routes,
		...second,
		[LIST]: () => json({ workspaces: [api.team, shed] }),
	}
	const answerSave = hold(routes, SAVE)
	const calls = stubApi(routes)
	const page = visit('/settings')

	fireEvent.change(await page.findByDisplayValue('Garden'), {
		target: { value: 'Orchard' },
	})
	fireEvent.click(page.getByRole('button', { name: 'SAVE CHANGES' }))
	await page.findByRole('button', { name: 'SAVING...' })
	fireEvent.click(page.getByRole('button', { name: 'Garden' }))
	fireEvent.click(page.getByRole('button', { name: 'Shed' }))
	await page.findByDisplayValue('Shed')
	const listReads = calls(LIST)
	answerSave()

	// The save is done when the page has read the list again.
	await waitFor(() => expect(calls(LIST)).toBeGreaterThan(listReads))
	await wait(50)
	expect(api.sent).toEqual([{ name: 'Orchard' }])
	expect(page.queryByDisplayValue('Shed')).not.toBeNull()
})

const tooMany = () => json({ message: 'Too many requests' }, 429)

it('shows what was saved and compares with it when the list cannot be read again', async () => {
	const api = aTeam()
	const shed = { ...api.team, id: 'workspace-2', name: 'Shed' }
	let listFails = false
	stubApi({
		...api.routes,
		...second,
		[LIST]: () =>
			listFails ? tooMany() : json({ workspaces: [api.team, shed] }),
	})
	const page = visit('/settings')

	fireEvent.change(await page.findByDisplayValue('Garden'), {
		target: { value: 'Orchard' },
	})
	fireEvent.click(page.getByRole('button', { name: 'PRIVATE' }))
	listFails = true
	fireEvent.click(page.getByRole('button', { name: 'SAVE CHANGES' }))

	// The sidebar has the saved name, and nothing waits in the form.
	await page.findByRole('button', { name: 'Orchard' })
	const save = await page.findByRole('button', { name: 'SAVE CHANGES' })
	expect(save).toHaveProperty('disabled', true)
	expect(page.queryByDisplayValue('Orchard')).not.toBeNull()

	// The API has the workspace public now, so private again is a change.
	fireEvent.click(page.getByRole('button', { name: 'PUBLIC' }))
	fireEvent.click(save)
	await waitFor(() =>
		expect(api.sent).toEqual([
			{ name: 'Orchard', isPublic: true },
			{ isPublic: false },
		])
	)

	// The other workspace is as it was.
	fireEvent.click(page.getByRole('button', { name: 'Orchard' }))
	expect(page.queryByRole('button', { name: 'Shed' })).not.toBeNull()
})

it('follows a change made elsewhere between a save and the next read of the list', async () => {
	const api = aTeam()
	const save = api.routes[SAVE]
	stubApi({
		...api.routes,
		[SAVE]: (url, init) => {
			const answer = save(url, init)
			// Another owner changes the workspace before the page reads the list.
			if (api.sent.length === 1)
				api.team = {
					...api.team,
					name: 'Meadow',
					description: 'About trees',
					isPublic: false,
				}
			return answer
		},
	})
	const page = visit('/settings')

	fireEvent.change(await page.findByDisplayValue('Garden'), {
		target: { value: 'Orchard' },
	})
	fireEvent.change(page.getByLabelText('Description'), {
		target: { value: 'About plants' },
	})
	fireEvent.click(page.getByRole('button', { name: 'PRIVATE' }))
	fireEvent.click(page.getByRole('button', { name: 'SAVE CHANGES' }))

	// What was saved is no change of the person any more: every field follows.
	await page.findByDisplayValue('Meadow')
	await page.findByDisplayValue('About trees')
	await page.findByRole('button', { name: 'PRIVATE' })
	const button = await page.findByRole('button', { name: 'SAVE CHANGES' })
	expect(button).toHaveProperty('disabled', true)

	fireEvent.change(page.getByLabelText('Description'), {
		target: { value: 'About bees' },
	})
	fireEvent.click(button)
	await waitFor(() =>
		expect(api.sent).toEqual([
			{ name: 'Orchard', description: 'About plants', isPublic: true },
			{ description: 'About bees' },
		])
	)
})

it('does not take the spaces the API has around a name for a change', async () => {
	const api = aTeam()
	api.team = { ...api.team, name: ' Garden' }
	stubApi(api.routes)
	const page = visit('/settings')

	const name = await page.findByDisplayValue('Garden')
	const save = page.getByRole('button', { name: 'SAVE CHANGES' })
	expect(save).toHaveProperty('disabled', true)

	// The name typed without the space is sent the same, so it is no change:
	// the field follows a rename made elsewhere.
	fireEvent.change(name, { target: { value: 'Garden' } })
	expect(save).toHaveProperty('disabled', true)
	api.team = { ...api.team, name: 'Meadow' }
	await comeBackToTheWindow()
	await page.findByDisplayValue('Meadow')

	fireEvent.change(page.getByLabelText('Description'), {
		target: { value: 'About plants' },
	})
	fireEvent.click(save)
	await waitFor(() =>
		expect(api.sent).toEqual([{ description: 'About plants' }])
	)
})

const DELETE = 'DELETE /api/v1/workspaces/workspace-1'

/** The API of three workspaces. A delete takes the first one away. */
function threeWorkspaces() {
	const api = aTeam()
	const shed = { ...api.team, id: 'workspace-2', name: 'Shed' }
	const barn = { ...api.team, id: 'workspace-3', name: 'Barn' }
	let rest = [api.team, shed, barn]
	return {
		...api.routes,
		...second,
		'GET /api/v1/workspaces/workspace-3/integrations': () =>
			json({ integrations: [] }),
		'GET /api/v1/workspaces/workspace-3/members': () => json({ members: [] }),
		[LIST]: () => json({ workspaces: rest }),
		[DELETE]: () => {
			rest = [shed, barn]
			return new Response(null, { status: 204 })
		},
	}
}

it('asks before it deletes a workspace, then opens the first of the rest', async () => {
	const calls = stubApi(threeWorkspaces())
	const confirm = vi.fn(() => false)
	vi.stubGlobal('confirm', confirm)
	const page = visit('/settings')

	fireEvent.click(await page.findByRole('button', { name: 'DELETE WORKSPACE' }))
	expect(confirm).toHaveBeenCalledWith(
		'Delete "Garden"? This cannot be undone.'
	)
	await wait(50)
	expect(calls(DELETE)).toBe(0)

	confirm.mockReturnValue(true)
	fireEvent.click(page.getByRole('button', { name: 'DELETE WORKSPACE' }))

	await page.findByDisplayValue('Shed')
	expect(calls(DELETE)).toBe(1)
})

it('stays on the workspace the person chose while a delete of another was on its way', async () => {
	const routes = threeWorkspaces()
	const answerDelete = hold(routes, DELETE)
	const calls = stubApi(routes)
	vi.stubGlobal('confirm', () => true)
	const page = visit('/settings')

	fireEvent.click(await page.findByRole('button', { name: 'DELETE WORKSPACE' }))
	await page.findByRole('button', { name: 'DELETING...' })
	fireEvent.click(page.getByRole('button', { name: 'Garden' }))
	fireEvent.click(page.getByRole('button', { name: 'Barn' }))
	await page.findByDisplayValue('Barn')
	const listReads = calls(LIST)
	answerDelete()

	// The delete is done when the page has read the list again.
	await waitFor(() => expect(calls(LIST)).toBeGreaterThan(listReads))
	await wait(50)
	expect(page.queryByDisplayValue('Barn')).not.toBeNull()
})

it('leaves a deleted workspace also when the list cannot be read again', async () => {
	const routes = threeWorkspaces()
	const list = routes[LIST]
	let listFails = false
	stubApi({
		...routes,
		[LIST]: () => (listFails ? tooMany() : list()),
	})
	vi.stubGlobal('confirm', () => true)
	const page = visit('/settings')

	const remove = await page.findByRole('button', { name: 'DELETE WORKSPACE' })
	listFails = true
	fireEvent.click(remove)

	// The first of the rest opens, and the deleted one is offered no more.
	await page.findByDisplayValue('Shed')
	fireEvent.click(page.getByRole('button', { name: 'Shed' }))
	expect(page.queryByRole('button', { name: 'Barn' })).not.toBeNull()
	expect(page.queryByRole('button', { name: 'Garden' })).toBeNull()
})
