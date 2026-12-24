import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { retryUnlessClientError } from '#/lib/api-client'

export const queryClient = new QueryClient({
	defaultOptions: { queries: { retry: retryUnlessClientError } },
})

export function getContext() {
	return { queryClient }
}

export default function TanStackQueryProvider({
	children,
}: {
	children: React.ReactNode
}) {
	return (
		<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
	)
}
