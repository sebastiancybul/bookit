import { useQuery } from '@tanstack/react-query'
import { retryUnlessClientError } from '@/api/client'
import {
  listMyAppointments,
  type ClientAppointmentPage,
  type MyAppointmentsQuery,
} from '@/services/appointments'

export const myAppointmentsQueryKey = ['me', 'appointments'] as const

export function useMyAppointments(query: MyAppointmentsQuery) {
  return useQuery({
    queryKey: [...myAppointmentsQueryKey, query.scope, query.page],
    queryFn: () => listMyAppointments(query),
    placeholderData: (
      previous: ClientAppointmentPage | undefined,
      previousQuery,
    ) => (previousQuery?.queryKey[2] === query.scope ? previous : undefined),
    retry: retryUnlessClientError,
  })
}
