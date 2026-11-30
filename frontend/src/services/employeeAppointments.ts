import { client, unwrap } from '@/api/client'
import type { OwnerAppointment, OwnerDay } from '@/services/ownerAppointments'

export type EmployeeAppointmentAction = 'complete' | 'no-show'

export type EmployeeAppointmentActionInput = {
  id: string
  action: EmployeeAppointmentAction
}

export async function getEmployeeDay(date: string): Promise<OwnerDay> {
  return unwrap(
    await client.GET('/api/v1/employee/appointments', {
      params: { query: { date } },
    }),
  )
}

export async function changeEmployeeAppointment({
  id,
  action,
}: EmployeeAppointmentActionInput): Promise<OwnerAppointment> {
  const options = { params: { path: { id } } }
  switch (action) {
    case 'complete':
      return unwrap(
        await client.POST(
          '/api/v1/employee/appointments/{id}/complete',
          options,
        ),
      )
    case 'no-show':
      return unwrap(
        await client.POST(
          '/api/v1/employee/appointments/{id}/no-show',
          options,
        ),
      )
  }
}
