import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { SocialSignIn } from '#/components/social-sign-in'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { authClient } from '#/lib/auth-client'
import { loadPage } from '#/lib/load-page'
import { ogImageUrl } from '#/lib/og'
import { callbackPath, safeRedirect } from '#/lib/safe-redirect'

const searchSchema = z.object({
	redirect: z.string().optional(),
	// Added by the API when a provider sign-in comes back without a session.
	error: z.string().optional(),
})

export const Route = createFileRoute('/_auth/sign-in')({
	validateSearch: searchSchema,
	head: () => ({
		meta: [
			{ title: 'Sign In — Cervo' },
			{
				name: 'description',
				content: 'Sign in to your Cervo account',
			},
			{ property: 'og:title', content: 'Sign In — Cervo' },
			{
				property: 'og:description',
				content: 'Sign in to your Cervo account',
			},
			{
				property: 'og:image',
				content: ogImageUrl('Sign In', 'Access your bookmarks'),
			},
			{ name: 'twitter:title', content: 'Sign In — Cervo' },
			{
				name: 'twitter:description',
				content: 'Sign in to your Cervo account',
			},
			{
				name: 'twitter:image',
				content: ogImageUrl('Sign In', 'Access your bookmarks'),
			},
		],
	}),
	component: SignInPage,
})

// What the API adds to the address when a provider sign-in comes back without
// a session. The value itself is never shown.
function providerAnswer(code: string | undefined) {
	if (!code) return null
	if (code === 'account_not_linked')
		return 'This email already has an account. Sign in the way you used before.'
	return 'The sign-in was not completed. Try again, or sign in another way.'
}

function SignInPage() {
	const { redirect, error: returnedWith } = Route.useSearch()
	const next = safeRedirect(redirect, '/links')
	const { data: session } = authClient.useSession()
	const navigate = useNavigate()

	const [email, setEmail] = useState('')
	const [password, setPassword] = useState('')
	const [error, setError] = useState<string | null>(null)
	// It describes one attempt, so it goes when the next one starts.
	const [providerError, setProviderError] = useState(() =>
		providerAnswer(returnedWith)
	)
	const [loading, setLoading] = useState(false)

	// Someone who is signed in already has nothing to do here. Not while the
	// form signs the person in: it then loads the next page itself.
	useEffect(() => {
		if (session?.user && !loading) void navigate({ href: next })
	}, [session, loading, navigate, next])

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		setError(null)
		setProviderError(null)
		setLoading(true)

		try {
			const result = await authClient.signIn.email({ email, password })

			if (!result.error) {
				// A full load, and the form stays busy until the page is gone: the
				// auth client learns of the new session a moment after the answer,
				// so a page opened inside the app before that looks signed out.
				loadPage(callbackPath(next))
				return
			}

			setError(
				result.error.code === 'INVALID_EMAIL_OR_PASSWORD'
					? 'Invalid email or password. If you signed up with Google or GitHub, use those buttons below.'
					: 'Something went wrong. Please try again.'
			)
		} catch {
			setError('Something went wrong. Please try again.')
		}
		setLoading(false)
	}

	return (
		<div className="space-y-8">
			<div className="space-y-2">
				<h2 className="font-heading text-5xl font-bold tracking-tight text-foreground">
					WELCOME
				</h2>
				<p className="text-base font-medium tracking-wide text-muted-foreground">
					Sign in to your account
				</p>
			</div>

			{/* email + password form */}
			<form onSubmit={handleSubmit} className="space-y-4">
				<div className="space-y-1.5">
					<Label
						htmlFor="email"
						className="font-mono text-[11px] font-semibold tracking-[0.5px] text-[#6a6a6a]"
					>
						EMAIL
					</Label>
					<Input
						id="email"
						type="email"
						autoComplete="email"
						required
						value={email}
						onChange={e => setEmail(e.target.value)}
						placeholder="you@example.com"
						className="h-11 border-sidebar-border bg-[#0A0A0A] font-mono text-[13px] placeholder:text-[#6a6a6a] focus-visible:border-primary focus-visible:ring-0"
					/>
				</div>

				<div className="space-y-1.5">
					<Label
						htmlFor="password"
						className="font-mono text-[11px] font-semibold tracking-[0.5px] text-[#6a6a6a]"
					>
						PASSWORD
					</Label>
					<Input
						id="password"
						type="password"
						autoComplete="current-password"
						required
						value={password}
						onChange={e => setPassword(e.target.value)}
						placeholder="••••••••"
						className="h-11 border-sidebar-border bg-[#0A0A0A] font-mono text-[13px] placeholder:text-[#6a6a6a] focus-visible:border-primary focus-visible:ring-0"
					/>
				</div>

				{error && (
					<p role="alert" className="font-mono text-[11px] text-destructive">
						{error}
					</p>
				)}

				<Button
					type="submit"
					disabled={loading}
					className="h-11 w-full font-mono text-[11px] font-bold tracking-[0.5px]"
				>
					{loading ? 'SIGNING IN...' : 'SIGN IN'}
				</Button>
			</form>

			<p className="text-center font-mono text-[11px] text-[#6a6a6a]">
				Don&apos;t have an account?{' '}
				<Link
					to="/sign-up"
					search={{ redirect }}
					className="text-primary hover:underline"
				>
					Sign up
				</Link>
			</p>

			{/* social divider */}
			<div className="flex items-center gap-3">
				<div className="h-px flex-1 bg-[#2f2f2f]" />
				<span className="font-mono text-[10px] tracking-[0.5px] text-[#6a6a6a]">
					OR CONTINUE WITH
				</span>
				<div className="h-px flex-1 bg-[#2f2f2f]" />
			</div>

			{providerError && (
				<p role="alert" className="font-mono text-[11px] text-destructive">
					{providerError}
				</p>
			)}

			<SocialSignIn
				returnTo={next}
				disabled={loading}
				onStart={() => setProviderError(null)}
			/>
		</div>
	)
}
