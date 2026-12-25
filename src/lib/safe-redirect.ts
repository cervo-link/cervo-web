const APP = 'http://app.invalid'

/**
 * A path inside this app, or the fallback. The value comes from the URL, so
 * it is parsed the way a browser would: `//host`, `/\host` and a tab in the
 * middle all lead to another site.
 */
export function safeRedirect(
	redirect: string | undefined,
	fallback: string
): string {
	if (!redirect?.startsWith('/')) return fallback
	if (!URL.canParse(redirect, APP)) return fallback

	const url = new URL(redirect, APP)
	if (url.origin !== APP) return fallback
	// "/.//host" stays on this origin here, but its resolved path is "//host":
	// navigating to that would leave the app.
	if (url.pathname.startsWith('//')) return fallback

	return `${url.pathname}${url.search}${url.hash}`
}

/**
 * The address a sign-in or a sign-up ends on. `/callback` makes sure the
 * member exists and then opens `next`, a path inside this app.
 */
export function callbackPath(next: string): string {
	return `/callback?redirect=${encodeURIComponent(next)}`
}
