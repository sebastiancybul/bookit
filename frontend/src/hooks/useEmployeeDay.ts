import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { retryUnlessClientError } from '@/api/client'
import { getEmployeeDay } from '@/services/employeeAppointments'

export const employeeAppointmentsQueryKey = [
  'employee',
  'appointments',
] as const

const REFRESH_EVERY_MS = 60 * 1000

export function useEmployeeDay(date: string) {
  return useQuery({
    queryKey: [...employeeAppointmentsQueryKey, date],
    queryFn: () => getEmployeeDay(date),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_EVERY_MS,
    retry: retryUnlessClientError,
  })
}
