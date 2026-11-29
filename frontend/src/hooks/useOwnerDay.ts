import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query'
import { retryUnlessClientError } from '@/api/client'
import { getOwnerDay } from '@/services/ownerAppointments'

export const ownerAppointmentsQueryKey = ['owner', 'appointments'] as const

const REFRESH_EVERY_MS = 60 * 1000

export function useOwnerDay(date: string | undefined) {
  return useQuery({
    queryKey: [...ownerAppointmentsQueryKey, date],
    queryFn: date ? () => getOwnerDay(date) : skipToken,
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_EVERY_MS,
    retry: retryUnlessClientError,
  })
}
