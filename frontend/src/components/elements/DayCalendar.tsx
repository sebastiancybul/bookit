import { cn } from 'cn'
import { PersonAvatar } from '@/components/elements/PersonAvatar'
import {
  formatClock,
  gridRange,
  HOUR_HEIGHT_PX,
  minutesInZone,
  nowMinutes,
  statusLabels,
  type CalendarColumn,
} from '@/lib/owner-calendar'
import type { OwnerAppointment } from '@/services/ownerAppointments'

const MIN_BLOCK_HEIGHT_PX = 24

const blockStyles: Record<OwnerAppointment['status'], string> = {
  CONFIRMED: 'border-foreground/20 bg-background hover:bg-secondary',
  COMPLETED: 'border-transparent bg-secondary text-secondary-foreground',
  NO_SHOW: 'border-transparent bg-amber-100 text-amber-900',
  CANCELLED: 'border-transparent bg-destructive/10 text-destructive',
}

type DayCalendarProps = {
  date: string
  timeZone: string
  columns: CalendarColumn[]
  appointments: OwnerAppointment[]
  now: number
  onSelect: (appointment: OwnerAppointment) => void
}

export function DayCalendar({
  date,
  timeZone,
  columns,
  appointments,
  now,
  onSelect,
}: DayCalendarProps) {
  const { startHour, endHour } = gridRange(appointments, date, timeZone)
  const hours = Array.from(
    { length: endHour - startHour },
    (_, index) => startHour + index,
  )
  const pixelsAt = (minutes: number) =>
    ((minutes - startHour * 60) / 60) * HOUR_HEIGHT_PX
  const bodyHeight = (endHour - startHour) * HOUR_HEIGHT_PX
  const currentMinutes = nowMinutes(now, date, timeZone)
  const showNow =
    currentMinutes !== null &&
    currentMinutes >= startHour * 60 &&
    currentMinutes <= endHour * 60
  const gridColumns = {
    gridTemplateColumns: `56px repeat(${columns.length}, minmax(160px, 1fr))`,
  }

  return (
    <div className="overflow-x-auto rounded-[20px] border border-border bg-card">
      <div className="min-w-fit">
        <div className="grid border-b border-border" style={gridColumns}>
          <span aria-hidden="true" />
          {columns.map((column) => (
            <div
              key={column.id}
              className="flex items-center gap-2.5 border-l border-border px-3 py-3"
            >
              <PersonAvatar name={column.name} seed={column.id} size="sm" />
              <span className="truncate text-sm font-semibold">
                {column.name}
              </span>
            </div>
          ))}
        </div>

        <div className="relative grid" style={gridColumns}>
          <div className="relative" style={{ height: bodyHeight }}>
            {hours.map((hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground first:translate-y-0"
                style={{ top: pixelsAt(hour * 60) }}
              >
                {String(hour).padStart(2, '0')}:00
              </span>
            ))}
          </div>

          {columns.map((column) => (
            <ul
              key={column.id}
              aria-label={`Visits with ${column.name}`}
              className="relative border-l border-border"
              style={{ height: bodyHeight }}
            >
              {hours.map((hour) => (
                <li
                  key={hour}
                  aria-hidden="true"
                  className="absolute inset-x-0 border-t border-border/60 first:border-t-0"
                  style={{ top: pixelsAt(hour * 60) }}
                />
              ))}
              {appointments
                .filter((appointment) => appointment.employeeId === column.id)
                .map((appointment) => {
                  const start = Math.max(
                    minutesInZone(appointment.startTime, date, timeZone),
                    startHour * 60,
                  )
                  const end = Math.min(
                    minutesInZone(appointment.endTime, date, timeZone),
                    endHour * 60,
                  )
                  const clientName = `${appointment.client.firstName} ${appointment.client.lastName}`
                  const time = `${formatClock(appointment.startTime, timeZone)}–${formatClock(appointment.endTime, timeZone)}`
                  return (
                    <li
                      key={appointment.id}
                      className="absolute inset-x-1"
                      style={{
                        top: pixelsAt(start),
                        height: Math.max(
                          pixelsAt(end) - pixelsAt(start),
                          MIN_BLOCK_HEIGHT_PX,
                        ),
                      }}
                    >
                      <button
                        type="button"
                        aria-label={`${clientName}, ${time}, ${appointment.offeringName}, ${statusLabels[appointment.status]}`}
                        onClick={() => onSelect(appointment)}
                        className={cn(
                          'flex size-full flex-col overflow-hidden rounded-lg border px-2 py-0 text-left text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                          blockStyles[appointment.status],
                        )}
                      >
                        <span className="truncate font-semibold">
                          {clientName}
                        </span>
                        <span className="truncate">
                          {time} · {appointment.offeringName}
                        </span>
                      </button>
                    </li>
                  )
                })}
            </ul>
          ))}

          {showNow && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-0 left-14 border-t-2 border-destructive"
              style={{ top: pixelsAt(currentMinutes) }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
