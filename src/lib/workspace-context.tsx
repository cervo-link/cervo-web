import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { GetWorkspacesMe200WorkspacesItem } from '#/api/cervoAPI.schemas'
import { useGetWorkspacesMe } from '#/api/workspaces/workspaces'
import type { MembershipRole } from './abilities'
import { defineAbilitiesFor } from './abilities'
import { AbilityContext } from './ability-context'

const STORAGE_KEY = 'cervo:workspace_id'

interface WorkspaceContextValue {
	workspaces: GetWorkspacesMe200WorkspacesItem[]
	workspace: GetWorkspacesMe200WorkspacesItem | null
	setWorkspace: (workspace: GetWorkspacesMe200WorkspacesItem) => void
	selectAfterRefresh: (id: string) => void
	/** Why the workspaces could not be loaded. Null once they were loaded. */
	error: unknown
	/** The workspaces were loaded and the member is in none. */
	hasNone: boolean
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
	const { data, error } = useGetWorkspacesMe()
	const workspaces = data?.status === 200 ? data.data.workspaces : []
	const hasNone = !!data && workspaces.length === 0

	const [workspaceState, setWorkspaceState] =
		useState<GetWorkspacesMe200WorkspacesItem | null>(null)

	const [pendingSelectId, setPendingSelectId] = useState<string | null>(() =>
		localStorage.getItem(STORAGE_KEY)
	)

	useEffect(() => {
		// Nothing is known while the list loads or could not be loaded.
		if (!data) return

		if (pendingSelectId) {
			const target = workspaces.find(ws => ws.id === pendingSelectId)
			if (target) {
				localStorage.setItem(STORAGE_KEY, target.id)
				setWorkspaceState(target)
				setPendingSelectId(null)
				return
			}
		}

		// The active workspace is one of the list, as the list has it now: the
		// first when none was chosen or the member left the one that was, and
		// none when the member is in none.
		setWorkspaceState(current => {
			const active =
				workspaces.find(ws => ws.id === current?.id) ?? workspaces[0] ?? null
			if (active) localStorage.setItem(STORAGE_KEY, active.id)
			return active
		})
	}, [data, workspaces, pendingSelectId])

	function setWorkspace(ws: GetWorkspacesMe200WorkspacesItem) {
		localStorage.setItem(STORAGE_KEY, ws.id)
		setWorkspaceState(ws)
	}

	function selectAfterRefresh(id: string) {
		setPendingSelectId(id)
	}

	const ability = useMemo(
		() =>
			defineAbilitiesFor(
				(workspaceState?.role ?? null) as MembershipRole | null
			),
		[workspaceState?.role]
	)

	return (
		<WorkspaceContext.Provider
			value={{
				workspaces,
				workspace: workspaceState,
				setWorkspace,
				selectAfterRefresh,
				// A later check that fails does not take away what was loaded.
				error: data ? null : error,
				hasNone,
			}}
		>
			<AbilityContext.Provider value={ability}>
				{children}
			</AbilityContext.Provider>
		</WorkspaceContext.Provider>
	)
}

export function useWorkspace(): WorkspaceContextValue {
	const ctx = useContext(WorkspaceContext)
	if (!ctx)
		throw new Error('useWorkspace must be used within WorkspaceProvider')
	return ctx
}
