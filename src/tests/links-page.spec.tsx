import { focusManager, onlineManager } from '@tanstack/react-query'
import { fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { queryClient } from '#/integrations/tanstack-query/root-provider'
import { json, never, stubApi, visit, wait } from './app'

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

type Page = ReturnType<typeof visit>

function typeSearch(page: Page, text: string) {
	fireEvent.change(page.getByLabelText('Search your links'), {
		target: { value: text },
	})
}

/** The window loses the focus and gets it back: loaded data is checked again. */
async function comeBackToTheWindow() {
	focusManager.setFocused(false)
	focusManager.setFocused(true)
	await wait(100)
	focusManager.setFocused(undefined)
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
		'GET /api/v1/bookmarks': () => json([reactReference]),
	})

	const page = visit('/links?q=react')
	await page.findByText('1 result found', undefined, { timeout: 3000 })
	typeSearch(page, 'vue')
	await waitFor(() => expect(count('GET /api/v1/bookmarks')).toBe(2), {
		timeout: 3000,
	})
	typeSearch(page, 'react')
	// Longer than the delay before a typed text becomes a request.
	await wait(500)

	expect(count('GET /api/v1/bookmarks')).toBe(2)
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

	expect(memberChecks).toBeGreaterThan(1)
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

	expect(workspaceChecks).toBeGreaterThan(1)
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
