import { useState } from 'react'
import { GithubIcon } from '#/components/icons/github'
import { GoogleIcon } from '#/components/icons/google'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { callbackPath } from '#/lib/safe-redirect'

const PROVIDERS = [
	{ id: 'google', label: 'GOOGLE', Icon: GoogleIcon },
	{ id: 'github', label: 'GITHUB', Icon: GithubIcon },
] as const

type Provider = (typeof PROVIDERS)[number]['id']

/**
 * The Google and GitHub buttons of the sign-in, sign-up and invite pages.
 * `returnTo` is the path inside this app the person ends on, after the
 * provider sent them back through `/callback`: pass it through `safeRedirect`
 * when it comes from the URL. `onStart` runs when the person presses a button.
 */
export function SocialSignIn({
	returnTo,
	disabled,
	onStart,
}: {
	returnTo: string
	disabled?: boolean
	onStart?: () => void
}) {
	const [failed, setFailed] = useState(false)

	async function signInWith(provider: Provider) {
		onStart?.()
		setFailed(false)
		// When it works the browser leaves for the provider. An error answer
		// (the API has no credentials for this provider) and a request that
		// fails both stay on this page, so both must be said.
		const { origin } = window.location
		const result = await authClient.signIn
			.social({
				provider,
				callbackURL: `${origin}${callbackPath(returnTo)}`,
				// Without it, a sign-in the provider does not finish (the person
				// cancels it) ends on an error page of the API.
				errorCallbackURL: `${origin}/sign-in?redirect=${encodeURIComponent(returnTo)}`,
			})
			.catch(() => ({ error: true }))
		if (result.error) setFailed(true)
	}

	return (
		<div className="space-y-3">
			{PROVIDERS.map(({ id, label, Icon }) => (
				<Button
					key={id}
					type="button"
					variant="outline"
					size="lg"
					onClick={() => void signInWith(id)}
					disabled={disabled}
					className="h-11 w-full border-sidebar-border text-foreground hover:border-primary hover:bg-transparent hover:text-foreground focus-visible:border-primary focus-visible:ring-0"
				>
					<Icon className="size-4" />
					<span className="font-mono text-[11px] font-bold tracking-[0.5px]">
						{label}
					</span>
				</Button>
			))}
			{failed && (
				<p role="alert" className="font-mono text-[11px] text-destructive">
					This sign-in is not available right now. Try again, or sign in another
					way.
				</p>
			)}
		</div>
	)
}
