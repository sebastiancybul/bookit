import { addDays, todayInZone } from '@/lib/booking-dates'
import type { Employee } from '@/services/employees'
import type { OwnerAppointment } from '@/services/ownerAppointments'

export const HOUR_HEIGHT_PX = 64
export const DEFAULT_START_HOUR = 9
export const DEFAULT_END_HOUR = 18

const MINUTES_PER_DAY = 24 * 60
const MAX_DAYS_AWAY = 5 * 365

export const statusLabels: Record<OwnerAppointment['status'], string> = {
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Completed',
  NO_SHOW: 'No-show',
  CANCELLED: 'Cancelled',
}

export type CalendarColumn = {
  id: string
  name: string
}

export type GridRange = {
  startHour: number
  endHour: number
}

export type DayChoice = {
  date: string
  firstDay: string
  lastDay: string
}

export type AppointmentActions = {
  cancel: boolean
  markAttendance: boolean
}

export function minutesInZone(
  time: string | number,
  date: string,
  timeZone: string,
): number {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(time))
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''
  const localDate = `${part('year')}-${part('month')}-${part('day')}`
  const minutes = Number(part('hour')) * 60 + Number(part('minute'))
  if (localDate > date) {
    return minutes + MINUTES_PER_DAY
  }
  if (localDate < date) {
    return minutes - MINUTES_PER_DAY
  }
  return minutes
}

export function gridRange(
  appointments: OwnerAppointment[],
  date: string,
  timeZone: string,
): GridRange {
  let startHour = DEFAULT_START_HOUR
  let endHour = DEFAULT_END_HOUR
  for (const appointment of appointments) {
    const start = minutesInZone(appointment.startTime, date, timeZone)
    const end = minutesInZone(appointment.endTime, date, timeZone)
    startHour = Math.min(startHour, Math.floor(start / 60))
    endHour = Math.max(endHour, Math.ceil(end / 60))
  }
  return { startHour: Math.max(startHour, 0), endHour: Math.min(endHour, 24) }
}

export function calendarColumns(
  employees: Employee[],
  appointments: OwnerAppointment[],
): CalendarColumn[] {
  const columns: CalendarColumn[] = employees.map((employee) => ({
    id: employee.id,
    name: employee.displayName,
  }))
  const known = new Set(columns.map((column) => column.id))
  for (const appointment of appointments) {
    if (!known.has(appointment.employeeId)) {
      known.add(appointment.employeeId)
      columns.push({
        id: appointment.employeeId,
        name: appointment.employeeName,
      })
    }
  }
  return columns
}

export function parseSpecialists(value: string | null): string[] {
  if (!value) {
    return []
  }
  return [...new Set(value.split(',').filter((id) => id.length > 0))]
}

export function visibleColumns(
  columns: CalendarColumn[],
  selected: string[],
): CalendarColumn[] {
  const chosen = columns.filter((column) => selected.includes(column.id))
  return chosen.length > 0 ? chosen : columns
}

export function appointmentActions(
  appointment: OwnerAppointment,
  now: number,
): AppointmentActions {
  const confirmed = appointment.status === 'CONFIRMED'
  const started = now >= Date.parse(appointment.startTime)
  return {
    cancel: confirmed && !started,
    markAttendance: confirmed && started,
  }
}

export function nowMinutes(
  now: number,
  date: string,
  timeZone: string,
): number | null {
  if (todayInZone(timeZone, new Date(now)) !== date) {
    return null
  }
  return minutesInZone(now, date, timeZone)
}

export function formatClock(time: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(time))
}

const LONG_DAY = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatLongDay(date: string): string {
  return LONG_DAY.format(new Date(`${date}T00:00:00Z`))
}

export function isIsoDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const parsed = new Date(`${value}T00:00:00Z`)
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  )
}

export function chooseDay(requested: string | null, today: string): DayChoice {
  const firstDay = addDays(today, -MAX_DAYS_AWAY)
  const lastDay = addDays(today, MAX_DAYS_AWAY)
  const date =
    isIsoDate(requested) && requested >= firstDay && requested <= lastDay
      ? requested
      : today
  return { date, firstDay, lastDay }
}

export function daySummary(appointments: OwnerAppointment[]): string {
  const active = appointments.filter((a) => a.status !== 'CANCELLED')
  const completed = active.filter((a) => a.status === 'COMPLETED').length
  const noShows = active.filter((a) => a.status === 'NO_SHOW').length
  const parts = [`${active.length} ${active.length === 1 ? 'visit' : 'visits'}`]
  if (completed > 0) {
    parts.push(`${completed} completed`)
  }
  if (noShows > 0) {
    parts.push(`${noShows} no-show${noShows === 1 ? '' : 's'}`)
  }
  return parts.join(' · ')
}
