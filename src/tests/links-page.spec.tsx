import { focusManager } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { fireEvent, render, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { queryClient } from '#/integrations/tanstack-query/root-provider'
import { getRouter } from '#/router'

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: 'user-1', name: 'Ada', email: 'ada@example.com' } },
			isPending: false,
			error: null,
		}),
	},
}))

type Answer = () => Response | Promise<Response>

function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), { status })
}

const never = () => new Promise<Response>(() => {})

const signedIn: Record<string, Answer> = {
	'GET /api/v1/members/me': () => json({ member: { id: 'member-1' } }),
	'GET /api/v1/workspaces/me': () =>
		json({ workspaces: [{ id: 'workspace-1', name: 'Home', role: 'owner' }] }),
}

/** Answers each API call by method and path, and counts the calls. */
function stubApi(routes: Record<string, Answer>) {
	const calls: string[] = []
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: string, init?: RequestInit) => {
			const call = `${init?.method ?? 'GET'} ${new URL(input).pathname}`
			calls.push(call)
			const answer = routes[call]
			if (!answer) throw new Error(`Unexpected request: ${call}`)
			return answer()
		})
	)
	return (call: string) => calls.filter(made => made === call).length
}

function visit(address: string) {
	// The search text is URL state read from the window's address, so the
	// router uses the window's history here and not one in memory.
	window.history.replaceState(null, '', address)
	const router = getRouter()
	// Its own container: the devtools in the root route cannot unmount.
	const container = document.body.appendChild(document.createElement('div'))
	render(<RouterProvider router={router} />, { container })
	return within(container)
}

beforeEach(() => {
	queryClient.clear()
	// Node defines a localStorage of its own that does nothing without a file
	// and hides the one of jsdom. The workspace provider reads and writes it.
	vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
	// The sidebar asks whether the screen is narrow; jsdom has no answer.
	vi.stubGlobal('matchMedia', () => ({
		matches: false,
		addEventListener: () => {},
		removeEventListener: () => {},
	}))
})

afterEach(() => {
	vi.unstubAllGlobals()
})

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
	await new Promise(resolve => setTimeout(resolve, 500))
	expect(page.queryByText('No Matches Found')).toBeNull()
	expect(page.queryByText('Searching...')).not.toBeNull()
})

it('does not search again when the window gets the focus back', async () => {
	const count = stubApi({
		...signedIn,
		'GET /api/v1/bookmarks': () =>
			json([
				{
					id: 'bookmark-1',
					memberId: 'member-1',
					url: 'https://react.dev',
					title: 'React reference',
					description: 'The React documentation',
					tags: ['react'],
					createdAt: '2026-01-01T00:00:00.000Z',
				},
			]),
	})

	const page = visit('/links?q=react')
	// The result is on the page, so the search has run and has finished.
	await page.findByText('React reference', undefined, { timeout: 3000 })

	// The window loses the focus and gets it back.
	focusManager.setFocused(false)
	focusManager.setFocused(true)
	await new Promise(resolve => setTimeout(resolve, 100))
	focusManager.setFocused(undefined)

	expect(count('GET /api/v1/bookmarks')).toBe(1)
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
	await new Promise(resolve => setTimeout(resolve, 50))

	expect(count('POST /api/v1/bookmarks')).toBe(1)
})
