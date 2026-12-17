import { useMutation, useQueryClient } from '@tanstack/react-query'
import { meQueryKey } from '@/hooks/useMe'
import { refreshEmployees } from '@/hooks/useMyEmployees'
import { deleteEmployee } from '@/services/employees'

export function useDeleteEmployee() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteEmployee,
    onSuccess: () =>
      Promise.all([
        refreshEmployees(queryClient),
        queryClient.invalidateQueries({ queryKey: meQueryKey }),
      ]),
  })
}
