import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { z } from 'zod'
import { usePostMembersSync } from '#/api/members/members'
import { safeRedirect } from '#/lib/safe-redirect'

export const Route = createFileRoute('/_auth/callback')({
	validateSearch: z.object({ redirect: z.string().optional() }),
	component: CallbackPage,
})

function CallbackPage() {
	const { redirect } = Route.useSearch()
	const navigate = useNavigate()
	const { mutateAsync: syncMember } = usePostMembersSync()

	useEffect(() => {
		syncMember()
			.catch(() => {})
			.finally(() => {
				void navigate({ href: safeRedirect(redirect, '/links'), replace: true })
			})
	}, [syncMember, navigate, redirect])

	return null
}
