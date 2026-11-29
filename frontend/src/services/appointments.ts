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

export type ClientAppointment =
  components['schemas']['ClientAppointmentResponse']
export type ClientAppointmentPage =
  components['schemas']['PageResponseClientAppointmentResponse']
export type AppointmentScope = 'UPCOMING' | 'PAST'

export type MyAppointmentsQuery = {
  scope: AppointmentScope
  page: number
}

export async function listMyAppointments({
  scope,
  page,
}: MyAppointmentsQuery): Promise<ClientAppointmentPage> {
  return unwrap(
    await client.GET('/api/v1/me/appointments', {
      params: { query: { scope, page } },
    }),
  )
}

export async function cancelAppointment(
  id: string,
): Promise<ClientAppointment> {
  return unwrap(
    await client.POST('/api/v1/appointments/{id}/cancel', {
      params: { path: { id } },
    }),
  )
}
