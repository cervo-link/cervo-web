import { RouterProvider } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import { expect, onTestFinished, vi } from 'vitest'
import { getRouter } from '#/router'

type Answer = (url: URL) => Response | Promise<Response>

export function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), { status })
}

/** A request that gets no answer. */
export const never = () => new Promise<Response>(() => {})

/**
 * Answers each API call by method and path. Returns how many times a call
 * was made. A call without an answer fails the request and then the test:
 * a page can hide a request that failed.
 */
export function stubApi(routes: Record<string, Answer>) {
	const calls: string[] = []
	const unexpected: string[] = []
	onTestFinished(() => expect(unexpected).toEqual([]))
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: string, init?: RequestInit) => {
			const url = new URL(input)
			const call = `${init?.method ?? 'GET'} ${url.pathname}`
			calls.push(call)
			const answer = routes[call]
			if (!answer) {
				unexpected.push(call)
				throw new Error(`Unexpected request: ${call}`)
			}
			return answer(url)
		})
	)
	return (call: string) => calls.filter(made => made === call).length
}

/**
 * Opens the app at an address, with its own router and in the window's own
 * history: a page that keeps state in the URL reads the window's address.
 * Mock `#/lib/auth-client` in the spec to decide who is signed in.
 */
export function visit(address: string) {
	window.history.replaceState(null, '', address)
	const router = getRouter()
	return { router, ...render(<RouterProvider router={router} />) }
}

/** Lets pending requests and timers of the page run. */
export function wait(ms: number) {
	return new Promise(resolve => setTimeout(resolve, ms))
}
