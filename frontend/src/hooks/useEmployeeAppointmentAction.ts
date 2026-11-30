import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/api/client'
import { employeeAppointmentsQueryKey } from '@/hooks/useEmployeeDay'
import { meQueryKey } from '@/hooks/useMe'
import { ownerAppointmentsQueryKey } from '@/hooks/useOwnerDay'
import { changeEmployeeAppointment } from '@/services/employeeAppointments'

export function useEmployeeAppointmentAction() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: changeEmployeeAppointment,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: employeeAppointmentsQueryKey,
        }),
        queryClient.invalidateQueries({ queryKey: ownerAppointmentsQueryKey }),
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
        queryClient.invalidateQueries({
          queryKey: employeeAppointmentsQueryKey,
        }),
        queryClient.invalidateQueries({ queryKey: ownerAppointmentsQueryKey }),
      ])
    },
  })
}
