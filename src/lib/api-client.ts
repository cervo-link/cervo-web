import { clientEnv } from '#/lib/env'

const BASE_URL = clientEnv.VITE_API_URL

/** An answer outside 2xx. The message is the one the API sent, when it sent one. */
export class ApiError extends Error {
	readonly status: number

	constructor(status: number, message: string) {
		super(message)
		this.name = 'ApiError'
		this.status = status
	}
}

export async function apiClient<T>(
	url: string,
	options?: RequestInit
): Promise<T> {
	const response = await fetch(`${BASE_URL}${url}`, {
		...options,
		credentials: 'include',
		headers: {
			...(options?.body !== undefined
				? { 'Content-Type': 'application/json' }
				: {}),
			...options?.headers,
		},
	})

	if (!response.ok) {
		// A proxy error page is not JSON: the status is the reason then.
		const body = await response.json().catch(() => undefined)
		throw new ApiError(
			response.status,
			messageOf(body) ?? `${response.status} ${response.statusText}`.trim()
		)
	}

	// A 204 has no body. Every other success must be readable: a page answered
	// with 200 (a captive portal, a wrong VITE_API_URL) is a failure, not data.
	const data = response.status === 204 ? undefined : await response.json()

	return { data, status: response.status, headers: response.headers } as T
}

function messageOf(body: unknown): string | undefined {
	if (typeof body !== 'object' || body === null) return undefined
	const { message } = body as { message?: unknown }
	return typeof message === 'string' ? message : undefined
}

/** A 4xx answer will not change on a retry. A network or server error may. */
export function retryUnlessClientError(failureCount: number, error: unknown) {
	if (error instanceof ApiError && error.status < 500) return false
	return failureCount < 2
}

/**
 * The words of the API for an error the person can act on (401 to 499).
 * Validation (400) and server errors carry technical text, so they get the
 * fallback.
 */
export function errorMessage(error: unknown, fallback: string): string {
	if (!(error instanceof ApiError)) return fallback
	if (error.status <= 400 || error.status >= 500) return fallback
	return error.message
}
