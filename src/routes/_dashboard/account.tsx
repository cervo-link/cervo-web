import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import {
	useGetMembersMe,
	useGetMembersMeIdentities,
} from '#/api/members/members'
import { authClient } from '#/lib/auth-client'

const searchSchema = z.object({
	discord_success: z.coerce.boolean().optional(),
	// Better Auth appends the reason when a link fails.
	error: z.string().optional(),
})

export const Route = createFileRoute('/_dashboard/account')({
	validateSearch: searchSchema,
	head: () => ({
		meta: [
			{ title: 'Account — Cervo' },
			{ name: 'description', content: 'Manage your Cervo account' },
		],
	}),
	component: AccountPage,
})

const PROVIDER_LABELS: Record<string, string> = {
	discord: 'Discord',
	github: 'GitHub',
	google: 'Google',
}

const LINK_ERRORS: Record<string, string> = {
	access_denied: 'Discord authorization was cancelled.',
	account_already_linked_to_different_user:
		'This Discord account is linked to a different Cervo account.',
	unable_to_link_account:
		'Discord could not confirm this account. Verify your email on Discord and try again.',
	link_session_mismatch:
		'The connection was not finished in the browser and session that started it. Connect again from this page.',
}

const LINK_FAILED = 'Failed to connect Discord account.'

// The API links the identity only after Discord's own sign-in, so the account
// is proven to belong to the person connecting it.
async function connectDiscord() {
	const { origin } = window.location
	// An error answer and a request that fails both stay on this page.
	const { error } = await authClient
		.linkSocial({
			provider: 'discord',
			callbackURL: `${origin}/account?discord_success=true`,
			errorCallbackURL: `${origin}/account`,
		})
		.catch(() => ({ error: true }))
	if (error) toast.error('Discord sign-in is not available right now.')
}

function SectionLabel({ children }: { children: React.ReactNode }) {
	return (
		<span className="font-mono text-[11px] font-semibold tracking-[0.5px] text-[#6a6a6a]">
			{children}
		</span>
	)
}

function AccountPage() {
	const { discord_success, error } = Route.useSearch()
	const navigate = useNavigate()
	const { data: membersMeRaw } = useGetMembersMe()
	const member =
		membersMeRaw?.status === 200 ? (membersMeRaw.data.member ?? null) : null

	const { data: identitiesData, refetch: refetchIdentities } =
		useGetMembersMeIdentities()

	const identities =
		identitiesData?.status === 200 ? identitiesData.data.identities : []

	const hasDiscord = identities.some(i => i.provider === 'discord')
	const handledRef = useRef(false)

	useEffect(() => {
		if (handledRef.current) return
		if (!discord_success && !error) return
		handledRef.current = true
		void navigate({ to: '/account', replace: true })

		if (error) {
			toast.error(LINK_ERRORS[error] ?? LINK_FAILED)
			return
		}

		// The API refuses an identity that belongs to another member, so read
		// the result before confirming it.
		void refetchIdentities().then(({ data }) => {
			const linked =
				data?.status === 200 &&
				data.data.identities.some(i => i.provider === 'discord')
			if (linked) toast.success('Discord account connected.')
			else toast.error(LINK_FAILED)
		})
	}, [discord_success, error, refetchIdentities, navigate])

	return (
		<div className="flex h-full flex-col gap-10 p-8 md:px-10">
			<div className="flex flex-col gap-3">
				<h1 className="font-heading text-[42px] font-bold leading-none tracking-tight text-foreground">
					Account
				</h1>
				<p className="font-mono text-[14px] text-[#8a8a8a]">
					Manage your profile and connected accounts.
				</p>
			</div>

			<div className="flex max-w-2xl flex-col gap-10">
				{/* PROFILE */}
				<div className="flex flex-col gap-4">
					<SectionLabel>PROFILE</SectionLabel>
					<div className="border border-[#2f2f2f] bg-[#0A0A0A] p-5">
						<div className="flex items-center gap-4">
							<div className="flex size-10 items-center justify-center bg-[#1A1A1A]">
								<span className="font-mono text-[14px] font-semibold text-[#00FF88]">
									{(member?.name ?? member?.email ?? '?')[0].toUpperCase()}
								</span>
							</div>
							<div className="flex flex-col gap-0.5">
								<span className="font-mono text-[13px] font-semibold tracking-[0.5px] text-foreground">
									{member?.name ?? member?.username ?? 'Unknown'}
								</span>
								<span className="font-mono text-[11px] text-[#6a6a6a]">
									{member?.email ?? ''}
								</span>
							</div>
						</div>
					</div>
				</div>

				{/* CONNECTED ACCOUNTS */}
				<div className="flex flex-col gap-4">
					<SectionLabel>CONNECTED ACCOUNTS</SectionLabel>
					<div className="border border-[#2f2f2f] bg-[#0A0A0A] p-5">
						<div className="flex flex-col gap-4">
							<div className="flex flex-wrap items-center gap-3">
								<div className="flex size-9 items-center justify-center bg-[#5865F2]">
									<span className="font-mono text-base font-bold text-white">
										D
									</span>
								</div>
								<div className="flex min-w-40 flex-1 flex-col gap-0.5">
									<span className="font-mono text-[13px] font-semibold tracking-[0.5px] text-foreground">
										Discord
									</span>
									<span className="font-mono text-[11px] text-[#6a6a6a]">
										{hasDiscord
											? 'Connected — your Discord activity is linked to this account'
											: 'Link your Discord account to merge activity'}
									</span>
								</div>
								{!hasDiscord && (
									<button
										type="button"
										onClick={() => void connectDiscord()}
										className="flex h-11 items-center border border-sidebar-border bg-[#141414] px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-foreground outline-none transition-colors hover:border-primary focus-visible:border-primary"
									>
										CONNECT
									</button>
								)}
								{hasDiscord && (
									<div className="flex h-11 items-center border border-[#00FF8830] bg-[#00FF8808] px-4">
										<span className="font-mono text-[11px] font-bold tracking-[0.5px] text-[#00FF88]">
											CONNECTED
										</span>
									</div>
								)}
							</div>
						</div>
					</div>

					{identities.length > 0 && (
						<div className="flex flex-col gap-1">
							{identities.map(identity => (
								<div
									key={identity.id}
									className="flex items-center justify-between border border-[#2f2f2f] bg-[#0A0A0A] px-4 py-3"
								>
									<span className="font-mono text-[12px] text-[#8a8a8a]">
										{PROVIDER_LABELS[identity.provider] ?? identity.provider}
									</span>
									<span className="font-mono text-[11px] text-[#6a6a6a]">
										{identity.providerUserId}
									</span>
								</div>
							))}
						</div>
					)}
				</div>
			</div>
		</div>
	)
}
