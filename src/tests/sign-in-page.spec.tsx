import { fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { visit } from './app'

const { social, signInEmail, signUpEmail } = vi.hoisted(() => ({
	social: vi.fn(),
	signInEmail: vi.fn(),
	signUpEmail: vi.fn(),
}))

vi.mock('#/lib/auth-client', () => ({
	authClient: {
		useSession: () => ({ data: null, isPending: false, error: null }),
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
	for (const call of [social, signInEmail, signUpEmail]) call.mockReset()
	social.mockResolvedValue({ data: { redirect: true }, error: null })
})

it.each([
	['/sign-in', '/callback'],
	['/sign-in?redirect=%2Finvite%2Fabc', '/invite/abc'],
	['/sign-in?redirect=https%3A%2F%2Fevil.example', '/callback'],
	['/sign-in?redirect=%2F.%2F%2Fevil.example', '/callback'],
	['/sign-up?redirect=%2F%2Fevil.example', '/callback'],
])('on %s the provider returns to %s of this app', async (address, path) => {
	await clickGoogleOn(address)

	expect(social).toHaveBeenCalledWith({
		provider: 'google',
		callbackURL: `${window.location.origin}${path}`,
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

// The auth client loads a callbackURL in full. That would drop the page the
// person asked for, so the page goes there itself.
it('goes to the page the person asked for after an email sign-in', async () => {
	signInEmail.mockResolvedValue({ data: { user: { id: 'u' } }, error: null })

	const page = await submitEmailFormOn('/sign-in?redirect=%2Fpricing')

	await waitFor(() =>
		expect(page.router.state.location.pathname).toBe('/pricing')
	)
	expect(signInEmail).toHaveBeenCalledWith({
		email: 'ada@example.com',
		password: 'a-long-password',
	})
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
