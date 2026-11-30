import { cn } from 'cn'
import { ApiError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { useEmployeeAppointmentAction } from '@/hooks/useEmployeeAppointmentAction'
import { appointmentActions, formatClock } from '@/lib/owner-calendar'
import type { EmployeeAppointmentAction } from '@/services/employeeAppointments'
import type { OwnerAppointment } from '@/services/ownerAppointments'

type StatusBadge = {
  label: string
  className: string
}

const badges: Record<OwnerAppointment['status'], StatusBadge> = {
  CONFIRMED: {
    label: 'Confirmed',
    className: 'bg-emerald-100 text-emerald-900',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-secondary text-secondary-foreground',
  },
  NO_SHOW: {
    label: 'No-show',
    className: 'bg-amber-100 text-amber-900',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'bg-destructive/10 text-destructive',
  },
}

const cancelledByLabels = {
  CLIENT: 'Cancelled by the client',
  BUSINESS: 'Cancelled by the business',
}

type EmployeeVisitCardProps = {
  appointment: OwnerAppointment
  timeZone: string
  now: number
  onDone: (
    appointment: OwnerAppointment,
    action: EmployeeAppointmentAction,
  ) => void
}

export function EmployeeVisitCard({
  appointment,
  timeZone,
  now,
  onDone,
}: EmployeeVisitCardProps) {
  const actionMutation = useEmployeeAppointmentAction()
  const pending = actionMutation.isPending
  const { markAttendance } = appointmentActions(appointment, now)
  const cancelled = appointment.status === 'CANCELLED'
  const badge = cancelled
    ? {
        ...badges.CANCELLED,
        label: cancelledByLabels[appointment.cancelledBy ?? 'BUSINESS'],
      }
    : badges[appointment.status]
  const client = `${appointment.client.firstName} ${appointment.client.lastName}`
  const headingId = `visit-${appointment.id}`

  const run = (action: EmployeeAppointmentAction) => {
    if (pending) {
      return
    }
    actionMutation.mutate(
      { id: appointment.id, action },
      { onSuccess: (updated) => onDone(updated, action) },
    )
  }

  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        'flex flex-col gap-4 rounded-[20px] border border-border bg-card p-6',
        cancelled && 'opacity-60',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={headingId} className="text-[17px] font-bold">
            {formatClock(appointment.startTime, timeZone)}–
            {formatClock(appointment.endTime, timeZone)} · {client}
          </h3>
          <p className="text-sm font-semibold text-secondary-foreground">
            {appointment.offeringName}
          </p>
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-xs font-semibold',
            badge.className,
          )}
        >
          {badge.label}
        </span>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-secondary-foreground">Phone</dt>
        <dd>
          <a
            href={`tel:${appointment.client.phone}`}
            className="font-medium underline-offset-2 hover:underline"
          >
            {appointment.client.phone}
          </a>
        </dd>
        {appointment.clientNote && (
          <>
            <dt className="text-secondary-foreground">Note</dt>
            <dd className="break-words">{appointment.clientNote}</dd>
          </>
        )}
      </dl>

      {actionMutation.isError && appointment.status === 'CONFIRMED' && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {describeActionError(actionMutation.error)}
        </p>
      )}

      {markAttendance && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button
            variant="outline"
            disabled={pending}
            aria-describedby={headingId}
            onClick={() => run('no-show')}
          >
            No-show
          </Button>
          <Button
            disabled={pending}
            aria-describedby={headingId}
            onClick={() => run('complete')}
          >
            Completed
          </Button>
        </div>
      )}
    </article>
  )
}

function describeActionError(error: Error): string {
  if (error instanceof ApiError) {
    switch (error.problem.code) {
      case 'APPOINTMENT_NOT_CONFIRMED':
      case 'CONCURRENT_UPDATE':
        return 'This visit was changed in the meantime. The list has been refreshed.'
      case 'APPOINTMENT_NOT_STARTED':
        return "This visit hasn't started yet. Check your device's clock."
    }
    if (error.status === 404) {
      return "We couldn't find this visit. The list has been refreshed."
    }
    if (error.status === 401) {
      return 'Your session has expired. Please log in again.'
    }
    if (error.status === 403) {
      return 'Log out and log in again to change your visits.'
    }
  }
  return "We couldn't save this change. Please try again."
}
