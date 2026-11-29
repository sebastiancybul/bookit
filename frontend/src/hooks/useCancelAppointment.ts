import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/api/client'
import { availabilityQueryKey } from '@/hooks/useAvailableSlots'
import { meQueryKey } from '@/hooks/useMe'
import { myAppointmentsQueryKey } from '@/hooks/useMyAppointments'
import { cancelAppointment } from '@/services/appointments'

export function useCancelAppointment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelAppointment,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: myAppointmentsQueryKey }),
        queryClient.invalidateQueries({ queryKey: availabilityQueryKey }),
      ]),
    onError: (error) => {
      if (!(error instanceof ApiError)) {
        return
      }
      if (error.status === 401) {
        queryClient.setQueryData(meQueryKey, null)
        return
      }
      return queryClient.invalidateQueries({
        queryKey: myAppointmentsQueryKey,
      })
    },
  })
}
