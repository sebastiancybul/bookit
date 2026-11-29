import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Link,
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router'
import { ArrowLeftIcon } from 'lucide-react'
import { cn } from 'cn'
import { ApiError } from '@/api/client'
import { BusinessMark } from '@/components/elements/BusinessMark'
import { SlotPicker } from '@/components/elements/SlotPicker'
import { SpecialistPicker } from '@/components/elements/SpecialistPicker'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { useAvailableSlots } from '@/hooks/useAvailableSlots'
import { useBusiness } from '@/hooks/useBusiness'
import { useBusinessEmployees } from '@/hooks/useBusinessEmployees'
import { useBusinessOfferings } from '@/hooks/useBusinessOfferings'
import { useCreateAppointment } from '@/hooks/useCreateAppointment'
import { useMe } from '@/hooks/useMe'
import { useToday } from '@/hooks/useToday'
import { formatSlotTime, isBookableDay } from '@/lib/booking-dates'
import { formatDuration, formatPrice } from '@/lib/format'
import { newIdempotencyKey } from '@/lib/idempotency'
import { nativeControlClassName } from '@/lib/styles'
import type { Appointment } from '@/services/appointments'
import type { Business } from '@/services/businesses'

export function BookingPage() {
  const { slug = '' } = useParams()
  const [searchParams] = useSearchParams()
  const offeringId = searchParams.get('offeringId') ?? ''
  const { data: business, isPending, error } = useBusiness(slug)

  if (business && business.slug !== slug) {
    return (
      <Navigate
        to={`/businesses/${business.slug}/book?${searchParams.toString()}`}
        replace
      />
    )
  }

  return (
    <div className="mx-auto flex max-w-300 flex-col gap-7 px-4 pt-8 pb-24 sm:px-8">
      <div className="flex flex-col gap-2">
        <Link
          to={`/businesses/${slug}`}
          className="flex items-center gap-1.5 self-start text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {business?.name ?? 'Back to the business'}
        </Link>
        <h1 className="text-4xl leading-[1.05] sm:text-[40px]">Book a visit</h1>
      </div>

      {isPending && <p className="text-muted-foreground">Loading…</p>}

      {error && !business && (
        <p role="alert" className="text-muted-foreground">
          {error instanceof ApiError && error.status === 404
            ? 'This business does not exist or is no longer listed.'
            : "We couldn't load this business. Please try again."}
        </p>
      )}

      {business && <BookingSteps business={business} offeringId={offeringId} />}
    </div>
  )
}

type BookingStepsProps = {
  business: Business
  offeringId: string
}

type BookingAttempt = {
  fingerprint: string
  idempotencyKey: string
}

type SelectionChanges = Partial<
  Record<'employeeId' | 'date' | 'start', string | null>
>

function BookingSteps({ business, offeringId }: BookingStepsProps) {
  const offeringsQuery = useBusinessOfferings(business.slug)
  const employeesQuery = useBusinessEmployees(business.slug)
  const [searchParams, setSearchParams] = useSearchParams()
  const today = useToday(business.timezone)
  const { data: user, isError: sessionCheckFailed } = useMe()
  const location = useLocation()
  const createMutation = useCreateAppointment()
  const [note, setNote] = useState('')
  const attempt = useRef<BookingAttempt | null>(null)

  const requestedDate = searchParams.get('date')
  const selectedDate =
    requestedDate &&
    isIsoDate(requestedDate) &&
    isBookableDay(requestedDate, today)
      ? requestedDate
      : today
  const employeeId = searchParams.get('employeeId')
  const employee =
    employeesQuery.data?.find(
      (item) => item.id === employeeId && item.offeringIds.includes(offeringId),
    ) ?? null
  const requestedStart = searchParams.get('start')
  const slotsQuery = useAvailableSlots(
    employee && requestedStart
      ? {
          slug: business.slug,
          offeringId,
          employeeId: employee.id,
          date: selectedDate,
        }
      : null,
  )
  const startTime = slotsQuery.data?.some(
    (slot) => slot.startTime === requestedStart,
  )
    ? requestedStart
    : null

  function updateSelection(changes: SelectionChanges) {
    if (createMutation.isPending) {
      return
    }
    createMutation.reset()
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value) {
            next.set(key, value)
          } else {
            next.delete(key)
          }
        }
        return next
      },
      { replace: true },
    )
  }

  function confirmBooking() {
    if (!employee || !startTime) {
      return
    }
    const clientNote = note.trim() || null
    const fingerprint = JSON.stringify([
      offeringId,
      employee.id,
      startTime,
      clientNote,
    ])
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, idempotencyKey: newIdempotencyKey() }
    }
    createMutation.mutate({
      body: { offeringId, employeeId: employee.id, startTime, clientNote },
      idempotencyKey: attempt.current.idempotencyKey,
    })
  }

  if (!offeringsQuery.data) {
    if (offeringsQuery.isPending) {
      return <p className="text-muted-foreground">Loading…</p>
    }
    return (
      <p role="alert" className="text-muted-foreground">
        We couldn't load the services. Please refresh the page.
      </p>
    )
  }

  const offering = offeringsQuery.data.find((item) => item.id === offeringId)
  if (!offering) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-muted-foreground">
          This service is not available. Please pick one from the list.
        </p>
        <Link to={`/businesses/${business.slug}`} className={buttonVariants()}>
          See services
        </Link>
      </div>
    )
  }

  if (createMutation.data) {
    return (
      <BookingConfirmation
        appointment={createMutation.data}
        business={business}
        employeeName={employee?.displayName ?? '—'}
      />
    )
  }

  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="flex min-w-0 flex-[999_1_35rem] flex-col gap-4">
        <StepCard number={1} title="Service">
          <div className="flex items-center justify-between gap-3 rounded-[14px] bg-muted px-4.5 py-4">
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold">{offering.name}</span>
              <span className="text-sm text-secondary-foreground">
                {formatDuration(offering.durationMinutes)} ·{' '}
                {formatPrice(offering.priceAmount, offering.currency)}
              </span>
            </span>
            <Link
              to={`/businesses/${business.slug}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Change
            </Link>
          </div>
        </StepCard>

        <StepCard number={2} title="Specialist">
          {employeesQuery.isPending && (
            <p className="text-muted-foreground">Loading…</p>
          )}
          {employeesQuery.isError && !employeesQuery.data && (
            <p role="alert" className="text-muted-foreground">
              We couldn't load the specialists. Please refresh the page.
            </p>
          )}
          {employeesQuery.data && (
            <SpecialistPicker
              employees={employeesQuery.data}
              offeringId={offering.id}
              selectedEmployeeId={employee?.id ?? null}
              onSelect={(picked) =>
                updateSelection({ employeeId: picked.id, start: null })
              }
            />
          )}
        </StepCard>

        <StepCard number={3} title="Day and time">
          {employee ? (
            <SlotPicker
              slug={business.slug}
              offeringId={offering.id}
              employeeId={employee.id}
              timeZone={business.timezone}
              today={today}
              date={selectedDate}
              onDateChange={(day) =>
                updateSelection({ date: day, start: null })
              }
              selectedStartTime={startTime}
              onSelectSlot={(picked) =>
                updateSelection({ start: picked.startTime })
              }
            />
          ) : (
            <p className="text-muted-foreground">
              Choose a specialist to see free times.
            </p>
          )}
        </StepCard>
      </div>

      <aside
        aria-labelledby="summary-heading"
        className="flex flex-[1_1_20rem] flex-col gap-5 rounded-[20px] bg-muted p-6"
      >
        <h2 id="summary-heading" className="text-[17px] font-bold">
          Summary
        </h2>
        <div className="flex items-center gap-3 rounded-[14px] bg-background p-3.5">
          <BusinessMark name={business.name} publicId={business.publicId} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-bold">{business.name}</span>
            <span className="text-[13px] text-secondary-foreground">
              {business.street}, {business.city}
            </span>
          </span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
          <dt className="text-secondary-foreground">Service</dt>
          <dd className="text-right font-semibold">{offering.name}</dd>
          <dt className="text-secondary-foreground">Specialist</dt>
          <dd className="text-right font-semibold">
            {employee?.displayName ?? '—'}
          </dd>
          <dt className="text-secondary-foreground">When</dt>
          <dd className="text-right font-semibold">
            {startTime ? formatSlotTime(startTime, business.timezone) : '—'}
          </dd>
          <dt className="border-t border-border pt-2.5 text-secondary-foreground">
            Total
          </dt>
          <dd className="border-t border-border pt-2.5 text-right text-lg font-extrabold">
            {formatPrice(offering.priceAmount, offering.currency)}
          </dd>
        </dl>
        {startTime && user && (
          <Field>
            <FieldLabel htmlFor="client-note">
              Note for the business (optional)
            </FieldLabel>
            <textarea
              id="client-note"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className={`${nativeControlClassName} min-h-20 bg-background py-3`}
            />
          </Field>
        )}
        {startTime && user === null ? (
          <Link
            to="/login"
            state={{ from: location }}
            className={cn(buttonVariants({ size: 'lg' }), 'w-full')}
          >
            Log in to book
          </Link>
        ) : (
          <Button
            type="button"
            size="lg"
            disabled={!startTime || !user || createMutation.isPending}
            onClick={confirmBooking}
            className="w-full"
          >
            {createMutation.isPending
              ? 'Booking…'
              : startTime
                ? 'Confirm booking'
                : 'Pick a time to continue'}
          </Button>
        )}
        {startTime && user === undefined && sessionCheckFailed && (
          <p role="alert" className="text-sm font-medium text-destructive">
            We couldn't check if you're logged in. Please refresh the page.
          </p>
        )}
        {createMutation.isError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {describeBookingError(createMutation.error)}
          </p>
        )}
        <p className="text-center text-[13px] text-secondary-foreground">
          {business.freeCancellationHours > 0
            ? `Free cancellation up to ${business.freeCancellationHours} h before.`
            : 'You can cancel any time before your visit.'}
        </p>
      </aside>
    </div>
  )
}

function describeBookingError(error: Error): string {
  if (error instanceof ApiError) {
    if (error.problem.code === 'SLOT_TAKEN') {
      return 'Someone has just booked this time. Please pick another one.'
    }
    if (error.problem.code === 'CLIENT_OVERLAP') {
      return 'You already have another visit at this time. Please pick a different time.'
    }
    if (error.status === 401) {
      return 'Your session has expired. Please log in again.'
    }
  }
  return "We couldn't book this visit. Please try again."
}

type BookingConfirmationProps = {
  appointment: Appointment
  business: Business
  employeeName: string
}

function BookingConfirmation({
  appointment,
  business,
  employeeName,
}: BookingConfirmationProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <section
      aria-labelledby="confirmation-heading"
      className="flex max-w-xl flex-col gap-5 rounded-[20px] border border-border p-6"
    >
      <h2
        id="confirmation-heading"
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl font-bold outline-none"
      >
        You're booked!
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
        <dt className="text-secondary-foreground">Service</dt>
        <dd className="text-right font-semibold">{appointment.offeringName}</dd>
        <dt className="text-secondary-foreground">Specialist</dt>
        <dd className="text-right font-semibold">{employeeName}</dd>
        <dt className="text-secondary-foreground">When</dt>
        <dd className="text-right font-semibold">
          {formatSlotTime(appointment.startTime, business.timezone)}
        </dd>
        <dt className="text-secondary-foreground">Where</dt>
        <dd className="text-right font-semibold">
          {business.name}, {business.street}, {business.city}
        </dd>
        <dt className="border-t border-border pt-2.5 text-secondary-foreground">
          Total
        </dt>
        <dd className="border-t border-border pt-2.5 text-right text-lg font-extrabold">
          {formatPrice(appointment.priceAmount, appointment.currency)}
        </dd>
      </dl>
      <div className="flex flex-wrap gap-3">
        <Link to="/appointments" className={buttonVariants()}>
          See my appointments
        </Link>
        <Link
          to={`/businesses/${business.slug}`}
          className={buttonVariants({ variant: 'outline' })}
        >
          Back to {business.name}
        </Link>
      </div>
    </section>
  )
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const parsed = new Date(`${value}T00:00:00Z`)
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  )
}

type StepCardProps = {
  number: number
  title: string
  children: ReactNode
}

function StepCard({ number, title, children }: StepCardProps) {
  const headingId = `step-${number}-heading`
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-[20px] border border-border p-6"
    >
      <h2
        id={headingId}
        className="flex items-center gap-2.5 text-[17px] font-bold"
      >
        <span
          aria-hidden="true"
          className="flex size-6.5 items-center justify-center rounded-full bg-foreground text-[13px] text-background"
        >
          {number}
        </span>
        {title}
      </h2>
      {children}
    </section>
  )
}
