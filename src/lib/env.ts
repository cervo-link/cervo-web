import { z } from 'zod'

const clientEnvSchema = z.object({
	VITE_API_URL: z.url().default('http://localhost:8080'),
	VITE_CLIENT_ID: z.string(),
	// Invite to the community server, for the /discord page. An empty value
	// counts as not set.
	VITE_DISCORD_INVITE_URL: z.preprocess(
		value => value || undefined,
		z.url().optional()
	),
})

function parseClientEnv() {
	const result = clientEnvSchema.safeParse({
		VITE_API_URL: import.meta.env.VITE_API_URL,
		VITE_CLIENT_ID: import.meta.env.VITE_CLIENT_ID,
		VITE_DISCORD_INVITE_URL: import.meta.env.VITE_DISCORD_INVITE_URL,
	})

	if (!result.success) {
		console.error(
			'Invalid client environment variables:',
			result.error.format()
		)
		throw new Error('Invalid client environment variables')
	}

	return result.data
}

export const clientEnv = parseClientEnv()
