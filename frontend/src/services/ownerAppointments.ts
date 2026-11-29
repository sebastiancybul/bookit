import { client, unwrap } from '@/api/client'
import type { components } from '@/api/schema'

export type OwnerAppointment = components['schemas']['OwnerAppointmentResponse']
export type OwnerDay = components['schemas']['OwnerDayAppointmentsResponse']
export type OwnerAppointmentAction = 'cancel' | 'complete' | 'no-show'

export type OwnerAppointmentActionInput = {
  id: string
  action: OwnerAppointmentAction
}

export async function getOwnerDay(date: string): Promise<OwnerDay> {
  return unwrap(
    await client.GET('/api/v1/owner/business/appointments', {
      params: { query: { date } },
    }),
  )
}

export async function changeOwnerAppointment({
  id,
  action,
}: OwnerAppointmentActionInput): Promise<OwnerAppointment> {
  const options = { params: { path: { id } } }
  switch (action) {
    case 'cancel':
      return unwrap(
        await client.POST(
          '/api/v1/owner/business/appointments/{id}/cancel',
          options,
        ),
      )
    case 'complete':
      return unwrap(
        await client.POST(
          '/api/v1/owner/business/appointments/{id}/complete',
          options,
        ),
      )
    case 'no-show':
      return unwrap(
        await client.POST(
          '/api/v1/owner/business/appointments/{id}/no-show',
          options,
        ),
      )
  }
}
