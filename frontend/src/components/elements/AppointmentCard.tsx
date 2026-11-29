import { Link } from 'react-router'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { formatDateTime, formatVisitTime } from '@/lib/booking-dates'
import { formatPrice } from '@/lib/format'
import type { ClientAppointment } from '@/services/appointments'

type StatusBadge = {
  label: string
  className: string
}

function statusBadge(
  appointment: ClientAppointment,
  past: boolean,
): StatusBadge {
  switch (appointment.status) {
    case 'CONFIRMED':
      return past
        ? {
            label: 'Finished',
            className: 'bg-secondary text-secondary-foreground',
          }
        : { label: 'Confirmed', className: 'bg-emerald-100 text-emerald-900' }
    case 'COMPLETED':
      return {
        label: 'Completed',
        className: 'bg-secondary text-secondary-foreground',
      }
    case 'NO_SHOW':
      return { label: 'No-show', className: 'bg-amber-100 text-amber-900' }
    case 'CANCELLED':
      return {
        label: cancelledLabels[appointment.cancelledBy ?? 'UNKNOWN'],
        className: 'bg-destructive/10 text-destructive',
      }
  }
}

const cancelledLabels = {
  CLIENT: 'Cancelled by you',
  BUSINESS: 'Cancelled by the business',
  UNKNOWN: 'Cancelled',
}

type AppointmentCardProps = {
  appointment: ClientAppointment
  past: boolean
  onCancel?: (appointment: ClientAppointment) => void
}

export function AppointmentCard({
  appointment,
  past,
  onCancel,
}: AppointmentCardProps) {
  const { business } = appointment
  const badge = statusBadge(appointment, past)
  const headingId = `appointment-${appointment.id}`
  const showCancellation =
    !past && appointment.status === 'CONFIRMED' && onCancel !== undefined
  const deadline = formatDateTime(
    appointment.freeCancellationUntil,
    business.timezone,
  )

  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-[20px] border border-border bg-card p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={headingId} className="text-[17px] font-bold">
            {appointment.offeringName}
          </h3>
          <p className="text-sm font-semibold">
            {formatVisitTime(
              appointment.startTime,
              appointment.endTime,
              business.timezone,
            )}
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
        <dt className="text-secondary-foreground">Specialist</dt>
        <dd className="font-medium">{appointment.employeeName}</dd>
        <dt className="text-secondary-foreground">Where</dt>
        <dd className="font-medium">
          <Link
            to={`/businesses/${business.slug}`}
            className="underline-offset-2 hover:underline"
          >
            {business.name}
          </Link>
          , {business.street}, {business.city}
        </dd>
        <dt className="text-secondary-foreground">Price</dt>
        <dd className="font-medium">
          {formatPrice(appointment.priceAmount, appointment.currency)}
        </dd>
        {appointment.clientNote && (
          <>
            <dt className="text-secondary-foreground">Your note</dt>
            <dd className="break-words">{appointment.clientNote}</dd>
          </>
        )}
      </dl>

      {showCancellation && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-sm text-secondary-foreground">
            {appointment.cancellable
              ? `Free cancellation until ${deadline}.`
              : `Free cancellation ended ${deadline}.`}
          </p>
          {appointment.cancellable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-describedby={headingId}
              onClick={() => onCancel(appointment)}
            >
              Cancel visit
            </Button>
          )}
        </div>
      )}
    </article>
  )
}
