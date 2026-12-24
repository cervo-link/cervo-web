/**
 * Opens an address of this app with a full page load. The pages that change
 * who is signed in end with it: the next page reads the session anew and
 * starts without the cached data of the person before.
 */
export function loadPage(href: string) {
	window.location.assign(href)
}
