import { focusManager, onlineManager } from '@tanstack/react-query'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { queryClient } from '#/integrations/tanstack-query/root-provider'

// The devtools panel of the root route throws when it is unmounted
// ("Devtools is not mounted"). Without it every page can be taken down after
// its test, so no page of an earlier test is left to answer a later one.
vi.mock('@tanstack/react-devtools', () => ({ TanStackDevtools: () => null }))

beforeEach(() => {
	queryClient.clear()
	// Node defines a localStorage of its own that does nothing without a file
	// and hides the one of jsdom. The workspace provider reads and writes it.
	vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
	// The sidebar asks whether the screen is narrow; jsdom has no answer.
	vi.stubGlobal('matchMedia', () => ({
		matches: false,
		addEventListener: () => {},
		removeEventListener: () => {},
	}))
})

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
	// A test that fails half-way leaves these as it set them.
	onlineManager.setOnline(true)
	focusManager.setFocused(undefined)
})
