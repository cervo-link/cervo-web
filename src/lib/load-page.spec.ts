import { expect, it, vi } from 'vitest'
import { loadPage } from './load-page'

function comeBack(persisted: boolean) {
	window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }))
}

it('loads the address, and loads the page again when Back restores it as it was', () => {
	const location = { assign: vi.fn(), reload: vi.fn() }
	vi.stubGlobal('location', location)

	loadPage('/sign-in')
	expect(location.assign.mock.calls).toEqual([['/sign-in']])

	// A page that the browser loads anew is not touched.
	comeBack(false)
	expect(location.reload).not.toHaveBeenCalled()

	comeBack(true)
	expect(location.reload).toHaveBeenCalledTimes(1)
})
