import { fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { visit, wait } from './app'

const { social, signInEmail, signUpEmail, loadPage, auth } = vi.hoisted(() => ({
	social: vi.fn(),
	signInEmail: vi.fn(),
	signUpEmail: vi.fn(),
	loadPage: vi.fn(),
	auth: { session: null as { user: { id: string } } | null },
}))

vi.mock('#/lib/load-page', () => ({ loadPage }))

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({ data: auth.session, isPending: false, error: null }),
		signIn: { social, email: signInEmail },
		signUp: { email: signUpEmail },
	},
}))

async function clickGoogleOn(address: string) {
	const page = visit(address)

	fireEvent.click(await page.findByRole('button', { name: 'GOOGLE' }))
	return page
}

/** Fills the email form of the page and sends it. */
async function submitEmailFormOn(address: string) {
	const page = visit(address)
	const password = await page.findByLabelText('PASSWORD')
	const name = page.queryByLabelText('NAME')
	if (name) fireEvent.change(name, { target: { value: 'Ada' } })
	fireEvent.change(page.getByLabelText('EMAIL'), {
		target: { value: 'ada@example.com' },
	})
	fireEvent.change(password, { target: { value: 'a-long-password' } })
	const form = password.closest('form')
	if (!form) throw new Error('The password field is not in a form')
	fireEvent.submit(form)
	return page
}

beforeEach(() => {
	for (const call of [social, signInEmail, signUpEmail, loadPage])
		call.mockReset()
	auth.session = null
	social.mockResolvedValue({ data: { redirect: true }, error: null })
})

// Every sign-in ends on /callback, which makes sure the member exists and
// then opens the page asked for.
it.each([
	['/sign-in', '/links'],
	['/sign-in?redirect=%2Finvite%2Fabc', '/invite/abc'],
	['/sign-in?redirect=https%3A%2F%2Fevil.example', '/links'],
	['/sign-in?redirect=%2F.%2F%2Fevil.example', '/links'],
	['/sign-up?redirect=%2F%2Fevil.example', '/links'],
])('on %s the provider returns through /callback to %s of this app', async (address, path) => {
	await clickGoogleOn(address)

	expect(social).toHaveBeenCalledWith({
		provider: 'google',
		callbackURL: `${window.location.origin}/callback?redirect=${encodeURIComponent(path)}`,
		// A sign-in the provider did not finish comes back to this app too.
		errorCallbackURL: `${window.location.origin}/sign-in?redirect=${encodeURIComponent(path)}`,
	})
})

it('says so when the provider sign-in cannot start', async () => {
	social.mockResolvedValue({ data: null, error: { status: 404 } })

	const page = await clickGoogleOn('/sign-in')

	expect((await page.findByRole('alert')).textContent).toContain(
		'not available right now'
	)
})

it('says so when the request to start the sign-in fails', async () => {
	social.mockRejectedValue(new TypeError('Failed to fetch'))

	const page = await clickGoogleOn('/sign-up')

	expect((await page.findByRole('alert')).textContent).toContain(
		'not available right now'
	)
})

it('says so when the provider sends the person back without signing in', async () => {
	const page = visit('/sign-in?redirect=%2Fcallback&error=access_denied')

	expect((await page.findByRole('alert')).textContent).toContain(
		'The sign-in was not completed'
	)
})

it('says that the email already has an account when the provider sign-in was refused for it', async () => {
	const page = visit('/sign-in?error=account_not_linked')

	expect((await page.findByRole('alert')).textContent).toBe(
		'This email already has an account. Sign in the way you used before.'
	)
})

// What the provider sent back describes one attempt.
it('drops the answer of the provider when the person signs in with a password', async () => {
	signInEmail.mockResolvedValue({
		data: null,
		error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' },
	})

	const page = await submitEmailFormOn('/sign-in?error=access_denied')

	await page.findByText(/Invalid email or password/)
	expect(page.getAllByRole('alert')).toHaveLength(1)
})

it('drops the answer of the provider when the person tries a provider again', async () => {
	social.mockResolvedValue({ data: null, error: { status: 404 } })

	const page = await clickGoogleOn('/sign-in?error=access_denied')

	await page.findByText(/not available right now/)
	expect(page.getAllByRole('alert')).toHaveLength(1)
})

// The auth client learns of a new session a moment after the answer. A
// dashboard page opened inside the app before that looks signed out, so the
// form loads /callback in full.
it.each([
	['/sign-in?redirect=%2Fsettings%3Ftab%3Dteam', '/settings?tab=team'],
	['/sign-in', '/links'],
	['/sign-in?redirect=%2F%2Fevil.example%2Fx', '/links'],
	['/sign-up?redirect=%2Fsettings%3Ftab%3Dteam', '/settings?tab=team'],
	['/sign-up', '/links'],
	['/sign-up?redirect=%2F%2Fevil.example%2Fx', '/links'],
])('after the email form of %s it loads /callback in full, to go on to %s', async (address, next) => {
	const signedIn = { data: { user: { id: 'user-1' } }, error: null }
	signInEmail.mockResolvedValue(signedIn)
	signUpEmail.mockResolvedValue(signedIn)

	const page = await submitEmailFormOn(address)

	await waitFor(() =>
		expect(loadPage.mock.calls).toEqual([
			[`/callback?redirect=${encodeURIComponent(next)}`],
		])
	)
	// The auth client would load a callbackURL itself, and not this address.
	for (const [sent] of signInEmail.mock.calls) {
		expect(sent).toEqual({
			email: 'ada@example.com',
			password: 'a-long-password',
		})
	}
	expect(page.router.state.location.pathname).toBe(address.split('?')[0])
})

// The session can arrive while the full load is on its way.
it.each([
	'/sign-in?redirect=%2Fpricing',
	'/sign-up?redirect=%2Fpricing',
])('leaves the next page to the full load when the session arrives first on %s', async address => {
	const signedIn = { data: { user: { id: 'user-1' } }, error: null }
	signInEmail.mockResolvedValue(signedIn)
	signUpEmail.mockResolvedValue(signedIn)
	const page = await submitEmailFormOn(address)
	await waitFor(() => expect(loadPage).toHaveBeenCalled())

	auth.session = { user: { id: 'user-1' } }
	// Any change of the form makes the page read the session again.
	fireEvent.change(page.getByLabelText('EMAIL'), {
		target: { value: 'grace@example.com' },
	})
	await wait(50)

	expect(page.router.state.location.pathname).toBe(address.split('?')[0])
})

it('sends a person who is signed in already to the page asked for', async () => {
	auth.session = { user: { id: 'user-1' } }

	const page = visit('/sign-in?redirect=%2Fpricing')

	await waitFor(() =>
		expect(page.router.state.location.pathname).toBe('/pricing')
	)
})

it('lets the person try again after a refused sign-in', async () => {
	signInEmail.mockResolvedValue({
		data: null,
		error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' },
	})

	const page = await submitEmailFormOn('/sign-in')

	await page.findByText(/Invalid email or password/)
	expect(page.getByRole('button', { name: 'SIGN IN' })).toHaveProperty(
		'disabled',
		false
	)
	expect(loadPage).not.toHaveBeenCalled()
})

it('says so when the email sign-in request fails', async () => {
	signInEmail.mockRejectedValue(new TypeError('Failed to fetch'))

	const page = await submitEmailFormOn('/sign-in')

	expect((await page.findByRole('alert')).textContent).toBe(
		'Something went wrong. Please try again.'
	)
})

it('says so when the sign-up request fails', async () => {
	signUpEmail.mockRejectedValue(new TypeError('Failed to fetch'))

	const page = await submitEmailFormOn('/sign-up')

	expect((await page.findByRole('alert')).textContent).toBe(
		'Something went wrong. Please try again.'
	)
})

it('tells a person that the email already has an account', async () => {
	// The code and the message Better Auth sends for a taken email.
	signUpEmail.mockResolvedValue({
		data: null,
		error: {
			status: 422,
			code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
			message: 'User already exists. Use another email.',
		},
	})

	const page = await submitEmailFormOn('/sign-up')

	expect((await page.findByRole('alert')).textContent).toBe(
		'An account with this email already exists.'
	)
})
