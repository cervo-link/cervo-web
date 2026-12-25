import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './use-debounced-value'

describe('useDebouncedValue', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('gives the first value at once', () => {
		const { result } = renderHook(() => useDebouncedValue('react', 300))

		expect(result.current).toBe('react')
	})

	it('gives a new value only after it stopped changing for the delay', () => {
		const { result, rerender } = renderHook(
			({ value }) => useDebouncedValue(value, 300),
			{ initialProps: { value: 'r' } }
		)

		rerender({ value: 're' })
		act(() => vi.advanceTimersByTime(200))
		rerender({ value: 'rea' })
		act(() => vi.advanceTimersByTime(299))
		expect(result.current).toBe('r')

		act(() => vi.advanceTimersByTime(1))
		expect(result.current).toBe('rea')
	})
})
