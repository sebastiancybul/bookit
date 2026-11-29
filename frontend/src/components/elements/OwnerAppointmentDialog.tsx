import { useState } from 'react'
import { ApiError } from '@/api/client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useOwnerAppointmentAction } from '@/hooks/useOwnerAppointmentAction'
import { formatVisitTime } from '@/lib/booking-dates'
import { formatPrice } from '@/lib/format'
import { appointmentActions, statusLabels } from '@/lib/owner-calendar'
import type {
  OwnerAppointment,
  OwnerAppointmentAction,
} from '@/services/ownerAppointments'

const cancelledByLabels = {
  CLIENT: 'Cancelled by the client',
  BUSINESS: 'Cancelled by the business',
}

type OwnerAppointmentDialogProps = {
  appointment: OwnerAppointment | null
  timeZone: string
  now: number
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: (
    appointment: OwnerAppointment,
    action: OwnerAppointmentAction,
  ) => void
}

export function OwnerAppointmentDialog({
  appointment,
  timeZone,
  now,
  open,
  onOpenChange,
  onDone,
}: OwnerAppointmentDialogProps) {
  const actionMutation = useOwnerAppointmentAction()
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const pending = actionMutation.isPending
  const actions = appointment
    ? appointmentActions(appointment, now)
    : { cancel: false, markAttendance: false }

  const run = (action: OwnerAppointmentAction) => {
    if (!appointment || pending) {
      return
    }
    actionMutation.mutate(
      { id: appointment.id, action },
      { onSuccess: (updated) => onDone(updated, action) },
    )
  }

  const changeOpen = (next: boolean) => {
    if (!pending) {
      onOpenChange(next)
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">Visit</DialogTitle>
          <DialogDescription>
            {appointment &&
              (appointment.status === 'CANCELLED'
                ? cancelledByLabels[appointment.cancelledBy ?? 'BUSINESS']
                : statusLabels[appointment.status])}
          </DialogDescription>
        </DialogHeader>

        {appointment && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-secondary-foreground">Client</dt>
            <dd className="font-semibold">
              {appointment.client.firstName} {appointment.client.lastName}
            </dd>
            <dt className="text-secondary-foreground">Phone</dt>
            <dd>
              <a
                href={`tel:${appointment.client.phone}`}
                className="font-medium underline-offset-2 hover:underline"
              >
                {appointment.client.phone}
              </a>
            </dd>
            <dt className="text-secondary-foreground">Service</dt>
            <dd className="font-medium">{appointment.offeringName}</dd>
            <dt className="text-secondary-foreground">Specialist</dt>
            <dd className="font-medium">{appointment.employeeName}</dd>
            <dt className="text-secondary-foreground">When</dt>
            <dd className="font-medium">
              {formatVisitTime(
                appointment.startTime,
                appointment.endTime,
                timeZone,
              )}
            </dd>
            <dt className="text-secondary-foreground">Price</dt>
            <dd className="font-medium">
              {formatPrice(appointment.priceAmount, appointment.currency)}
            </dd>
            {appointment.clientNote && (
              <>
                <dt className="text-secondary-foreground">Note</dt>
                <dd className="break-words">{appointment.clientNote}</dd>
              </>
            )}
          </dl>
        )}

        {actionMutation.isError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {describeActionError(actionMutation.error)}
          </p>
        )}

        {actions.markAttendance && (
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run('no-show')}
            >
              No-show
            </Button>
            <Button disabled={pending} onClick={() => run('complete')}>
              Completed
            </Button>
          </DialogFooter>
        )}

        {actions.cancel && !confirmingCancel && (
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => setConfirmingCancel(true)}
            >
              Cancel visit
            </Button>
          </DialogFooter>
        )}

        {actions.cancel && confirmingCancel && (
          <div className="flex flex-col gap-3 border-t border-border pt-4">
            <p className="text-sm font-medium">
              Cancel this visit? The client will see it as cancelled by the
              business and the time will be free again.
            </p>
            <DialogFooter>
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => setConfirmingCancel(false)}
              >
                Keep visit
              </Button>
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() => run('cancel')}
              >
                {pending ? 'Cancelling…' : 'Yes, cancel visit'}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function describeActionError(error: Error): string {
  if (error instanceof ApiError) {
    switch (error.problem.code) {
      case 'APPOINTMENT_NOT_CONFIRMED':
      case 'CONCURRENT_UPDATE':
        return 'This visit was changed in the meantime. The calendar has been refreshed.'
      case 'APPOINTMENT_ALREADY_STARTED':
        return 'This visit has already started, so it can no longer be cancelled.'
      case 'APPOINTMENT_NOT_STARTED':
        return "This visit hasn't started yet. Check your device's clock."
    }
    if (error.status === 404) {
      return "We couldn't find this visit. The calendar has been refreshed."
    }
    if (error.status === 401) {
      return 'Your session has expired. Please log in again.'
    }
  }
  return "We couldn't save this change. Please try again."
}
