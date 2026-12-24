import viteReact from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

// The app config (vite.config.ts) loads TanStack Start and Nitro, which a
// unit test does not need.
export default defineConfig({
	plugins: [tsconfigPaths({ projects: ['./tsconfig.json'] }), viteReact()],
	test: {
		environment: 'jsdom',
		include: ['src/**/*.spec.{ts,tsx}'],
		setupFiles: ['./src/tests/setup.ts'],
		env: {
			VITE_API_URL: 'http://api.test',
			VITE_CLIENT_ID: 'test-client-id',
		},
	},
})
