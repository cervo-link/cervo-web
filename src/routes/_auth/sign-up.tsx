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
})

export const Route = createFileRoute('/_auth/sign-up')({
	validateSearch: searchSchema,
	head: () => ({
		meta: [
			{ title: 'Sign Up — Cervo' },
			{
				name: 'description',
				content: 'Create your Cervo account',
			},
			{ property: 'og:title', content: 'Sign Up — Cervo' },
			{
				property: 'og:description',
				content: 'Create your Cervo account',
			},
			{
				property: 'og:image',
				content: ogImageUrl('Sign Up', 'Start saving bookmarks'),
			},
			{ name: 'twitter:title', content: 'Sign Up — Cervo' },
			{
				name: 'twitter:description',
				content: 'Create your Cervo account',
			},
			{
				name: 'twitter:image',
				content: ogImageUrl('Sign Up', 'Start saving bookmarks'),
			},
		],
	}),
	component: SignUpPage,
})

// By the error code of Better Auth: its message for the same error changes
// between versions.
const ERROR_MESSAGES: Record<string, string> = {
	USER_ALREADY_EXISTS: 'An account with this email already exists.',
	USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
		'An account with this email already exists.',
}

function SignUpPage() {
	const { redirect } = Route.useSearch()
	const next = safeRedirect(redirect, '/links')
	const { data: session } = authClient.useSession()
	const navigate = useNavigate()

	const [name, setName] = useState('')
	const [email, setEmail] = useState('')
	const [password, setPassword] = useState('')
	const [error, setError] = useState<string | null>(null)
	const [loading, setLoading] = useState(false)

	// Someone who is signed in already has nothing to do here. Not while the
	// form creates the account: it then loads the next page itself.
	useEffect(() => {
		if (session?.user && !loading) void navigate({ href: next })
	}, [session, loading, navigate, next])

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		setError(null)
		setLoading(true)

		try {
			const result = await authClient.signUp.email({
				name,
				email,
				password,
				callbackURL: `${window.location.origin}/callback`,
			})

			if (!result.error) {
				// A full load, and the form stays busy until the page is gone: the
				// auth client learns of the new session a moment after the answer,
				// so a page opened inside the app before that looks signed out.
				loadPage(callbackPath(next))
				return
			}

			setError(
				ERROR_MESSAGES[result.error.code ?? ''] ??
					'Something went wrong. Please try again.'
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
					CREATE ACCOUNT
				</h2>
				<p className="text-base font-medium tracking-wide text-muted-foreground">
					Start saving and searching your bookmarks
				</p>
			</div>

			{/* registration form */}
			<form onSubmit={handleSubmit} className="space-y-4">
				<div className="space-y-1.5">
					<Label
						htmlFor="name"
						className="font-mono text-[11px] font-semibold tracking-[0.5px] text-[#6a6a6a]"
					>
						NAME
					</Label>
					<Input
						id="name"
						type="text"
						autoComplete="name"
						required
						value={name}
						onChange={e => setName(e.target.value)}
						placeholder="Your name"
						className="h-11 border-sidebar-border bg-[#0A0A0A] font-mono text-[13px] placeholder:text-[#6a6a6a] focus-visible:border-primary focus-visible:ring-0"
					/>
				</div>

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
						autoComplete="new-password"
						required
						minLength={8}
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
					{loading ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'}
				</Button>
			</form>

			<p className="text-center font-mono text-[11px] text-[#6a6a6a]">
				Already have an account?{' '}
				<Link
					to="/sign-in"
					search={{ redirect }}
					className="text-primary hover:underline"
				>
					Sign in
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

			<SocialSignIn returnTo={next} disabled={loading} />
		</div>
	)
}
