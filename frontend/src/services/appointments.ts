import { client, unwrap } from '@/api/client'
import type { components } from '@/api/schema'

export type Appointment = components['schemas']['AppointmentResponse']
export type CreateAppointmentRequest =
  components['schemas']['CreateAppointmentRequest']

export type CreateAppointmentInput = {
  body: CreateAppointmentRequest
  idempotencyKey: string
}

export async function createAppointment({
  body,
  idempotencyKey,
}: CreateAppointmentInput): Promise<Appointment> {
  return unwrap(
    await client.POST('/api/v1/appointments', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body,
    }),
  )
}
