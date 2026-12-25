/**
 * Opens an address of this app with a full page load. The pages that change
 * who is signed in end with it: the next page reads the session anew and
 * starts without the cached data of the person before.
 */
export function loadPage(href: string) {
	// The Back button can bring this page back as it was left (the browser's
	// back/forward cache), with that data on it. Load it again instead.
	window.addEventListener('pageshow', event => {
		if (event.persisted) window.location.reload()
	})
	window.location.assign(href)
}
