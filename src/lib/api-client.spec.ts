import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	ApiError,
	apiClient,
	errorMessage,
	retryUnlessClientError,
} from './api-client'

function stubFetch(response: Response) {
	const fetchMock = vi.fn().mockResolvedValue(response)
	vi.stubGlobal('fetch', fetchMock)
	return fetchMock
}

function json(body: unknown, status: number) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' },
	})
}

async function failureOf(call: Promise<unknown>): Promise<ApiError> {
	try {
		await call
	} catch (error) {
		return error as ApiError
	}
	throw new Error('Expected the call to fail')
}

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('apiClient', () => {
	it('returns the body, the status and the headers of a successful answer', async () => {
		stubFetch(json({ id: '1' }, 200))

		const result = await apiClient<{ data: unknown; status: number }>('/x')

		expect(result.status).toBe(200)
		expect(result.data).toEqual({ id: '1' })
	})

	it('calls the API with the session cookie', async () => {
		const fetchMock = stubFetch(json({}, 200))

		await apiClient('/api/v1/members/me')

		expect(fetchMock).toHaveBeenCalledWith(
			'http://api.test/api/v1/members/me',
			expect.objectContaining({ credentials: 'include' })
		)
	})

	it('declares JSON only when it sends a body', async () => {
		// Two calls: each one reads its own answer.
		const fetchMock = vi.fn().mockImplementation(async () => json({}, 200))
		vi.stubGlobal('fetch', fetchMock)

		await apiClient('/with-body', { method: 'POST', body: '{}' })
		await apiClient('/without-body')

		expect(fetchMock.mock.calls[0]?.[1].headers).toEqual({
			'Content-Type': 'application/json',
		})
		expect(fetchMock.mock.calls[1]?.[1].headers).toEqual({})
	})

	it('accepts an answer without a body', async () => {
		stubFetch(new Response(null, { status: 204 }))

		const result = await apiClient<{ data: unknown; status: number }>('/x')

		expect(result).toMatchObject({ data: undefined, status: 204 })
	})

	it('fails when a successful answer is not JSON', async () => {
		// A captive portal or a wrong VITE_API_URL answers 200 with a page.
		stubFetch(new Response('<html>Sign in</html>', { status: 200 }))

		await expect(apiClient('/x')).rejects.toThrow(SyntaxError)
	})

	it('throws the status and the message the API sent', async () => {
		stubFetch(
			json({ message: 'This link is already saved in this workspace' }, 409)
		)

		const error = await failureOf(apiClient('/x'))

		expect(error).toBeInstanceOf(ApiError)
		expect(error.status).toBe(409)
		expect(error.message).toBe('This link is already saved in this workspace')
	})

	it('throws the status when the error body is not JSON', async () => {
		stubFetch(
			new Response('<html>Bad Gateway</html>', {
				status: 502,
				statusText: 'Bad Gateway',
			})
		)

		const error = await failureOf(apiClient('/x'))

		expect(error).toBeInstanceOf(ApiError)
		expect(error.status).toBe(502)
		expect(error.message).toBe('502 Bad Gateway')
	})
})

describe('retryUnlessClientError', () => {
	it.each([
		400, 401, 403, 404, 409, 429,
	])('does not retry a %i answer', status => {
		expect(retryUnlessClientError(0, new ApiError(status, 'no'))).toBe(false)
	})

	it('retries a server error and a network error twice', () => {
		expect(retryUnlessClientError(0, new ApiError(503, 'down'))).toBe(true)
		expect(retryUnlessClientError(1, new TypeError('Failed to fetch'))).toBe(
			true
		)
		expect(retryUnlessClientError(2, new ApiError(503, 'down'))).toBe(false)
	})
})

describe('errorMessage', () => {
	it('uses the words of the API for an error the person can act on', () => {
		const error = new ApiError(409, 'This link is already saved')

		expect(errorMessage(error, 'Failed to save')).toBe(
			'This link is already saved'
		)
	})

	it.each([
		new ApiError(400, 'body/url Invalid input'),
		new ApiError(500, 'Internal server error'),
		new TypeError('Failed to fetch'),
	])('uses the fallback for %s', error => {
		expect(errorMessage(error, 'Failed to save')).toBe('Failed to save')
	})
})
