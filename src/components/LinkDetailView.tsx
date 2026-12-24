import { ArrowLeft, Copy, ExternalLink, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import type { GetBookmarks200Item } from '#/api/cervoAPI.schemas'
import { Badge } from '#/components/ui/badge'
import { Separator } from '#/components/ui/separator'

interface LinkDetailViewProps {
	bookmark: GetBookmarks200Item
	savedByYou: boolean
	onBack: () => void
}

const ICON_BUTTON =
	'flex size-10 items-center justify-center border border-transparent text-[#8a8a8a] outline-none transition-colors hover:border-primary hover:text-foreground focus-visible:border-primary'

function toHref(url: string) {
	return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

function copy(text: string, copied: string) {
	navigator.clipboard.writeText(text).then(
		() => toast(copied),
		() => toast.error('Could not copy to the clipboard.')
	)
}

function Fact({
	label,
	children,
}: {
	label: string
	children: React.ReactNode
}) {
	return (
		<div className="flex items-center gap-2">
			<span className="font-mono text-[11px] text-[#6a6a6a]">{label}</span>
			<span className="font-mono text-[11px] font-bold text-foreground">
				{children}
			</span>
		</div>
	)
}

export function LinkDetailView({
	bookmark,
	savedByYou,
	onBack,
}: LinkDetailViewProps) {
	const href = toHref(bookmark.url)
	const tags = bookmark.tags ?? []

	return (
		<div className="flex h-full flex-col overflow-auto p-8 md:px-10">
			<div className="flex w-full max-w-[900px] flex-col gap-8">
				<div className="flex items-center justify-between">
					<button
						type="button"
						aria-label="Back to results"
						onClick={onBack}
						className={ICON_BUTTON}
					>
						<ArrowLeft className="size-4" />
					</button>

					<div className="flex items-center gap-2">
						<button
							type="button"
							aria-label="Copy URL"
							onClick={() => copy(href, 'URL copied to clipboard')}
							className={ICON_BUTTON}
						>
							<Copy className="size-4" />
						</button>
						<a
							href={href}
							target="_blank"
							rel="noopener noreferrer"
							aria-label="Open link in a new tab"
							className={ICON_BUTTON}
						>
							<ExternalLink className="size-4" />
						</a>
						<button
							type="button"
							aria-label="Copy a link to this page"
							onClick={() =>
								copy(window.location.href, 'Share link copied to clipboard')
							}
							className={ICON_BUTTON}
						>
							<Share2 className="size-4" />
						</button>
					</div>
				</div>

				<div className="flex flex-col gap-3">
					<h1 className="font-heading text-[32px] font-bold leading-tight tracking-tight text-foreground">
						{bookmark.title ?? bookmark.url}
					</h1>

					<a
						href={href}
						target="_blank"
						rel="noopener noreferrer"
						className="font-mono text-[11px] text-[#8a8a8a] transition-colors hover:text-primary"
					>
						{bookmark.url}
					</a>

					{tags.length > 0 && (
						<div className="flex flex-wrap items-center gap-2">
							{tags.map(tag => (
								<Badge
									key={tag}
									variant="outline"
									className="border-[#2f2f2f] font-mono text-[9px] font-bold uppercase tracking-[0.5px] text-[#6a6a6a]"
								>
									{tag}
								</Badge>
							))}
						</div>
					)}
				</div>

				<Separator className="bg-[#2f2f2f]" />

				<div className="flex flex-col gap-5">
					{bookmark.matchedBecause && (
						<div className="border-l-[3px] border-primary bg-primary/[0.06] px-6 py-4">
							<h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.5px] text-primary">
								Why it matched
							</h2>
							<p className="mt-2 font-mono text-[13px] leading-relaxed text-[#8a8a8a]">
								{bookmark.matchedBecause}
							</p>
						</div>
					)}

					<h2 className="font-heading text-lg font-semibold text-primary">
						Summary
					</h2>
					<p className="font-mono text-[13px] leading-relaxed text-[#8a8a8a]">
						{bookmark.description ?? 'This link has no summary yet.'}
					</p>

					<Separator className="bg-[#2f2f2f]" />

					<div className="flex flex-wrap items-center gap-x-8 gap-y-2 pb-8">
						{savedByYou && <Fact label="Saved by">You</Fact>}
						<Fact label="Saved at">
							{new Date(bookmark.createdAt).toLocaleDateString('en-CA')}
						</Fact>
						<Fact label="Source">{bookmark.source}</Fact>
					</div>
				</div>
			</div>
		</div>
	)
}
