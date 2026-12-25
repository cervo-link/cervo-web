import { Link } from '@tanstack/react-router'
import { errorMessage } from '#/lib/api-client'
import { useWorkspace } from '#/lib/workspace-context'

/**
 * What a dashboard page says in place of its content when there is no
 * workspace to work in: the load failed, or the member has none. Renders
 * nothing while the workspaces load and once there is one.
 */
export function WorkspaceMissing() {
	const { error, hasNone } = useWorkspace()

	if (error) {
		return (
			<p
				role="alert"
				className="py-24 text-center font-mono text-[13px] leading-relaxed text-[#FF4444]"
			>
				{errorMessage(
					error,
					'Could not load your workspaces. Reload the page to try again.'
				)}
			</p>
		)
	}

	if (!hasNone) return null

	return (
		<div className="flex flex-col items-center gap-6 py-24">
			<div className="flex flex-col items-center gap-2">
				<span className="font-heading text-2xl font-bold text-foreground">
					You are not in a workspace yet.
				</span>
				<span className="max-w-[400px] text-center font-mono text-[13px] leading-relaxed text-[#8a8a8a]">
					Links are saved in a workspace. Create one to start.
				</span>
			</div>
			<Link
				to="/workspace"
				className="flex h-11 items-center border border-sidebar-border bg-[#141414] px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-foreground no-underline outline-none transition-colors hover:border-primary focus-visible:border-primary"
			>
				CREATE A WORKSPACE
			</Link>
		</div>
	)
}
