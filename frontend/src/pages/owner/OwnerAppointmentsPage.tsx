import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { cn } from 'cn'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { DayCalendar } from '@/components/elements/DayCalendar'
import { OwnerAppointmentDialog } from '@/components/elements/OwnerAppointmentDialog'
import { SpecialistFilter } from '@/components/elements/SpecialistFilter'
import { Button, buttonVariants } from '@/components/ui/button'
import { useMyBusiness } from '@/hooks/useMyBusiness'
import { useMyEmployees } from '@/hooks/useMyEmployees'
import { useNow } from '@/hooks/useNow'
import { useOwnerDay } from '@/hooks/useOwnerDay'
import { useToday } from '@/hooks/useToday'
import { addDays } from '@/lib/booking-dates'
import {
  calendarColumns,
  daySummary,
  formatClock,
  formatLongDay,
  isIsoDate,
  parseSpecialists,
  visibleColumns,
} from '@/lib/owner-calendar'
import type {
  OwnerAppointment,
  OwnerAppointmentAction,
} from '@/services/ownerAppointments'

const doneMessages: Record<OwnerAppointmentAction, string> = {
  cancel: 'cancelled',
  complete: 'marked as completed',
  'no-show': 'marked as a no-show',
}

const FALLBACK_ZONE = 'UTC'
const MAX_DAYS_AWAY = 5 * 365

export function OwnerAppointmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const business = useMyBusiness()
  const employees = useMyEmployees()
  const timeZone = business.data?.timezone
  const today = useToday(timeZone ?? FALLBACK_ZONE)
  const requested = searchParams.get('date')
  const firstDay = addDays(today, -MAX_DAYS_AWAY)
  const lastDay = addDays(today, MAX_DAYS_AWAY)
  const date =
    isIsoDate(requested) && requested >= firstDay && requested <= lastDay
      ? requested
      : today
  const day = useOwnerDay(timeZone ? date : undefined)
  const now = useNow()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [openCount, setOpenCount] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [done, setDone] = useState<string | null>(null)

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

  const showSpecialists = (ids: string[]) => {
    const params = new URLSearchParams(searchParams)
    if (ids.length === 0) {
      params.delete('specialists')
    } else {
      params.set('specialists', ids.join(','))
    }
    setSearchParams(params)
  }

  const select = (appointment: OwnerAppointment) => {
    setDone(null)
    setSelectedId(appointment.id)
    setOpenCount((count) => count + 1)
    setDialogOpen(true)
  }

  const finish = (
    appointment: OwnerAppointment,
    action: OwnerAppointmentAction,
  ) => {
    setDialogOpen(false)
    const client = `${appointment.client.firstName} ${appointment.client.lastName}`
    setDone(`The visit of ${client} has been ${doneMessages[action]}.`)
  }

  const shown = day.data
  const appointments = shown?.appointments ?? []
  const active = appointments.filter((a) => a.status !== 'CANCELLED')
  const cancelled = appointments.filter((a) => a.status === 'CANCELLED')
  const allColumns = calendarColumns(employees.data ?? [], appointments)
  const columns = visibleColumns(
    allColumns,
    parseSpecialists(searchParams.get('specialists')),
  )
  const filtered = columns.length < allColumns.length
  const visibleIds = new Set(columns.map((column) => column.id))
  const isVisible = (appointment: OwnerAppointment) =>
    !filtered || visibleIds.has(appointment.employeeId)
  const shownActive = active.filter(isVisible)
  const shownCancelled = cancelled.filter(isVisible)

  const toggleSpecialist = (id: string) => {
    if (!filtered) {
      showSpecialists([id])
      return
    }
    const next = visibleIds.has(id)
      ? columns.filter((column) => column.id !== id)
      : allColumns.filter(
          (column) => visibleIds.has(column.id) || column.id === id,
        )
    showSpecialists(
      next.length === allColumns.length ? [] : next.map((column) => column.id),
    )
  }
  const selected = appointments.find((a) => a.id === selectedId) ?? null
  const loadFailed =
    (business.isError && !business.data) ||
    (employees.isError && !employees.data) ||
    (day.isError && !day.data)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-4xl">Appointments</h1>
          <p className="text-muted-foreground">
            {timeZone ? formatLongDay(date) : 'Your day by specialist.'}
            {shown &&
              !day.isPlaceholderData &&
              ` · ${daySummary(appointments.filter(isVisible))}${filtered ? ' · filtered' : ''}`}
          </p>
        </div>

        {timeZone && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous day"
              onClick={() => showDay(addDays(date, -1))}
            >
              <ChevronLeftIcon aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              disabled={date === today}
              onClick={() => showDay(today)}
            >
              Today
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next day"
              onClick={() => showDay(addDays(date, 1))}
            >
              <ChevronRightIcon aria-hidden="true" />
            </Button>
            <label className="sr-only" htmlFor="calendar-date">
              Go to date
            </label>
            <input
              id="calendar-date"
              type="date"
              value={date}
              min={firstDay}
              max={lastDay}
              required
              onChange={(event) => {
                const picked = event.target.value
                if (
                  isIsoDate(picked) &&
                  picked >= firstDay &&
                  picked <= lastDay
                ) {
                  showDay(picked)
                }
              }}
              className="h-10 rounded-full border border-input bg-background px-4 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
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

      {loadFailed && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive"
        >
          We couldn't load the appointments. Please refresh the page.
        </p>
      )}

      {!loadFailed && (!day.data || !employees.data) && (
        <p className="text-muted-foreground">Loading…</p>
      )}

      {shown && employees.data && allColumns.length === 0 && (
        <div className="flex flex-col items-start gap-3 rounded-[20px] border border-dashed border-border bg-card p-8">
          <h2 className="text-xl">No specialists yet</h2>
          <p className="text-muted-foreground">
            Add employees to see their visits here.
          </p>
          <Link to="/owner/employees" className={buttonVariants()}>
            Add employees
          </Link>
        </div>
      )}

      {shown && employees.data && allColumns.length > 0 && (
        <div
          className={cn(
            'flex flex-col gap-3 transition-opacity',
            day.isPlaceholderData && 'pointer-events-none opacity-60',
          )}
        >
          {allColumns.length > 1 && (
            <SpecialistFilter
              columns={allColumns}
              visibleIds={visibleIds}
              filtered={filtered}
              onToggle={toggleSpecialist}
              onShowAll={() => showSpecialists([])}
            />
          )}
          {shownActive.length === 0 && (
            <p className="text-muted-foreground">No visits on this day.</p>
          )}
          <DayCalendar
            date={shown.date}
            timeZone={shown.timezone}
            columns={columns}
            appointments={shownActive}
            now={now}
            onSelect={select}
          />
        </div>
      )}

      {shown && shownCancelled.length > 0 && (
        <section
          aria-labelledby="cancelled-heading"
          className={cn(
            'flex flex-col gap-3',
            day.isPlaceholderData && 'pointer-events-none opacity-60',
          )}
        >
          <h2 id="cancelled-heading" className="text-lg">
            Cancelled ({shownCancelled.length})
          </h2>
          <ul className="flex flex-col gap-2">
            {shownCancelled.map((appointment) => (
              <li key={appointment.id}>
                <button
                  type="button"
                  onClick={() => select(appointment)}
                  className="w-full rounded-xl border border-border bg-card px-4 py-3 text-left text-sm outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="font-semibold">
                    {formatClock(appointment.startTime, shown.timezone)}
                  </span>{' '}
                  {appointment.client.firstName} {appointment.client.lastName} ·{' '}
                  {appointment.offeringName} · {appointment.employeeName} ·{' '}
                  <span className="text-muted-foreground">
                    by{' '}
                    {appointment.cancelledBy === 'CLIENT'
                      ? 'client'
                      : 'business'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shown && (
        <OwnerAppointmentDialog
          key={`${selectedId}-${openCount}`}
          appointment={selected}
          timeZone={shown.timezone}
          now={now}
          open={dialogOpen && selected !== null}
          onOpenChange={setDialogOpen}
          onDone={finish}
        />
      )}
    </div>
  )
}
