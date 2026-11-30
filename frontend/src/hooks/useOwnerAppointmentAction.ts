import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/api/client'
import { availabilityQueryKey } from '@/hooks/useAvailableSlots'
import { employeeAppointmentsQueryKey } from '@/hooks/useEmployeeDay'
import { meQueryKey } from '@/hooks/useMe'
import { ownerAppointmentsQueryKey } from '@/hooks/useOwnerDay'
import { changeOwnerAppointment } from '@/services/ownerAppointments'

export function useOwnerAppointmentAction() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: changeOwnerAppointment,
    onSuccess: (_appointment, { action }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ownerAppointmentsQueryKey }),
        queryClient.invalidateQueries({
          queryKey: employeeAppointmentsQueryKey,
        }),
        action === 'cancel'
          ? queryClient.invalidateQueries({ queryKey: availabilityQueryKey })
          : undefined,
      ]),
    onError: (error) => {
      if (!(error instanceof ApiError)) {
        return
      }
      if (error.status === 401) {
        queryClient.setQueryData(meQueryKey, null)
        return
      }
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ownerAppointmentsQueryKey }),
        queryClient.invalidateQueries({
          queryKey: employeeAppointmentsQueryKey,
        }),
      ])
    },
  })
}
