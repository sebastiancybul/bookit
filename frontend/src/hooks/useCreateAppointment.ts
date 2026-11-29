import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/api/client'
import { availabilityQueryKey } from '@/hooks/useAvailableSlots'
import { meQueryKey } from '@/hooks/useMe'
import { myAppointmentsQueryKey } from '@/hooks/useMyAppointments'
import { createAppointment } from '@/services/appointments'

export function useCreateAppointment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: createAppointment,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: availabilityQueryKey }),
        queryClient.invalidateQueries({ queryKey: myAppointmentsQueryKey }),
      ]),
    onError: (error) => {
      if (!(error instanceof ApiError)) {
        return
      }
      if (error.status === 401) {
        queryClient.setQueryData(meQueryKey, null)
      }
      if (error.status === 409) {
        return queryClient.invalidateQueries({
          queryKey: availabilityQueryKey,
        })
      }
    },
  })
}
