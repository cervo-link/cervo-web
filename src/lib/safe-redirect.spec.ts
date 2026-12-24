import { describe, expect, it } from 'vitest'
import { safeRedirect } from './safe-redirect'

describe('safeRedirect', () => {
	it.each([
		'/invite/abc',
		'/links?q=react#top',
		'/',
	])('keeps the path %s', path => {
		expect(safeRedirect(path, '/callback')).toBe(path)
	})

	it.each([
		undefined,
		'',
		'links',
		'https://evil.example',
		'//evil.example',
		'/\\evil.example',
		'/\t/evil.example',
		'//',
		'javascript:alert(1)',
		// Paths that only become "//host" once the dot segment is resolved.
		'/.//evil.example',
		'/a/..//evil.example',
		'/%2e//evil.example',
		'/./\\evil.example',
	])('falls back for %j', value => {
		expect(safeRedirect(value, '/callback')).toBe('/callback')
	})
})
