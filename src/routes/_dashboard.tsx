import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { AppSidebar } from '#/components/AppSidebar'
import {
	SidebarInset,
	SidebarProvider,
	SidebarTrigger,
} from '#/components/ui/sidebar'
// Toaster moved to LinkDetailView for SSR module singleton compatibility
import { authClient } from '#/lib/auth-client'
import { WorkspaceProvider } from '#/lib/workspace-context'

export const Route = createFileRoute('/_dashboard')({
	component: DashboardLayout,
})

function DashboardLayout() {
	const { data: session, isPending, error, refetch } = authClient.useSession()
	const router = useRouter()
	// A check that failed says nothing about the session: only a clean
	// "no session" answer sends the visitor to sign in.
	const signedOut = !isPending && !session && !error

	// The API refuses every call without a session. This only spares the
	// visitor a dashboard that cannot load anything.
	// An effect and not <Navigate>: that component navigates again on every
	// render, and by then the current location is the sign-in page itself.
	useEffect(() => {
		if (!signedOut) return
		void router.navigate({
			to: '/sign-in',
			search: { redirect: router.state.location.href },
			replace: true,
		})
	}, [signedOut, router])

	if (error && !session) {
		return (
			<div className="flex h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
				<p role="alert" className="font-mono text-sm text-muted-foreground">
					Could not check your session. Check your connection and try again.
				</p>
				<button
					type="button"
					onClick={() => void refetch()}
					className="h-11 border border-sidebar-border px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-foreground outline-none transition-colors hover:border-primary focus-visible:border-primary"
				>
					TRY AGAIN
				</button>
			</div>
		)
	}

	if (isPending || !session) {
		return (
			<div className="flex h-screen items-center justify-center bg-background">
				<span className="font-mono text-sm text-muted-foreground">
					Loading...
				</span>
			</div>
		)
	}

	return (
		<WorkspaceProvider>
			<SidebarProvider>
				<AppSidebar />
				<SidebarInset>
					<header className="flex h-12 items-center px-4 md:hidden">
						<SidebarTrigger className="size-11 border border-transparent focus-visible:border-primary focus-visible:ring-0" />
					</header>
					<Outlet />
				</SidebarInset>
			</SidebarProvider>
		</WorkspaceProvider>
	)
}
