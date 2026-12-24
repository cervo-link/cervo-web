import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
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

const INVITE = 'GET /api/v1/invites/abc'
const ACCEPT = 'POST /api/v1/invites/abc/accept'

function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), { status })
}

const openInvite = () =>
	json({
		workspaceName: 'Design team',
		inviterName: 'Grace',
		role: 'editor',
		expiresAt: '2099-01-01T00:00:00.000Z',
		expired: false,
	})

/** Answers each API call by method and path, and counts the calls. */
function stubApi(routes: Record<string, () => Response>) {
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

function visitInvite() {
	const router = getRouter()
	router.update({
		...router.options,
		history: createMemoryHistory({ initialEntries: ['/invite/abc'] }),
	})
	// Its own container: the devtools in the root route cannot unmount.
	const container = document.body.appendChild(document.createElement('div'))
	render(<RouterProvider router={router} />, { container })
	return within(container)
}

beforeEach(() => {
	queryClient.clear()
})

afterEach(() => {
	vi.unstubAllGlobals()
})

it('joins the workspace only when the person accepts', async () => {
	const count = stubApi({
		[INVITE]: openInvite,
		[ACCEPT]: () => json({ role: 'editor' }),
	})

	const page = visitInvite()
	const accept = await page.findByRole('button', { name: 'ACCEPT INVITE' })
	expect(page.getByText('Design team')).toBeTruthy()
	// Opening the link is not a decision to join.
	await new Promise(resolve => setTimeout(resolve, 100))
	expect(count(ACCEPT)).toBe(0)

	fireEvent.click(accept)

	await waitFor(() => expect(count(ACCEPT)).toBe(1))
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
