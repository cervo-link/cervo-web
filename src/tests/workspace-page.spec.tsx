import { fireEvent, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { json, never, stubApi, visit } from './app'

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({
			data: { user: { id: 'user-1', name: 'Ada', email: 'ada@example.com' } },
			isPending: false,
			error: null,
		}),
	},
}))

it('does not tell a member that they have no workspace after they created one', async () => {
	let created = false
	stubApi({
		'GET /api/v1/members/me': () => json({ member: { id: 'member-1' } }),
		// After the creation the new list is on its way: it has not arrived.
		'GET /api/v1/workspaces/me': () =>
			created ? never() : json({ workspaces: [] }),
		'POST /api/v1/workspaces/create': () => {
			created = true
			return json({ id: 'workspace-1', name: 'Garden' }, 201)
		},
	})

	const page = visit('/links')
	const [create] = await page.findAllByRole('link', {
		name: /create a workspace/i,
	})
	fireEvent.click(create)
	fireEvent.change(await page.findByLabelText('WORKSPACE NAME'), {
		target: { value: 'Garden' },
	})
	const submit = page.getByRole('button', { name: 'CREATE WORKSPACE' })
	await waitFor(() => expect(submit).toHaveProperty('disabled', false))
	fireEvent.click(submit)

	// Back on the links page.
	await waitFor(() =>
		expect(page.router.state.location.pathname).toBe('/links')
	)
	await page.findByLabelText('Search your links')
	expect(page.queryByText('You are not in a workspace yet.')).toBeNull()
})
