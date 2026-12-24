import { createFileRoute, redirect } from '@tanstack/react-router'
import { clientEnv } from '#/lib/env'

export const Route = createFileRoute('/_landing/discord')({
	beforeLoad: () => {
		const invite = clientEnv.VITE_DISCORD_INVITE_URL
		if (invite) throw redirect({ href: invite })
		// Without an invite configured, the home page beats a dead link.
		throw redirect({ to: '/' })
	},
})
