import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import {
	useGetInvitesToken,
	usePostInvitesTokenAccept,
} from '#/api/invites/invites'
import AuthLayout from '#/components/auth-layout'
import { SocialSignIn } from '#/components/social-sign-in'
import { Button } from '#/components/ui/button'
import { ApiError, errorMessage } from '#/lib/api-client'
import { authClient } from '#/lib/auth-client'

export const Route = createFileRoute('/invite/$token')({
	head: () => ({
		meta: [
			{ title: 'Workspace invite — Cervo' },
			{ name: 'robots', content: 'noindex' },
		],
	}),
	component: InvitePage,
})

function InvitePage() {
	const { token } = Route.useParams()
	const navigate = useNavigate()
	const {
		data: session,
		isPending: isSessionPending,
		error: sessionError,
	} = authClient.useSession()
	const {
		data: inviteData,
		isPending: isInviteLoading,
		error: inviteError,
		refetch: refetchInvite,
	} = useGetInvitesToken(token)
	const {
		mutate: acceptInvite,
		isPending: isAccepting,
		error,
	} = usePostInvitesTokenAccept()

	const invite = inviteData?.status === 200 ? inviteData.data : null

	// Joining a workspace is the person's decision: nothing is accepted until
	// they press the button.
	function handleAccept() {
		acceptInvite(
			{ token },
			{
				onSuccess: result => {
					if (result.status !== 200) return
					toast.success(`Joined workspace as ${result.data.role}`)
					void navigate({ to: '/links', replace: true })
				},
				// An invite can expire or be used while the page is open. Read it
				// again, so the page says that and not only that joining failed.
				onError: () => void refetchInvite(),
			}
		)
	}

	if (isInviteLoading || isSessionPending) {
		return (
			<AuthLayout>
				<p className="font-mono text-sm text-muted-foreground">Loading...</p>
			</AuthLayout>
		)
	}

	// Only a 404 means the invite does not exist. Any other failure (the API
	// is down, too many requests) says nothing about the invite.
	const isMissing =
		inviteError instanceof ApiError && inviteError.status === 404
	// A later check that fails does not take away an invite that was loaded.
	if (inviteError && !isMissing && !invite) {
		return (
			<AuthLayout>
				<div className="space-y-4">
					<h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">
						COULD NOT LOAD THE INVITE
					</h1>
					<p role="alert" className="text-sm text-muted-foreground">
						{errorMessage(
							inviteError,
							'Check your connection and reload the page.'
						)}
					</p>
				</div>
			</AuthLayout>
		)
	}

	if (isMissing || !invite) {
		return (
			<AuthLayout>
				<div className="space-y-4">
					<h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">
						INVITE NOT FOUND
					</h1>
					<p className="text-sm text-muted-foreground">
						This invite link is invalid or has been removed.
					</p>
					<GoToSignIn />
				</div>
			</AuthLayout>
		)
	}

	return (
		<AuthLayout>
			<div className="space-y-8">
				<div className="space-y-2">
					<h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">
						YOU'RE INVITED
					</h1>
					<p className="text-sm text-muted-foreground">
						{invite.inviterName ?? 'Someone'} invited you to join
					</p>
					<p className="font-heading text-xl font-bold text-primary">
						{invite.workspaceName}
					</p>
					<div className="flex items-center gap-2 pt-1">
						<span className="font-mono text-[11px] font-bold uppercase tracking-[0.5px] text-muted-foreground">
							Role:
						</span>
						<span className="font-mono text-[11px] font-bold uppercase tracking-[0.5px] text-primary">
							{invite.role}
						</span>
					</div>
				</div>

				{invite.expired && (
					<div className="space-y-3">
						<p className="font-mono text-sm text-[#FF4444]">
							This invite has expired or has already been used.
						</p>
						<GoToSignIn />
					</div>
				)}

				{!invite.expired && session?.user && (
					<div className="space-y-3">
						{error && (
							<p role="alert" className="font-mono text-sm text-[#FF4444]">
								{errorMessage(error, 'Something went wrong. Please try again.')}
							</p>
						)}
						<Button
							disabled={isAccepting}
							className="h-11 w-full border border-[#00FF88] bg-[#00FF88] font-mono text-[11px] font-bold uppercase tracking-[0.5px] text-[#0C0C0C] hover:bg-[#00FF88]/90"
							onClick={handleAccept}
						>
							{isAccepting ? 'JOINING...' : 'ACCEPT INVITE'}
						</Button>
					</div>
				)}

				{!invite.expired && !session?.user && (
					<div className="space-y-3">
						{sessionError ? (
							<p role="alert" className="font-mono text-sm text-[#FF4444]">
								Could not check whether you are signed in. Reload the page, or
								sign in again.
							</p>
						) : (
							<p className="text-sm text-muted-foreground">
								Sign in to accept this invitation.
							</p>
						)}
						<Link
							to="/sign-in"
							search={{ redirect: `/invite/${token}` }}
							className="flex h-11 w-full items-center justify-center bg-primary font-mono text-[11px] font-bold tracking-[0.5px] text-[#0C0C0C] hover:bg-primary/90"
						>
							SIGN IN WITH EMAIL
						</Link>
						<div className="flex items-center gap-3">
							<div className="h-px flex-1 bg-[#2f2f2f]" />
							<span className="font-mono text-[10px] tracking-[0.5px] text-[#6a6a6a]">
								OR
							</span>
							<div className="h-px flex-1 bg-[#2f2f2f]" />
						</div>
						<SocialSignIn returnTo={`/invite/${token}`} />
					</div>
				)}
			</div>
		</AuthLayout>
	)
}

function GoToSignIn() {
	return (
		<Link
			to="/sign-in"
			className="flex h-11 w-full items-center justify-center border border-primary text-sm font-bold tracking-wide text-primary no-underline hover:bg-primary/10"
		>
			GO TO SIGN IN
		</Link>
	)
}
