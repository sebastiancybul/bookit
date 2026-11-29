import { useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { cn } from 'cn'
import { ApiError } from '@/api/client'
import { AppointmentCard } from '@/components/elements/AppointmentCard'
import { Pagination } from '@/components/elements/Pagination'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { buttonVariants } from '@/components/ui/button'
import { useCancelAppointment } from '@/hooks/useCancelAppointment'
import { useMyAppointments } from '@/hooks/useMyAppointments'
import { formatVisitTime } from '@/lib/booking-dates'
import type {
  AppointmentScope,
  ClientAppointment,
} from '@/services/appointments'

const MAX_PAGE_INDEX = 10_000

const finalErrorCodes = new Set([
  'CANCELLATION_DEADLINE_PASSED',
  'APPOINTMENT_NOT_CANCELLABLE',
])

const tabs: {
  scope: AppointmentScope
  label: string
  search: string
}[] = [
  { scope: 'UPCOMING', label: 'Upcoming', search: '' },
  { scope: 'PAST', label: 'Past', search: '?scope=past' },
]

function pageIndexFrom(value: string | null): number {
  const pageNumber = Number(value)
  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    return 0
  }
  return Math.min(pageNumber - 1, MAX_PAGE_INDEX)
}

export function MyAppointmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const listRef = useRef<HTMLElement>(null)
  const scope: AppointmentScope =
    searchParams.get('scope') === 'past' ? 'PAST' : 'UPCOMING'
  const page = pageIndexFrom(searchParams.get('page'))
  const { data, isPending, isError, isPlaceholderData } = useMyAppointments({
    scope,
    page,
  })
  const cancelMutation = useCancelAppointment()
  const [cancelling, setCancelling] = useState<ClientAppointment | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [cancelled, setCancelled] = useState<ClientAppointment | null>(null)

  const changePage = (nextPage: number) => {
    const params = new URLSearchParams(searchParams)
    if (nextPage === 0) {
      params.delete('page')
    } else {
      params.set('page', String(nextPage + 1))
    }
    setCancelled(null)
    setSearchParams(params)
    listRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const openCancel = (appointment: ClientAppointment) => {
    cancelMutation.reset()
    setCancelled(null)
    setCancelling(appointment)
    setDialogOpen(true)
  }

  const closeCancel = () => {
    if (!cancelMutation.isPending) {
      setDialogOpen(false)
    }
  }

  const confirmCancel = () => {
    if (!cancelling || cancelMutation.isPending) {
      return
    }
    cancelMutation.mutate(cancelling.id, {
      onSuccess: (appointment) => {
        setDialogOpen(false)
        setCancelled(appointment)
      },
    })
  }

  if (
    data &&
    !isPlaceholderData &&
    page > 0 &&
    page >= Math.max(data.totalPages, 1)
  ) {
    const params = new URLSearchParams(searchParams)
    if (data.totalPages <= 1) {
      params.delete('page')
    } else {
      params.set('page', String(data.totalPages))
    }
    return <Navigate to={{ search: params.toString() }} replace />
  }

  const finalError =
    cancelMutation.error instanceof ApiError &&
    (cancelMutation.error.status === 404 ||
      finalErrorCodes.has(cancelMutation.error.problem.code ?? ''))

  return (
    <div className="mx-auto flex max-w-200 flex-col gap-7 px-4 pt-8 pb-24 sm:px-8">
      <h1 className="text-4xl leading-[1.05] sm:text-[40px]">
        My appointments
      </h1>

      <nav aria-label="Appointment lists" className="flex gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.scope}
            to={{ search: tab.search }}
            aria-current={tab.scope === scope ? 'page' : undefined}
            onClick={() => setCancelled(null)}
            className={cn(
              'flex h-10 items-center rounded-full border px-5 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              tab.scope === scope
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border hover:bg-secondary',
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {cancelled && (
        <p
          role="status"
          className="rounded-lg bg-secondary px-3.5 py-3 text-sm font-medium"
        >
          Your {cancelled.offeringName} on{' '}
          {formatVisitTime(
            cancelled.startTime,
            cancelled.endTime,
            cancelled.business.timezone,
          )}{' '}
          has been cancelled.
        </p>
      )}

      <section
        ref={listRef}
        aria-label={scope === 'PAST' ? 'Past visits' : 'Upcoming visits'}
        className="flex scroll-mt-4 flex-col gap-4"
      >
        {isPending && <p className="text-muted-foreground">Loading…</p>}

        {isError && !data && (
          <p
            role="alert"
            className="rounded-lg bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive"
          >
            We couldn't load your appointments. Please try again.
          </p>
        )}

        {data && data.content.length === 0 && (
          <div className="flex flex-col items-center gap-4 rounded-[20px] border border-border bg-card px-6 py-10 text-center">
            <p className="text-muted-foreground">
              {scope === 'PAST'
                ? 'You have no past visits yet.'
                : 'You have no upcoming visits.'}
            </p>
            {scope === 'UPCOMING' && (
              <Link to="/" className={buttonVariants()}>
                Find a business
              </Link>
            )}
          </div>
        )}

        {data && data.content.length > 0 && (
          <ul
            className={cn(
              'flex flex-col gap-4 transition-opacity',
              isPlaceholderData && 'opacity-60',
            )}
          >
            {data.content.map((appointment) => (
              <li key={appointment.id}>
                <AppointmentCard
                  appointment={appointment}
                  past={scope === 'PAST'}
                  onCancel={openCancel}
                />
              </li>
            ))}
          </ul>
        )}

        {data && (
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            disabled={isPlaceholderData}
            onPageChange={changePage}
          />
        )}
      </section>

      <AlertDialog
        open={dialogOpen}
        onOpenChange={(open) => !open && closeCancel()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this visit?</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelling &&
                `${cancelling.offeringName} with ${cancelling.employeeName}, ${formatVisitTime(
                  cancelling.startTime,
                  cancelling.endTime,
                  cancelling.business.timezone,
                )}. The time will be freed for other clients.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {cancelMutation.isError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {describeCancelError(cancelMutation.error)}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelMutation.isPending}>
              {finalError ? 'Close' : 'Keep visit'}
            </AlertDialogCancel>
            {!finalError && (
              <AlertDialogAction
                variant="destructive"
                disabled={cancelMutation.isPending}
                onClick={confirmCancel}
              >
                {cancelMutation.isPending ? 'Cancelling…' : 'Cancel visit'}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function describeCancelError(error: Error): string {
  if (error instanceof ApiError) {
    if (error.problem.code === 'CANCELLATION_DEADLINE_PASSED') {
      return 'The free cancellation period has ended. Contact the business to change this visit.'
    }
    if (error.problem.code === 'APPOINTMENT_NOT_CANCELLABLE') {
      return 'This visit has already been cancelled or changed. The list has been refreshed.'
    }
    if (error.status === 404) {
      return "We couldn't find this visit. The list has been refreshed."
    }
    if (error.status === 401) {
      return 'Your session has expired. Please log in again.'
    }
  }
  return "We couldn't cancel this visit. Please try again."
}
