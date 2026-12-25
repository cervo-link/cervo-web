import { useAbility } from '@casl/react'
import {
	type QueryClient,
	useMutation,
	useQueryClient,
} from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
	Check,
	ChevronDown,
	Copy,
	Globe,
	Link,
	Lock,
	Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import type {
	GetWorkspacesMe200WorkspacesItem,
	GetWorkspacesWorkspaceIdMembers200MembersItem,
	PatchWorkspacesWorkspaceIdBody,
} from '#/api/cervoAPI.schemas'
import { usePostWorkspacesWorkspaceIdInvites } from '#/api/invites/invites'
import {
	getGetWorkspacesWorkspaceIdIntegrationsQueryKey,
	useDeleteWorkspacesWorkspaceIdIntegrationsIntegrationId,
	useGetWorkspacesWorkspaceIdIntegrations,
} from '#/api/workspace-integrations/workspace-integrations'
import {
	deleteWorkspacesWorkspaceId,
	getGetWorkspacesMeQueryKey,
	type getWorkspacesMeResponse,
	patchWorkspacesWorkspaceId,
	useDeleteWorkspacesWorkspaceIdMembersMemberId,
	useGetWorkspacesWorkspaceIdMembers,
	usePostWorkspacesWorkspaceIdMembers,
} from '#/api/workspaces/workspaces'
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from '#/components/ui/dialog'
import { WorkspaceMissing } from '#/components/workspace-missing'
import { AbilityContext, Can } from '#/lib/ability-context'
import { errorMessage } from '#/lib/api-client'
import { clientEnv } from '#/lib/env'
import { useWorkspace } from '#/lib/workspace-context'

function buildDiscordAuthUrl(workspaceId: string): string {
	const params = new URLSearchParams({
		client_id: clientEnv.VITE_CLIENT_ID,
		scope: 'bot applications.commands',
		permissions: '68608',
		redirect_uri: `${window.location.origin}/discord/callback`,
		response_type: 'code',
		state: workspaceId,
	})
	return `https://discord.com/oauth2/authorize?${params.toString()}`
}

const searchSchema = z.object({
	discord_connected: z.coerce.boolean().optional(),
	discord_error: z.string().optional(),
})

export const Route = createFileRoute('/_dashboard/settings')({
	validateSearch: searchSchema,
	head: () => ({
		meta: [
			{ title: 'Workspace Settings — Cervo' },
			{ name: 'description', content: 'Workspace settings' },
		],
	}),
	component: SettingsPage,
})

function SectionLabel({ children }: { children: React.ReactNode }) {
	return (
		<span className="font-mono text-[11px] font-semibold tracking-[0.5px] text-[#6a6a6a]">
			{children}
		</span>
	)
}

function FieldLabel({
	children,
	description,
	htmlFor,
}: {
	children: React.ReactNode
	description?: string
	htmlFor?: string
}) {
	return (
		<div className="flex flex-col gap-1">
			<label
				htmlFor={htmlFor}
				className="font-mono text-[13px] font-semibold tracking-[0.5px] text-foreground"
			>
				{children}
			</label>
			{description && (
				<span className="font-mono text-[11px] leading-relaxed text-[#6a6a6a]">
					{description}
				</span>
			)}
		</div>
	)
}

const ROLE_STYLE = {
	owner: {
		text: 'text-[#00FF88]',
		bg: 'bg-[#00FF8820]',
		initial: 'text-[#00FF88]',
	},
	editor: {
		text: 'text-[#60A5FA]',
		bg: 'bg-[#60A5FA15]',
		initial: 'text-[#60A5FA]',
	},
	viewer: {
		text: 'text-[#8a8a8a]',
		bg: 'bg-[#141414]',
		initial: 'text-[#8a8a8a]',
	},
} as const

function MemberRow({
	member,
	onRemove,
}: {
	member: GetWorkspacesWorkspaceIdMembers200MembersItem
	onRemove?: (memberId: string) => void
}) {
	const initial = (member.name ?? member.email ?? '?')[0].toUpperCase()
	const isOwner = member.role === 'owner'
	const style = ROLE_STYLE[member.role]

	return (
		<div className="flex items-center justify-between gap-3 px-5 py-4">
			<div className="flex min-w-0 items-center gap-3">
				<div className="flex size-8 shrink-0 items-center justify-center bg-[#1A1A1A]">
					<span
						className={`font-mono text-[12px] font-semibold ${style.initial}`}
					>
						{initial}
					</span>
				</div>
				<div className="flex min-w-0 flex-col gap-0.5">
					<span className="font-mono text-[13px] font-semibold tracking-[0.5px] text-foreground">
						{member.name ?? member.username ?? 'Unknown'}
					</span>
					<span className="break-all font-mono text-[11px] tracking-[0.5px] text-[#6a6a6a]">
						{member.email ?? ''}
					</span>
				</div>
			</div>
			<div className="flex shrink-0 items-center gap-3">
				<div className={`flex items-center px-2 py-1 ${style.bg}`}>
					<span
						className={`font-mono text-[9px] font-bold tracking-[0.5px] ${style.text}`}
					>
						{member.role.toUpperCase()}
					</span>
				</div>
				{!isOwner && (
					<Can I="manage" a="Member">
						<button
							type="button"
							aria-label={`Remove ${member.name ?? member.email ?? 'member'}`}
							onClick={() => onRemove?.(member.id)}
							className="flex size-11 items-center justify-center border border-transparent text-[#6a6a6a] outline-none transition-colors hover:text-[#FF4444] focus-visible:border-primary"
						>
							<Trash2 className="size-3.5" />
						</button>
					</Can>
				)}
			</div>
		</div>
	)
}

function RoleDropdown({
	value,
	onChange,
}: {
	value: 'viewer' | 'editor'
	onChange: (role: 'viewer' | 'editor') => void
}) {
	const [open, setOpen] = useState(false)
	const ref = useRef<HTMLDivElement>(null)

	useEffect(() => {
		const handler = (e: MouseEvent) => {
			if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
		}
		document.addEventListener('mousedown', handler)
		return () => document.removeEventListener('mousedown', handler)
	}, [])

	const style = ROLE_STYLE[value]

	return (
		<div className="relative" ref={ref}>
			<button
				type="button"
				aria-label={`Role of the person to invite: ${value}`}
				aria-expanded={open}
				onClick={() => setOpen(o => !o)}
				className="flex h-11 items-center justify-between gap-3 border border-[#2f2f2f] bg-[#141414] px-3 outline-none transition-colors hover:border-primary focus-visible:border-primary"
			>
				<span
					className={`font-mono text-[11px] font-bold tracking-[0.5px] ${style.text}`}
				>
					{value.toUpperCase()}
				</span>
				<ChevronDown className="size-3 text-[#6a6a6a]" />
			</button>

			{open && (
				<div className="absolute right-0 top-full z-50 mt-px w-36 border border-[#2f2f2f] bg-[#141414]">
					{(['viewer', 'editor'] as const).map(role => {
						const isActive = role === value
						const rs = ROLE_STYLE[role]
						return (
							<button
								key={role}
								type="button"
								onClick={() => {
									onChange(role)
									setOpen(false)
								}}
								aria-pressed={isActive}
								className={`flex h-11 w-full items-center justify-between border border-transparent px-3 outline-none transition-colors focus-visible:border-primary ${
									isActive ? 'bg-[#00FF8810]' : 'hover:bg-[#1A1A1A]'
								}`}
							>
								<span
									className={`font-mono text-[11px] font-bold tracking-[0.5px] ${rs.text}`}
								>
									{role.toUpperCase()}
								</span>
								{isActive && <Check className="size-3 text-primary" />}
							</button>
						)
					})}
				</div>
			)}
		</div>
	)
}

const trimmed = (text: string) => text.trim()

/**
 * A form field over a value that can change elsewhere. It shows what the API
 * has until the person changes it. `sent` gives what a save would send for a
 * value, and two values that are sent the same are no change. After a save
 * the form drops what was changed with `set(null)`.
 */
function useDraft<T>(api: T, sent: (value: T) => T = value => value) {
	const [draft, setDraft] = useState<T | null>(null)
	const [seen, setSeen] = useState(api)
	if (seen !== api) {
		setSeen(api)
		// The API's value changed. A draft that said the same as the old value
		// was no change, so the field follows the API: the person put the field
		// back.
		if (draft !== null && sent(draft) === sent(seen)) setDraft(null)
	}
	const value = draft ?? api
	return { value, changed: sent(value) !== sent(api), set: setDraft }
}

type Workspaces = GetWorkspacesMe200WorkspacesItem[]

/**
 * Changes the cached list of workspaces by what the API just answered. The
 * list is read again after it, but the page has to be right also when that
 * read fails.
 */
function changeCachedWorkspaces(
	queryClient: QueryClient,
	change: (workspaces: Workspaces) => Workspaces
) {
	queryClient.setQueryData<getWorkspacesMeResponse>(
		getGetWorkspacesMeQueryKey(),
		list =>
			list?.status === 200
				? {
						...list,
						data: { ...list.data, workspaces: change(list.data.workspaces) },
					}
				: list
	)
}

function WorkspaceDetails() {
	const { workspace } = useWorkspace()
	const ability = useAbility(AbilityContext)
	const name = useDraft(workspace?.name ?? '', trimmed)
	const description = useDraft(workspace?.description ?? '', trimmed)
	const isPublic = useDraft(workspace?.isPublic ?? false)
	const [inviteEmail, setInviteEmail] = useState('')
	const [inviteRole, setInviteRole] = useState<'viewer' | 'editor'>('viewer')
	const queryClient = useQueryClient()

	const {
		data: membersData,
		error: membersError,
		refetch: refetchMembers,
	} = useGetWorkspacesWorkspaceIdMembers(workspace?.id ?? '', {
		query: { enabled: !!workspace?.id && !workspace.isPersonal },
	})
	const members = membersData?.status === 200 ? membersData.data.members : []

	const { mutate: removeMember } =
		useDeleteWorkspacesWorkspaceIdMembersMemberId({
			mutation: {
				onSuccess: () => {
					toast.success('Member removed.')
					void refetchMembers()
				},
				onError: error =>
					toast.error(errorMessage(error, 'Failed to remove member.')),
			},
		})

	const { mutate: inviteMember, isPending: isInviting } =
		usePostWorkspacesWorkspaceIdMembers({
			mutation: {
				onError: error =>
					toast.error(errorMessage(error, 'Failed to add this member.')),
			},
		})

	const { mutateAsync: createInviteLink, isPending: isCreatingLink } =
		usePostWorkspacesWorkspaceIdInvites()
	const [inviteLinkUrl, setInviteLinkUrl] = useState<string | null>(null)
	const [showInviteLinkDialog, setShowInviteLinkDialog] = useState(false)

	function handleRemoveMember(memberId: string) {
		if (!workspace) return
		if (!confirm('Remove this member from the workspace?')) return
		removeMember({ workspaceId: workspace.id, memberId })
	}

	function handleInviteMember() {
		if (!workspace || !inviteEmail.trim() || isInviting) return
		const submittedEmail = inviteEmail.trim()
		inviteMember(
			{
				workspaceId: workspace.id,
				data: { email: submittedEmail, role: inviteRole },
			},
			{
				onSuccess: () => {
					toast.success(`${submittedEmail} was added to the workspace.`)
					setInviteEmail('')
					void refetchMembers()
				},
			}
		)
	}

	async function handleCreateInviteLink() {
		if (!workspace || !inviteEmail.trim()) return
		try {
			const result = await createInviteLink({
				workspaceId: workspace.id,
				data: { email: inviteEmail.trim(), role: inviteRole },
			})
			if (result.status !== 201) return
			setInviteLinkUrl(result.data.inviteUrl)
			setShowInviteLinkDialog(true)
			setInviteEmail('')
		} catch (error) {
			toast.error(errorMessage(error, 'Failed to create invite link.'))
		}
	}

	function handleCopyLink() {
		if (!inviteLinkUrl) return
		navigator.clipboard.writeText(inviteLinkUrl).then(
			() => toast.success('Invite link copied!'),
			() => toast.error('Could not copy. Select the link and copy it.')
		)
	}

	const { data: integrationsData } = useGetWorkspacesWorkspaceIdIntegrations(
		workspace?.id ?? '',
		{ query: { enabled: !!workspace?.id } }
	)

	const integrations =
		integrationsData?.status === 200 ? integrationsData.data.integrations : []
	const discordIntegration = integrations.find(i => i.provider === 'discord')
	const hasDiscord = !!discordIntegration

	const { mutate: disconnectDiscord, isPending: isDisconnecting } =
		useDeleteWorkspacesWorkspaceIdIntegrationsIntegrationId({
			mutation: {
				onSuccess: () => {
					toast.success('Discord server disconnected.')
					void queryClient.invalidateQueries({
						queryKey: getGetWorkspacesWorkspaceIdIntegrationsQueryKey(
							workspace?.id ?? ''
						),
					})
				},
				onError: error =>
					toast.error(
						errorMessage(error, 'Failed to disconnect Discord server.')
					),
			},
		})

	const { mutate: updateWorkspace, isPending: isSaving } = useMutation({
		mutationFn: (data: PatchWorkspacesWorkspaceIdBody) =>
			patchWorkspacesWorkspaceId(workspace?.id ?? '', data),
		// The answer is what the API has now, so the form compares with it also
		// when the list cannot be read again. The workspace is not selected: the
		// person can have chosen another one while the save was on its way.
		onSuccess: async answer => {
			if (answer.status === 200) {
				const saved = answer.data.workspace
				changeCachedWorkspaces(queryClient, all =>
					all.map(ws => (ws.id === saved.id ? { ...ws, ...saved } : ws))
				)
			}
			await queryClient.invalidateQueries({
				queryKey: getGetWorkspacesMeQueryKey(),
			})
			// Every change was saved, so every field follows the API again, also
			// one that changed elsewhere before the list was read.
			name.set(null)
			description.set(null)
			isPublic.set(null)
			toast.success('Workspace updated.')
		},
		onError: error =>
			toast.error(errorMessage(error, 'Failed to update workspace.')),
	})

	const { mutate: deleteWorkspace, isPending: isDeleting } = useMutation({
		mutationFn: (id: string) => deleteWorkspacesWorkspaceId(id),
		// The workspace leaves the cached list, so the page leaves it also when
		// the list cannot be read again. No workspace is selected here either:
		// the active one becomes the first of the rest by itself.
		onSuccess: async (_answer, id) => {
			changeCachedWorkspaces(queryClient, all => all.filter(ws => ws.id !== id))
			await queryClient.invalidateQueries({
				queryKey: getGetWorkspacesMeQueryKey(),
			})
			toast.success('Workspace deleted.')
		},
		onError: error =>
			toast.error(errorMessage(error, 'Failed to delete workspace.')),
	})

	if (!workspace) return null

	const hasChanges = name.changed || description.changed || isPublic.changed
	// Nothing changes in this form while its save is on its way: a change made
	// then would be compared with a value that is about to change.
	const isLocked =
		workspace.isPersonal || !ability.can('update', 'Workspace') || isSaving

	function handleSave() {
		const payload: PatchWorkspacesWorkspaceIdBody = {}
		if (name.changed) payload.name = name.value.trim()
		if (description.changed)
			payload.description = description.value.trim() || null
		if (isPublic.changed) payload.isPublic = isPublic.value
		updateWorkspace(payload)
	}

	function handleDeleteWorkspace() {
		if (!workspace) return
		if (!confirm(`Delete "${workspace.name}"? This cannot be undone.`)) return
		deleteWorkspace(workspace.id)
	}

	return (
		<div className="flex max-w-2xl flex-col gap-10">
			{/* GENERAL */}
			<div className="flex flex-col gap-4">
				<SectionLabel>GENERAL</SectionLabel>
				<div className="border border-[#2f2f2f] bg-[#0A0A0A] p-6">
					<div className="flex flex-col gap-6">
						{workspace.isPersonal && (
							<p className="font-mono text-[12px] leading-relaxed text-[#8a8a8a]">
								This is your personal workspace. Using this workspace you can
								search links across all workspaces you belong to.
							</p>
						)}

						{/* Name */}
						<div className="flex flex-col gap-2">
							<FieldLabel
								htmlFor="workspace-name"
								description="Displayed to all workspace members."
							>
								Workspace Name
							</FieldLabel>
							<input
								id="workspace-name"
								value={name.value}
								disabled={isLocked}
								onChange={e => name.set(e.target.value)}
								placeholder="Workspace name..."
								className="h-11 border border-[#2f2f2f] bg-[#141414] px-3.5 font-mono text-[13px] font-medium text-foreground outline-none transition-colors placeholder:text-[#6a6a6a] disabled:cursor-not-allowed disabled:opacity-50 hover:border-primary focus:border-primary disabled:hover:border-[#2f2f2f]"
							/>
						</div>

						{/* Description */}
						<div className="flex flex-col gap-2">
							<FieldLabel
								htmlFor="workspace-description"
								description="A short description of what this workspace is for."
							>
								Description
							</FieldLabel>
							<textarea
								id="workspace-description"
								value={description.value}
								disabled={isLocked}
								onChange={e => description.set(e.target.value)}
								placeholder="Optional description..."
								rows={3}
								className="resize-none border border-[#2f2f2f] bg-[#141414] px-3.5 py-3 font-mono text-[13px] font-medium text-foreground outline-none transition-colors placeholder:text-[#6a6a6a] disabled:cursor-not-allowed disabled:opacity-50 hover:border-primary focus:border-primary disabled:hover:border-[#2f2f2f]"
							/>
						</div>

						{/* Visibility */}
						<div className="flex items-center justify-between gap-4">
							<div className="flex flex-col gap-1">
								<FieldLabel>Visibility</FieldLabel>
								<span className="font-mono text-[11px] leading-relaxed text-[#6a6a6a]">
									{isPublic.value
										? 'Anyone with the workspace ID can find it.'
										: 'Only members you invite can access this workspace.'}
								</span>
							</div>
							<button
								type="button"
								disabled={isLocked}
								onClick={() => isPublic.set(!isPublic.value)}
								className={`flex h-11 shrink-0 items-center gap-2 border px-4 font-mono text-[11px] font-bold tracking-[0.5px] outline-none transition-colors focus-visible:border-foreground disabled:cursor-not-allowed disabled:opacity-50 ${
									isPublic.value
										? 'border-primary bg-primary/[0.06] text-primary hover:bg-primary/[0.12]'
										: 'border-[#2f2f2f] bg-[#141414] text-[#8a8a8a] hover:border-primary hover:text-foreground'
								}`}
							>
								{isPublic.value ? (
									<Globe className="size-3.5" />
								) : (
									<Lock className="size-3.5" />
								)}
								{isPublic.value ? 'PUBLIC' : 'PRIVATE'}
							</button>
						</div>

						{/* Save */}
						{!workspace.isPersonal && (
							<Can I="update" a="Workspace">
								<div className="flex justify-end">
									<button
										type="button"
										onClick={handleSave}
										disabled={!hasChanges || isSaving}
										className="flex h-11 items-center border border-[#00FF88] bg-[#00FF88] px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-[#0C0C0C] outline-none transition-colors focus-visible:border-foreground disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[#00E07A]"
									>
										{isSaving ? 'SAVING...' : 'SAVE CHANGES'}
									</button>
								</div>
							</Can>
						)}
					</div>
				</div>
			</div>

			{/* MEMBERS */}
			{!workspace.isPersonal && (
				<div className="flex flex-col gap-4">
					<SectionLabel>MEMBERS</SectionLabel>
					<div className="border border-[#2f2f2f] bg-[#0A0A0A] divide-y divide-[#2f2f2f]">
						{membersError && (
							<p
								role="alert"
								className="px-5 py-4 font-mono text-[12px] leading-relaxed text-[#FF4444]"
							>
								{errorMessage(
									membersError,
									'Could not load the members. Reload the page.'
								)}
							</p>
						)}
						{!membersError && members.length === 0 && (
							<div className="h-16 animate-pulse" />
						)}
						{/* Members that were loaded stay when a later check fails. */}
						{members.map(m => (
							<MemberRow key={m.id} member={m} onRemove={handleRemoveMember} />
						))}
					</div>
					<Can I="manage" a="Member">
						<div className="flex flex-wrap gap-2">
							<input
								type="email"
								aria-label="Email of the person to invite"
								value={inviteEmail}
								onChange={e => setInviteEmail(e.target.value)}
								onKeyDown={e => {
									if (e.key === 'Enter') handleInviteMember()
								}}
								placeholder="Invite by email..."
								className="h-11 min-w-48 flex-1 border border-[#2f2f2f] bg-[#141414] px-3.5 font-mono text-[13px] font-medium text-foreground outline-none transition-colors placeholder:text-[#6a6a6a] hover:border-primary focus:border-primary"
							/>
							<RoleDropdown value={inviteRole} onChange={setInviteRole} />
							<button
								type="button"
								onClick={handleInviteMember}
								disabled={!inviteEmail.trim() || isInviting}
								className="flex h-11 items-center border border-sidebar-border bg-[#141414] px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-foreground outline-none transition-colors hover:border-primary focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-40"
							>
								{isInviting ? 'INVITING...' : 'INVITE'}
							</button>
							<button
								type="button"
								onClick={() => void handleCreateInviteLink()}
								disabled={!inviteEmail.trim() || isCreatingLink}
								title="Generate a shareable invite link"
								className="flex h-11 items-center gap-1.5 border border-primary bg-primary/[0.06] px-4 font-mono text-[11px] font-bold tracking-[0.5px] text-primary outline-none transition-colors hover:bg-primary/[0.12] focus-visible:border-foreground disabled:cursor-not-allowed disabled:opacity-40"
							>
								<Link className="size-3.5" />
								{isCreatingLink ? 'CREATING...' : 'COPY LINK'}
							</button>
						</div>
					</Can>

					<Dialog
						open={showInviteLinkDialog}
						onOpenChange={setShowInviteLinkDialog}
					>
						<DialogContent
							showCloseButton={false}
							className="border-[#2f2f2f] bg-[#0A0A0A] p-0"
						>
							<div className="flex min-w-0 flex-col">
								{/* Header */}
								<div className="flex items-center gap-3 border-b border-[#2f2f2f] px-6 py-5">
									<div className="flex size-9 items-center justify-center bg-primary/[0.08]">
										<Link className="size-4 text-primary" />
									</div>
									<div className="flex flex-col gap-0.5">
										<DialogTitle className="font-mono text-[13px] font-semibold tracking-[0.5px] text-foreground">
											Invite Link Ready
										</DialogTitle>
										<DialogDescription className="font-mono text-[11px] text-[#6a6a6a]">
											Expires in 7 days · email-bound
										</DialogDescription>
									</div>
								</div>

								{/* Link */}
								<div className="flex flex-col gap-3 px-6 py-5">
									<div className="flex gap-2">
										<div className="flex h-11 min-w-0 flex-1 items-center overflow-hidden border border-[#2f2f2f] bg-[#141414] px-3.5">
											<span className="truncate font-mono text-[12px] text-[#8a8a8a] select-all">
												{inviteLinkUrl ?? ''}
											</span>
										</div>
										<button
											type="button"
											onClick={handleCopyLink}
											className="flex h-11 shrink-0 items-center gap-1.5 border border-[#00FF88] bg-[#00FF88] px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-[#0C0C0C] outline-none transition-colors hover:bg-[#00E07A] focus-visible:border-foreground"
										>
											<Copy className="size-3.5" />
											COPY
										</button>
									</div>
									<p className="font-mono text-[11px] leading-relaxed text-[#6a6a6a]">
										Only the person with the matching email can use this link.
										Share it directly — it won't work for anyone else.
									</p>
								</div>

								{/* Footer */}
								<div className="flex justify-end border-t border-[#2f2f2f] px-6 py-4">
									<button
										type="button"
										onClick={() => setShowInviteLinkDialog(false)}
										className="flex h-11 items-center border border-[#2f2f2f] bg-[#141414] px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-[#8a8a8a] outline-none transition-colors hover:border-primary hover:text-foreground focus-visible:border-primary"
									>
										DONE
									</button>
								</div>
							</div>
						</DialogContent>
					</Dialog>
				</div>
			)}

			{/* INTEGRATIONS */}
			<div className="flex flex-col gap-4">
				<SectionLabel>INTEGRATIONS</SectionLabel>
				<div className="border border-[#2f2f2f] bg-[#0A0A0A] divide-y divide-[#2f2f2f]">
					{/* Discord: on a narrow screen the controls go under the text */}
					<div className="flex flex-wrap items-center gap-3 p-5">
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
									? discordIntegration?.providerName
										? `Connected to ${discordIntegration.providerName}`
										: 'Your Discord server is linked to this workspace'
									: 'Save links shared in your Discord server channels'}
							</span>
						</div>
						<div className="flex items-center gap-2">
							{hasDiscord && (
								<div className="flex h-11 items-center border border-[#00FF8830] bg-[#00FF8808] px-4">
									<span className="font-mono text-[11px] font-bold tracking-[0.5px] text-[#00FF88]">
										CONNECTED
									</span>
								</div>
							)}
							<Can I="manage" a="Workspace">
								{hasDiscord ? (
									<button
										type="button"
										onClick={() =>
											discordIntegration &&
											disconnectDiscord({
												workspaceId: workspace?.id ?? '',
												integrationId: discordIntegration.id,
											})
										}
										disabled={isDisconnecting}
										className="flex h-11 items-center border border-[#3a1a1a] bg-[#0A0A0A] px-4 font-mono text-[11px] font-bold tracking-[0.5px] text-[#FF4444] outline-none transition-colors hover:border-[#FF4444] focus-visible:border-[#FF4444] disabled:cursor-not-allowed disabled:opacity-40"
									>
										{isDisconnecting ? 'DISCONNECTING...' : 'DISCONNECT'}
									</button>
								) : (
									<button
										type="button"
										onClick={() => {
											window.location.href = buildDiscordAuthUrl(workspace.id)
										}}
										className="flex h-11 items-center border border-sidebar-border bg-[#141414] px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-foreground outline-none transition-colors hover:border-primary focus-visible:border-primary"
									>
										CONNECT
									</button>
								)}
							</Can>
						</div>
					</div>

					{/* Slack — coming soon */}
					<div className="flex items-center gap-3 p-5 opacity-50">
						<div className="flex size-9 items-center justify-center bg-[#4A154B]">
							<span className="font-mono text-base font-bold text-white">
								S
							</span>
						</div>
						<div className="flex flex-1 flex-col gap-0.5">
							<span className="font-mono text-[13px] font-semibold tracking-[0.5px] text-foreground">
								Slack
							</span>
							<span className="font-mono text-[11px] text-[#6a6a6a]">
								Save links from your Slack workspace channels
							</span>
						</div>
						<div className="flex h-11 items-center border border-[#2f2f2f] bg-[#141414] px-4">
							<span className="font-mono text-[11px] font-bold tracking-[0.5px] text-[#6a6a6a]">
								COMING SOON
							</span>
						</div>
					</div>
				</div>
			</div>

			{/* DANGER ZONE */}
			{!workspace.isPersonal && (
				<Can I="delete" a="Workspace">
					<div className="flex flex-col gap-4">
						<SectionLabel>DANGER ZONE</SectionLabel>
						<div className="border border-[#3a1a1a] bg-[#0A0A0A] p-5">
							<div className="flex flex-col gap-3">
								<span className="font-mono text-[13px] font-semibold text-foreground">
									Delete workspace
								</span>
								<p className="font-mono text-[12px] leading-relaxed text-[#6a6a6a]">
									Permanently delete this workspace and all its data. This
									cannot be undone.
								</p>
								<button
									type="button"
									onClick={handleDeleteWorkspace}
									disabled={isDeleting}
									className="flex h-11 w-fit cursor-pointer items-center gap-2 border border-[#FF4444] bg-[#FF4444] px-4 font-mono text-[11px] font-bold tracking-[0.5px] text-white outline-none transition-colors hover:bg-[#E63C3C] focus-visible:border-foreground active:bg-[#CC3333] disabled:cursor-not-allowed disabled:opacity-40"
								>
									<Trash2 className="size-3.5" />
									{isDeleting ? 'DELETING...' : 'DELETE WORKSPACE'}
								</button>
							</div>
						</div>
					</div>
				</Can>
			)}
		</div>
	)
}

function SettingsPage() {
	const { workspace, error, hasNone } = useWorkspace()
	const { discord_connected, discord_error } = Route.useSearch()
	const navigate = useNavigate()
	const handledRef = useRef(false)

	useEffect(() => {
		if (handledRef.current) return
		if (discord_connected) {
			handledRef.current = true
			toast.success('Discord server connected.')
			void navigate({ to: '/settings', replace: true })
		}
		if (discord_error) {
			handledRef.current = true
			const messages: Record<string, string> = {
				cancelled: 'Discord authorization was cancelled.',
				missing_data: 'Missing Discord authorization data.',
				already_connected: 'This Discord server is already connected.',
				failed: 'Failed to connect Discord server.',
			}
			console.error('[settings] discord integration error', { discord_error })
			toast.error(messages[discord_error] ?? 'Something went wrong.')
			void navigate({ to: '/settings', replace: true })
		}
	}, [discord_connected, discord_error, navigate])

	return (
		<div className="flex h-full flex-col gap-10 p-8 md:px-10">
			{/* Header */}
			<div className="flex flex-col gap-3">
				<h1 className="font-heading text-[42px] font-bold leading-none tracking-tight text-foreground">
					Workspace Settings
				</h1>
				<p className="font-mono text-[14px] text-[#8a8a8a]">
					Manage workspace members and integrations.
				</p>
			</div>

			{workspace && <WorkspaceDetails key={workspace.id} />}
			{!workspace && !error && !hasNone && (
				<div className="h-11 animate-pulse border border-sidebar-border bg-[#141414]" />
			)}
			{!workspace && <WorkspaceMissing />}
		</div>
	)
}
