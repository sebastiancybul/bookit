import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { cn } from 'cn'
import { ApiError } from '@/api/client'
import { DayNavigator } from '@/components/elements/DayNavigator'
import { EmployeeVisitCard } from '@/components/elements/EmployeeVisitCard'
import { useEmployeeDay } from '@/hooks/useEmployeeDay'
import { useNow } from '@/hooks/useNow'
import { useToday } from '@/hooks/useToday'
import { chooseDay, daySummary, formatLongDay } from '@/lib/owner-calendar'
import type { EmployeeAppointmentAction } from '@/services/employeeAppointments'
import type { OwnerAppointment } from '@/services/ownerAppointments'

const doneMessages: Record<EmployeeAppointmentAction, string> = {
  complete: 'marked as completed',
  'no-show': 'marked as a no-show',
}

const accessMessages: Partial<Record<number, string>> = {
  403: 'Your employee access is new. Log out and log in again to open the employee panel.',
  404: 'Your account is no longer linked to a business. Log in again or contact the owner.',
}

const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone

export function EmployeeDayPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [timeZone, setTimeZone] = useState(browserZone)
  const today = useToday(timeZone)
  const { date, firstDay, lastDay } = chooseDay(searchParams.get('date'), today)
  const day = useEmployeeDay(date)
  const now = useNow()
  const [done, setDone] = useState<string | null>(null)

  if (day.data && day.data.timezone !== timeZone) {
    setTimeZone(day.data.timezone)
  }

  const showDay = (next: string) => {
    const params = new URLSearchParams(searchParams)
    if (next === today) {
      params.delete('date')
    } else {
      params.set('date', next)
    }
    setDone(null)
    setSearchParams(params)
  }

  const finish = (
    appointment: OwnerAppointment,
    action: EmployeeAppointmentAction,
  ) => {
    const client = `${appointment.client.firstName} ${appointment.client.lastName}`
    setDone(`The visit of ${client} has been ${doneMessages[action]}.`)
  }

  const shown = day.data
  const accessMessage =
    day.error instanceof ApiError && !shown
      ? accessMessages[day.error.status]
      : undefined
  const loadFailed = day.isError && !shown && !accessMessage

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-4xl">My day</h1>
          <p className="text-muted-foreground">
            {formatLongDay(date)}
            {shown &&
              !day.isPlaceholderData &&
              ` · ${daySummary(shown.appointments)}`}
          </p>
        </div>

        {!accessMessage && (
          <DayNavigator
            date={date}
            today={today}
            firstDay={firstDay}
            lastDay={lastDay}
            onChange={showDay}
          />
        )}
      </div>

      {done && (
        <p
          role="status"
          className="rounded-lg bg-secondary px-3.5 py-3 text-sm font-medium"
        >
          {done}
        </p>
      )}

      {accessMessage && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive"
        >
          {accessMessage}
        </p>
      )}

      {loadFailed && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive"
        >
          We couldn't load your visits. Please refresh the page.
        </p>
      )}

      {day.isPending && <p className="text-muted-foreground">Loading…</p>}

      {shown && shown.appointments.length === 0 && (
        <p className="text-muted-foreground">No visits on this day.</p>
      )}

      {shown && shown.appointments.length > 0 && (
        <ul
          aria-label="Visits"
          className={cn(
            'flex flex-col gap-3 transition-opacity',
            day.isPlaceholderData && 'pointer-events-none opacity-60',
          )}
        >
          {shown.appointments.map((appointment) => (
            <li key={appointment.id}>
              <EmployeeVisitCard
                appointment={appointment}
                timeZone={shown.timezone}
                now={now}
                onDone={finish}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
