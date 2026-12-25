import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

/**
 * Whether the browser has a connection, as TanStack Query sees it. Offline, a
 * request waits for the connection instead of failing, so a page that only
 * looks at errors would show an empty result.
 */
export function useIsOnline(): boolean {
	return useSyncExternalStore(
		onlineManager.subscribe,
		() => onlineManager.isOnline(),
		() => true
	)
}
