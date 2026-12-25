import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { formatDistanceToNowStrict } from 'date-fns'
import { Link2, Search, SearchX, X } from 'lucide-react'
import { parseAsString, useQueryState } from 'nuqs'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useGetBookmarks, usePostBookmarks } from '#/api/bookmarks/bookmarks'
import { useGetMembersMe } from '#/api/members/members'
import { LinkDetailView } from '#/components/LinkDetailView'
import { LinkListItem } from '#/components/LinkListItem'
import { Input } from '#/components/ui/input'
import { Separator } from '#/components/ui/separator'
import { WorkspaceMissing } from '#/components/workspace-missing'
import { useDebouncedValue } from '#/hooks/use-debounced-value'
import { useIsOnline } from '#/hooks/use-is-online'
import { Can } from '#/lib/ability-context'
import { errorMessage } from '#/lib/api-client'
import { useWorkspace } from '#/lib/workspace-context'

export const Route = createFileRoute('/_dashboard/links')({
	head: () => ({
		meta: [
			{ title: 'Links — Cervo' },
			{
				name: 'description',
				content: 'Your bookmarks, organized',
			},
		],
	}),
	component: LinksPage,
})

function timeAgo(dateStr: string): string {
	return formatDistanceToNowStrict(new Date(dateStr), { addSuffix: true })
}

// Every search costs an embedding and a model call at the API. So a search
// waits until typing stops, and a text is not searched again while its answer
// is this recent: not when the page is opened again, and not when the same
// text is typed again. For this long after the page saved a link no answer
// counts as recent, so a search finds the link once it is processed.
// shortcut: a link saved elsewhere (the bot, another tab) can be missing from
// a repeated search for this long, refetch when the API can say what changed
const SEARCH_DELAY_MS = 300
const SEARCH_FRESH_MS = 60_000
// When this browser last saved a link. It is kept next to the answers it is
// compared with, so it is still known after the page was left and opened again.
const LAST_SAVE = ['links', 'last-save']

function resultsLabel(isWaiting: boolean, count: number): string {
	if (isWaiting) return 'Searching...'
	return count === 1 ? '1 result found' : `${count} results found`
}

function LinksPage() {
	const [searchValue, setSearchValue] = useQueryState(
		'q',
		parseAsString.withDefault('')
	)
	const [linkId, setLinkId] = useQueryState('id', parseAsString)
	const [selectedIndex, setSelectedIndex] = useState(0)
	const [saveUrl, setSaveUrl] = useState('')
	const inputRef = useRef<HTMLInputElement>(null)
	const saveInputRef = useRef<HTMLInputElement>(null)
	const listRef = useRef<HTMLDivElement>(null)

	const { data: membersData, error: memberLoadError } = useGetMembersMe()
	const { workspace, error: workspaceError, hasNone } = useWorkspace()
	const isOnline = useIsOnline()
	const queryClient = useQueryClient()
	const member =
		membersData?.status === 200 ? (membersData.data.member ?? null) : null
	// A later check that fails does not make a known member unknown.
	const memberError = member ? null : memberLoadError

	const typedText = searchValue.trim()
	const searchText = useDebouncedValue(typedText, SEARCH_DELAY_MS)
	const isSearching = typedText.length > 0

	const canSearch = !!member && !!workspace
	// No search will run until the page is loaded again or a workspace exists.
	const cannotSearch = !!memberError || !!workspaceError || hasNone
	const {
		data: bookmarksRaw,
		isFetching,
		isPaused,
		error: searchError,
	} = useGetBookmarks(
		{
			workspaceId: workspace?.id ?? '',
			memberId: member?.id ?? '',
			text: searchText,
			limit: 20,
		},
		{
			query: {
				enabled: searchText.length > 0 && canSearch,
				staleTime: () => {
					const savedAt = queryClient.getQueryData<number>(LAST_SAVE) ?? 0
					return Date.now() - savedAt < SEARCH_FRESH_MS ? 0 : SEARCH_FRESH_MS
				},
				refetchOnWindowFocus: false,
				refetchOnReconnect: false,
			},
		}
	)
	const results = bookmarksRaw?.status === 200 ? bookmarksRaw.data : undefined
	const bookmarks = results ?? []

	// Offline, a request waits for the connection instead of failing.
	const isOffline = !isOnline && !results && !cannotSearch
	// A paused search has not run. It stays paused for a moment after the
	// connection is back, because what was saved offline is sent first.
	const hasNotRun = isPaused && !results
	// Nothing was searched yet while the member and the workspace are unknown.
	const isWaiting =
		!cannotSearch &&
		!isOffline &&
		(!canSearch || isFetching || hasNotRun || typedText !== searchText)
	// A failed search is not "no matches". Results already on the page stay.
	const searchFailed = isSearching && !isWaiting && !isOffline && !results
	const failure = memberError ?? (searchFailed ? searchError : null)
	const showsSearch = !failure && !cannotSearch && !isOffline

	const { mutate: saveBookmark, isPending: isSaving } = usePostBookmarks({
		mutation: {
			// Here and not in `handleSave`: these run also when the person left
			// the page before the save was answered.
			onSuccess: () => {
				queryClient.setQueryData(LAST_SAVE, Date.now())
				toast.success('Link saved!')
			},
			onError: error => {
				toast.error(
					errorMessage(
						error,
						'Failed to save link. Check the address and try again.'
					)
				)
			},
		},
	})

	function handleSave() {
		const url = saveUrl.trim()
		if (!url || !member || !workspace || isSaving) return
		saveBookmark(
			{ data: { url, memberId: member.id, workspaceId: workspace.id } },
			{
				onSuccess: () => {
					setSaveUrl('')
					saveInputRef.current?.focus()
				},
			}
		)
	}

	function handleClear() {
		void setSearchValue(null)
		inputRef.current?.focus()
	}

	const handleItemClick = useCallback(
		(id: string) => {
			void setLinkId(id)
		},
		[setLinkId]
	)

	const handleKeyDown = useCallback(
		(e: KeyboardEvent) => {
			if (bookmarks.length === 0) return

			const hasOpenPopover = document.querySelector(
				"[data-state='open'][data-radix-popper-content-wrapper], [data-state='open'][role='menu']"
			)
			if (hasOpenPopover) return

			if (e.key === 'ArrowDown') {
				e.preventDefault()
				setSelectedIndex(prev => (prev >= bookmarks.length - 1 ? 0 : prev + 1))
				return
			}

			if (e.key === 'ArrowUp') {
				e.preventDefault()
				setSelectedIndex(prev => (prev <= 0 ? bookmarks.length - 1 : prev - 1))
				return
			}

			if (e.key === 'Enter') {
				const active = document.activeElement
				const isOnInput = active === inputRef.current
				const isOnInteractive =
					active instanceof HTMLButtonElement ||
					active instanceof HTMLAnchorElement
				const isOnListItem = active?.closest('[data-link-list-item]')

				if (isOnInput) return
				if (isOnInteractive && !isOnListItem) return

				e.preventDefault()
				const bookmark = bookmarks[selectedIndex]
				if (bookmark) handleItemClick(bookmark.id)
			}
		},
		[selectedIndex, handleItemClick, bookmarks]
	)

	useEffect(() => {
		document.addEventListener('keydown', handleKeyDown)
		return () => document.removeEventListener('keydown', handleKeyDown)
	}, [handleKeyDown])

	const selectedBookmark = linkId
		? bookmarks.find(b => b.id === linkId)
		: undefined

	if (selectedBookmark) {
		return (
			<LinkDetailView
				bookmark={selectedBookmark}
				savedByYou={selectedBookmark.memberId === member?.id}
				onBack={() => void setLinkId(null)}
			/>
		)
	}

	return (
		<div className="flex h-full flex-col gap-8 p-8 md:px-10">
			<div className="flex max-w-7xl flex-col gap-8">
				<h1 className="font-heading text-4xl font-bold tracking-tight text-foreground">
					Links
				</h1>

				<div className="flex flex-col gap-4">
					<Can I="manage" a="Link">
						<div className="flex gap-2">
							<div className="group/save relative flex-1">
								<Link2 className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within/save:text-primary" />
								<Input
									ref={saveInputRef}
									aria-label="URL to save"
									value={saveUrl}
									onChange={e => setSaveUrl(e.target.value)}
									onKeyDown={e => {
										if (e.key === 'Enter') handleSave()
									}}
									placeholder="Paste a URL to save..."
									className="h-11 border-sidebar-border bg-[#0A0A0A] pl-10 font-mono text-[13px] font-medium text-foreground transition-colors placeholder:text-muted-foreground hover:border-primary focus-visible:border-primary focus-visible:ring-0"
								/>
							</div>
							<button
								type="button"
								onClick={handleSave}
								disabled={!saveUrl.trim() || isSaving || !member || !workspace}
								className="h-11 border border-sidebar-border bg-[#141414] px-5 font-mono text-[13px] font-medium text-foreground outline-none transition-colors hover:border-primary focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-40"
							>
								{isSaving ? 'Saving...' : 'Save'}
							</button>
						</div>
					</Can>
					<div className="group/search relative">
						<Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within/search:text-primary" />
						<Input
							ref={inputRef}
							aria-label="Search your links"
							value={searchValue}
							onChange={e => setSearchValue(e.target.value)}
							onKeyDown={e => {
								if (e.key !== 'Escape') return
								if (!searchValue) return
								void setSearchValue(null)
							}}
							placeholder="Search your links..."
							className="h-11 border-sidebar-border bg-[#0A0A0A] pl-10 pr-12 font-mono text-[13px] font-medium text-foreground transition-colors placeholder:text-muted-foreground hover:border-primary focus-visible:border-primary focus-visible:ring-0"
						/>
						{searchValue.length > 0 && (
							<button
								type="button"
								aria-label="Clear search"
								onClick={handleClear}
								className="absolute right-0 top-0 flex size-11 items-center justify-center border border-transparent text-[#8a8a8a] outline-none transition-colors hover:text-foreground focus-visible:border-primary"
							>
								<X className="size-4" />
							</button>
						)}
					</div>
				</div>

				<div className="flex flex-1 flex-col gap-2">
					{failure && (
						<p
							role="alert"
							className="py-24 text-center font-mono text-[13px] leading-relaxed text-[#FF4444]"
						>
							{errorMessage(
								failure,
								memberError
									? 'Could not load your account. Reload the page to try again.'
									: 'The search failed. Try again in a moment.'
							)}
						</p>
					)}

					{/* One reason at a time: the member's comes first. */}
					{!failure && <WorkspaceMissing />}

					{isSearching && isOffline && (
						<output className="py-24 text-center font-mono text-[13px] leading-relaxed text-[#8a8a8a]">
							You are offline. The search runs when the connection is back.
						</output>
					)}

					{isSearching && showsSearch && (
						<span
							aria-live="polite"
							className="font-mono text-[11px] font-medium tracking-[0.5px] text-[#6a6a6a]"
						>
							{resultsLabel(isWaiting, bookmarks.length)}
						</span>
					)}

					{isSearching && bookmarks.length > 0 && (
						<div ref={listRef} className="flex flex-col">
							{bookmarks.map((bookmark, index) => (
								<div key={bookmark.id}>
									{index > 0 && <Separator className="bg-[#2f2f2f]" />}
									<LinkListItem
										title={bookmark.title ?? bookmark.url}
										description={
											bookmark.matchedBecause ?? bookmark.description ?? ''
										}
										url={bookmark.url}
										tag={bookmark.tags?.[0] ?? 'bookmark'}
										badge={timeAgo(bookmark.createdAt)}
										isSelected={index === selectedIndex}
										onMouseEnter={() => setSelectedIndex(index)}
										onClick={() => handleItemClick(bookmark.id)}
									/>
								</div>
							))}
						</div>
					)}

					{isSearching &&
						showsSearch &&
						!isWaiting &&
						bookmarks.length === 0 && (
							<div className="flex flex-1 flex-col items-center justify-center gap-6 py-24">
								<SearchX className="size-12 text-primary" />
								<div className="flex flex-col items-center gap-2">
									<span className="font-heading text-2xl font-bold text-foreground">
										No Matches Found
									</span>
									<span className="max-w-[400px] text-center font-mono text-[13px] leading-relaxed text-[#8a8a8a]">
										We couldn't find any links matching your search. Try
										different keywords or save a new link.
									</span>
								</div>
							</div>
						)}

					{!isSearching && !failure && !cannotSearch && (
						<div className="flex flex-1 flex-col items-center justify-center gap-6 py-24">
							<Search className="size-12 text-primary" />
							<div className="flex flex-col items-center gap-2">
								<span className="font-heading text-2xl font-bold text-foreground">
									Search your links
								</span>
								<span className="max-w-[400px] text-center font-mono text-[13px] leading-relaxed text-[#8a8a8a]">
									Type anything above to semantically search your saved links.
								</span>
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	)
}
