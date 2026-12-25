import { Link } from '@tanstack/react-router'

function Fallback({
	title,
	children,
}: {
	title: string
	children: React.ReactNode
}) {
	return (
		<div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-center">
			<h1 className="font-heading text-4xl font-bold tracking-tight text-foreground">
				{title}
			</h1>
			<p className="max-w-md font-mono text-[13px] leading-relaxed text-muted-foreground">
				{children}
			</p>
			<Link
				to="/"
				className="flex h-11 items-center border border-sidebar-border px-5 font-mono text-[11px] font-bold tracking-[0.5px] text-foreground no-underline outline-none transition-colors hover:border-primary focus-visible:border-primary"
			>
				BACK TO CERVO
			</Link>
		</div>
	)
}

export function NotFound() {
	return (
		<Fallback title="PAGE NOT FOUND">
			This address does not exist. Check the link, or start again from the home
			page.
		</Fallback>
	)
}

export function RouteError() {
	return (
		<Fallback title="SOMETHING WENT WRONG">
			The page could not be shown. Reload it, or start again from the home page.
		</Fallback>
	)
}
