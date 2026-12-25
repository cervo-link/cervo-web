import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { getGetBookmarksQueryKey } from '#/api/bookmarks/bookmarks'
import { getGetMembersMeQueryKey } from '#/api/members/members'
import { getGetWorkspacesMeQueryKey } from '#/api/workspaces/workspaces'
import { queryClient } from '#/integrations/tanstack-query/root-provider'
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

const signedIn = {
	'GET /api/v1/members/me': () => json({ member: { id: 'member-1' } }),
	'GET /api/v1/workspaces/me': () =>
		json({ workspaces: [{ id: 'workspace-1', name: 'Home', role: 'owner' }] }),
}

const reactReference = {
	id: 'bookmark-1',
	memberId: 'member-1',
	url: 'https://react.dev',
	title: 'React reference',
	description: 'The React documentation',
	tags: ['react'],
	createdAt: '2026-01-01T00:00:00.000Z',
}

const vueGuide = {
	...reactReference,
	id: 'bookmark-2',
	url: 'https://vuejs.org',
	title: 'Vue guide',
}

type Page = ReturnType<typeof visit>

function typeSearch(page: Page, text: string) {
	fireEvent.change(page.getByLabelText('Search your links'), {
		target: { value: text },
	})
}

it('shows why a search failed instead of "no matches"', async () => {
	stubApi({
		...signedIn,
		'GET /api/v1/bookmarks': () =>
			json({ message: 'You are not a member of this workspace' }, 403),
	})

	const page = visit('/links?q=react')

	const alert = await page.findByRole('alert', undefined, { timeout: 3000 })
	expect(alert.textContent).toBe('You are not a member of this workspace')
	expect(page.queryByText('No Matches Found')).toBeNull()
	expect(page.queryByText('0 results found')).toBeNull()
})

it('keeps saying "searching" until it knows who is searching', async () => {
	stubApi({ ...signedIn, 'GET /api/v1/members/me': never })

	const page = visit('/links?q=react')

	await page.findByText('Searching...')
	// Longer than the delay before a typed text becomes a request.
	await wait(500)
	expect(page.queryByText('No Matches Found')).toBeNull()
	expect(page.queryByText('Searching...')).not.toBeNull()
})

it('does not search again when the window gets the focus or the connection back', async () => {
	const count = stubApi({
		...signedIn,
		'GET /api/v1/bookmarks': () => json([reactReference]),
	})

	const page = visit('/links?q=react')
	// The result is on the page, so the search has run and has finished.
	await page.findByText('React reference', undefined, { timeout: 3000 })
	// As if the answer were more than a minute old: only an old answer is
	// one that the focus or the connection would fetch again.
	await queryClient.invalidateQueries({
		queryKey: ['/api/v1/bookmarks'],
		refetchType: 'none',
	})

	await comeBackToTheWindow()
	onlineManager.setOnline(false)
	onlineManager.setOnline(true)
	await wait(100)

	expect(count('GET /api/v1/bookmarks')).toBe(1)
})

it('does not search again for a text it searched a moment ago', async () => {
	const count = stubApi({
		...signedIn,
		'GET /api/v1/bookmarks': url =>
			json([
				url.searchParams.get('text') === 'vue' ? vueGuide : reactReference,
			]),
	})

	const page = visit('/links?q=react')
	await page.findByText('React reference', undefined, { timeout: 3000 })
	typeSearch(page, 'vue')
	await page.findByText('Vue guide', undefined, { timeout: 3000 })
	typeSearch(page, 'react')
	// The answer for "react" is on the page again, so the text was searched.
	await page.findByText('React reference', undefined, { timeout: 3000 })

	expect(count('GET /api/v1/bookmarks')).toBe(2)
})

it('searches again for a text after a link was saved', async () => {
	let saved = false
	stubApi({
		...signedIn,
		'GET /api/v1/bookmarks': url =>
			json(
				saved && url.searchParams.get('text') === 'react'
					? [reactReference]
					: []
			),
		'POST /api/v1/bookmarks': () => {
			saved = true
			return json({ id: 'bookmark-1' }, 201)
		},
	})

	const page = visit('/links?q=react')
	await page.findByText('No Matches Found', undefined, { timeout: 3000 })
	const input = page.getByLabelText('URL to save')
	fireEvent.change(input, { target: { value: 'https://react.dev' } })
	fireEvent.keyDown(input, { key: 'Enter' })
	await waitFor(() => expect(input).toHaveProperty('value', ''))
	typeSearch(page, 'vue')
	await waitFor(() =>
		expect(page.router.state.location.search).toEqual({ q: 'vue' })
	)
	await page.findByText('No Matches Found', undefined, { timeout: 3000 })
	typeSearch(page, 'react')

	await page.findByText('React reference', undefined, { timeout: 3000 })
})

it('searches again after a save also when the person left the page in between', async () => {
	let saved = false
	stubApi({
		...signedIn,
		'GET /api/v1/bookmarks': () => json(saved ? [reactReference] : []),
		'POST /api/v1/bookmarks': () => {
			saved = true
			return json({ id: 'bookmark-1' }, 201)
		},
	})

	const page = visit('/links?q=react')
	await page.findByText('No Matches Found', undefined, { timeout: 3000 })
	const input = page.getByLabelText('URL to save')
	fireEvent.change(input, { target: { value: 'https://react.dev' } })
	fireEvent.keyDown(input, { key: 'Enter' })
	await waitFor(() => expect(input).toHaveProperty('value', ''))
	await act(() => page.router.navigate({ to: '/help' }))
	await page.findByRole('heading', { name: 'Help' })
	await act(() =>
		page.router.navigate({ to: '/links', search: { q: 'react' } })
	)

	await page.findByText('React reference', undefined, { timeout: 3000 })
})

it('searches again after a save that was answered when the person had left the page', async () => {
	let saved = false
	let answerSave = (_: Response) => {}
	stubApi({
		...signedIn,
		'GET /api/v1/bookmarks': () => json(saved ? [reactReference] : []),
		'POST /api/v1/bookmarks': () =>
			new Promise<Response>(resolve => {
				answerSave = resolve
			}),
	})

	const page = visit('/links?q=react')
	await page.findByText('No Matches Found', undefined, { timeout: 3000 })
	const input = page.getByLabelText('URL to save')
	fireEvent.change(input, { target: { value: 'https://react.dev' } })
	fireEvent.keyDown(input, { key: 'Enter' })
	await act(() => page.router.navigate({ to: '/help' }))
	await page.findByRole('heading', { name: 'Help' })
	saved = true
	answerSave(json({ id: 'bookmark-1' }, 201))
	// The person learns of the save on the page they are on.
	await page.findByText('Link saved!')
	await act(() =>
		page.router.navigate({ to: '/links', search: { q: 'react' } })
	)

	await page.findByText('React reference', undefined, { timeout: 3000 })
})

it('says that a save failed also when the person had left the page', async () => {
	let answerSave = (_: Response) => {}
	stubApi({
		...signedIn,
		'POST /api/v1/bookmarks': () =>
			new Promise<Response>(resolve => {
				answerSave = resolve
			}),
	})

	const page = visit('/links')
	const input = await page.findByLabelText('URL to save')
	fireEvent.change(input, { target: { value: 'https://example.com/a' } })
	await waitFor(() =>
		expect(page.getByRole('button', { name: 'Save' })).toHaveProperty(
			'disabled',
			false
		)
	)
	fireEvent.keyDown(input, { key: 'Enter' })
	await page.findByRole('button', { name: 'Saving...' })
	await act(() => page.router.navigate({ to: '/help' }))
	await page.findByRole('heading', { name: 'Help' })
	answerSave(json({ message: 'You are not a member of this workspace' }, 403))

	await page.findByText('You are not a member of this workspace')
})

it('keeps the results and stays quiet when a later check of the member fails', async () => {
	let memberChecks = 0
	stubApi({
		...signedIn,
		'GET /api/v1/members/me': () =>
			memberChecks++ === 0
				? json({ member: { id: 'member-1' } })
				: json({ message: 'Too many requests' }, 429),
		'GET /api/v1/bookmarks': () => json([reactReference]),
	})

	const page = visit('/links?q=react')
	await page.findByText('React reference', undefined, { timeout: 3000 })

	await comeBackToTheWindow()

	// The check has failed, not only started.
	await waitFor(() =>
		expect(queryClient.getQueryState(getGetMembersMeQueryKey())?.status).toBe(
			'error'
		)
	)
	expect(page.queryByRole('alert')).toBeNull()
	expect(page.queryByText('React reference')).not.toBeNull()
})

it('keeps the results when a later check of the workspaces fails', async () => {
	let workspaceChecks = 0
	stubApi({
		...signedIn,
		'GET /api/v1/workspaces/me': () =>
			workspaceChecks++ === 0
				? signedIn['GET /api/v1/workspaces/me']()
				: json({ message: 'Too many requests' }, 429),
		'GET /api/v1/bookmarks': () => json([reactReference]),
	})

	const page = visit('/links?q=react')
	await page.findByText('React reference', undefined, { timeout: 3000 })

	await comeBackToTheWindow()

	await waitFor(() =>
		expect(
			queryClient.getQueryState(getGetWorkspacesMeQueryKey())?.status
		).toBe('error')
	)
	expect(page.queryByRole('alert')).toBeNull()
	expect(page.queryByText('React reference')).not.toBeNull()
})

it('says why the workspaces could not be loaded instead of searching for ever', async () => {
	stubApi({
		...signedIn,
		'GET /api/v1/workspaces/me': () =>
			json({ message: 'You cannot list workspaces' }, 403),
	})

	const page = visit('/links?q=react')

	const alert = await page.findByRole('alert')
	expect(alert.textContent).toBe('You cannot list workspaces')
	expect(page.queryByText('Searching...')).toBeNull()
})

it('offers to create a workspace to a member who has none', async () => {
	stubApi({
		...signedIn,
		'GET /api/v1/workspaces/me': () => json({ workspaces: [] }),
	})

	const page = visit('/links?q=react')

	await page.findByText('You are not in a workspace yet.')
	expect(page.queryByText('Searching...')).toBeNull()
	const [create] = page.getAllByRole('link', { name: /create a workspace/i })
	expect(create.getAttribute('href')).toBe('/workspace')
})

it('gives one reason when neither the member nor the workspaces can be loaded', async () => {
	const refused = () => json({ message: 'Valid session is required.' }, 401)
	stubApi({
		'GET /api/v1/members/me': refused,
		'GET /api/v1/workspaces/me': refused,
	})

	const page = visit('/links?q=react')

	await waitFor(() => {
		for (const key of [getGetMembersMeQueryKey(), getGetWorkspacesMeQueryKey()])
			expect(queryClient.getQueryState(key)?.status).toBe('error')
	})
	expect(page.getAllByRole('alert')).toHaveLength(1)
})

it('forgets the workspace when the member is in none any more', async () => {
	let workspaces = [{ id: 'workspace-1', name: 'Garden', role: 'owner' }]
	stubApi({
		...signedIn,
		'GET /api/v1/workspaces/me': () => json({ workspaces }),
	})

	const page = visit('/links')
	await page.findByText('Garden')
	workspaces = []
	await comeBackToTheWindow()

	await page.findByText('You are not in a workspace yet.')
	expect(page.queryByText('Garden')).toBeNull()
})

it('moves to another workspace when the member left the active one', async () => {
	let workspaces = [
		{ id: 'workspace-1', name: 'Garden', role: 'owner' },
		{ id: 'workspace-2', name: 'Shed', role: 'viewer' },
	]
	stubApi({
		...signedIn,
		'GET /api/v1/workspaces/me': () => json({ workspaces }),
	})

	const page = visit('/links')
	await page.findByText('Garden')
	workspaces = workspaces.slice(1)
	await comeBackToTheWindow()

	await page.findByText('Shed')
	expect(page.queryByText('Garden')).toBeNull()
})

it('keeps the workspace the person chose when the list is read again', async () => {
	stubApi({
		...signedIn,
		'GET /api/v1/workspaces/me': () =>
			json({
				workspaces: [
					{ id: 'workspace-1', name: 'Garden', role: 'owner' },
					{ id: 'workspace-2', name: 'Shed', role: 'viewer' },
				],
			}),
	})

	const page = visit('/links')
	fireEvent.click(await page.findByRole('button', { name: 'Garden' }))
	fireEvent.click(page.getByRole('button', { name: 'Shed' }))
	await comeBackToTheWindow()

	expect(page.queryByRole('button', { name: 'Shed' })).not.toBeNull()
	expect(page.queryByRole('button', { name: 'Garden' })).toBeNull()
})

it('shows the active workspace as the API has it now', async () => {
	let workspaces = [{ id: 'workspace-1', name: 'Garden', role: 'owner' }]
	stubApi({
		...signedIn,
		'GET /api/v1/workspaces/me': () => json({ workspaces }),
	})

	const page = visit('/links')
	await page.findByText('Garden')
	// Someone else renamed it.
	workspaces = [{ id: 'workspace-1', name: 'Orchard', role: 'owner' }]
	await comeBackToTheWindow()

	await page.findByText('Orchard')
	expect(page.queryByText('Garden')).toBeNull()
})

it('says it waits for the connection instead of "no matches" when offline', async () => {
	stubApi(signedIn)

	const page = visit('/links')
	// The page knows who is searching, then the connection drops.
	await waitFor(() =>
		expect(page.queryByLabelText('URL to save')).not.toBeNull()
	)
	onlineManager.setOnline(false)
	typeSearch(page, 'react')

	await page.findByText(/You are offline/, undefined, { timeout: 3000 })
	expect(page.queryByText('No Matches Found')).toBeNull()
	expect(page.queryByText('Searching...')).toBeNull()
})

// When the connection is back TanStack Query first sends what was saved
// offline and only then runs the searches that waited.
it('keeps saying "searching" until a search that waited for the connection has run', async () => {
	let answerSave = (_: Response) => {}
	stubApi({
		...signedIn,
		'GET /api/v1/bookmarks': () => json([reactReference]),
		'POST /api/v1/bookmarks': () =>
			new Promise<Response>(resolve => {
				answerSave = resolve
			}),
	})

	const page = visit('/links')
	const input = await page.findByLabelText('URL to save')
	fireEvent.change(input, { target: { value: 'https://example.com/a' } })
	await waitFor(() =>
		expect(page.getByRole('button', { name: 'Save' })).toHaveProperty(
			'disabled',
			false
		)
	)
	onlineManager.setOnline(false)
	typeSearch(page, 'react')
	// The typed text has become a request, and the request waits.
	await waitFor(() =>
		expect(
			queryClient
				.getQueryCache()
				.findAll({ queryKey: getGetBookmarksQueryKey() })
				.some(search => search.state.fetchStatus === 'paused')
		).toBe(true)
	)
	fireEvent.keyDown(input, { key: 'Enter' })
	await page.findByRole('button', { name: 'Saving...' })

	onlineManager.setOnline(true)

	await page.findByText('Searching...')
	expect(page.queryByText('No Matches Found')).toBeNull()

	answerSave(json({ id: 'bookmark-2' }, 201))
	await page.findByText('React reference')
})

it('saves a link once when Enter is pressed twice', async () => {
	const count = stubApi({ ...signedIn, 'POST /api/v1/bookmarks': never })

	const page = visit('/links')
	const input = await page.findByLabelText('URL to save')
	fireEvent.change(input, { target: { value: 'https://example.com/a' } })
	await waitFor(() =>
		expect(page.getByRole('button', { name: 'Save' })).toHaveProperty(
			'disabled',
			false
		)
	)

	fireEvent.keyDown(input, { key: 'Enter' })
	await page.findByRole('button', { name: 'Saving...' })
	fireEvent.keyDown(input, { key: 'Enter' })
	await wait(50)

	expect(count('POST /api/v1/bookmarks')).toBe(1)
})
