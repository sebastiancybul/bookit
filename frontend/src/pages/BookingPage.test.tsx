import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { BookingPage } from '@/pages/BookingPage'
import { BusinessPage } from '@/pages/BusinessPage'
import { createAppointment, type Appointment } from '@/services/appointments'
import { getMe, type User } from '@/services/auth'
import { getAvailableSlots } from '@/services/availability'
import { getBusiness, type Business } from '@/services/businesses'
import {
  listBusinessEmployees,
  type PublicEmployee,
} from '@/services/employees'
import {
  listBusinessOfferings,
  type PublicOffering,
} from '@/services/offerings'

vi.mock('@/services/businesses', () => ({
  getBusiness: vi.fn(),
}))

vi.mock('@/services/employees', () => ({
  listBusinessEmployees: vi.fn(),
}))

vi.mock('@/services/offerings', () => ({
  listBusinessOfferings: vi.fn(),
}))

vi.mock('@/services/availability', () => ({
  getAvailableSlots: vi.fn(),
}))

vi.mock('@/services/auth', () => ({
  getMe: vi.fn(),
}))

vi.mock('@/services/appointments', () => ({
  createAppointment: vi.fn(),
}))

const SLUG = 'k3f9x2ab-barber-shop-krakow'

const business: Business = {
  publicId: 'k3f9x2ab',
  slug: SLUG,
  name: 'Barber Shop',
  description: null,
  category: {
    code: 'BARBER',
    name: 'Barber',
  },
  phone: '123456789',
  email: null,
  street: 'Floriańska 1',
  city: 'Kraków',
  postalCode: '31-019',
  timezone: 'Europe/Warsaw',
  freeCancellationHours: 24,
  slotIntervalMinutes: 15,
}

const haircut: PublicOffering = {
  id: 'off-haircut',
  name: "Men's haircut",
  description: null,
  priceAmount: 8000,
  currency: 'PLN',
  durationMinutes: 45,
}

const beard: PublicOffering = {
  id: 'off-beard',
  name: 'Beard trim',
  description: null,
  priceAmount: 4000,
  currency: 'PLN',
  durationMinutes: 30,
}

const anna: PublicEmployee = {
  id: 'emp-anna',
  displayName: 'Anna K.',
  position: 'Senior barber',
  offeringIds: [haircut.id, beard.id],
}

const bartek: PublicEmployee = {
  id: 'emp-bartek',
  displayName: 'Bartek W.',
  position: null,
  offeringIds: [haircut.id],
}

const celina: PublicEmployee = {
  id: 'emp-celina',
  displayName: 'Celina Z.',
  position: null,
  offeringIds: [beard.id],
}

const client: User = {
  id: 'user-ewa',
  firstName: 'Ewa',
  lastName: 'Lis',
  email: 'ewa@test.pl',
  roles: ['ROLE_CLIENT'],
}

const START = '2026-11-26T10:30:00Z'

const booked: Appointment = {
  id: 'apt-1',
  offeringId: haircut.id,
  offeringName: "Men's haircut",
  employeeId: anna.id,
  startTime: START,
  endTime: '2026-11-26T11:15:00Z',
  status: 'CONFIRMED',
  priceAmount: 8000,
  currency: 'PLN',
  clientNote: null,
}

const pickedUrl = `/businesses/${SLUG}/book?offeringId=${haircut.id}&employeeId=${anna.id}&date=2026-11-26&start=${START}`

function conflict(code: string) {
  return new ApiError({ status: 409, code })
}

function idempotencyKeys() {
  return vi
    .mocked(createAppointment)
    .mock.calls.map(([input]) => input.idempotencyKey)
}

function renderAt(url: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  const router = createMemoryRouter(
    [
      { path: '/businesses/:slug', element: <BusinessPage /> },
      { path: '/businesses/:slug/book', element: <BookingPage /> },
      { path: '/login', element: <p>Login page</p> },
    ],
    { initialEntries: [url] },
  )
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

function summary() {
  return within(screen.getByRole('complementary', { name: 'Summary' }))
}

async function findSummary() {
  return within(await screen.findByRole('complementary', { name: 'Summary' }))
}

describe('BookingPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-26T09:20:00Z'))
    vi.mocked(getBusiness).mockReset()
    vi.mocked(getBusiness).mockResolvedValue(business)
    vi.mocked(listBusinessOfferings).mockReset()
    vi.mocked(listBusinessOfferings).mockResolvedValue([haircut, beard])
    vi.mocked(listBusinessEmployees).mockReset()
    vi.mocked(listBusinessEmployees).mockResolvedValue([anna, bartek, celina])
    vi.mocked(getAvailableSlots).mockReset()
    vi.mocked(getAvailableSlots).mockResolvedValue([
      { startTime: '2026-11-26T10:30:00Z', localTime: '11:30' },
      { startTime: '2026-11-26T10:45:00Z', localTime: '11:45' },
    ])
    vi.mocked(getMe).mockReset()
    vi.mocked(getMe).mockResolvedValue(client)
    vi.mocked(createAppointment).mockReset()
    vi.mocked(createAppointment).mockResolvedValue(booked)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('walks from specialist to time and fills the summary', async () => {
    const user = userEvent.setup()
    renderAt(`/businesses/${SLUG}/book?offeringId=${haircut.id}`)

    expect(
      await screen.findByRole('heading', { name: 'Book a visit' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Choose a specialist to see free times.'),
    ).toBeInTheDocument()
    expect(
      summary().getByRole('button', { name: 'Pick a time to continue' }),
    ).toBeDisabled()

    await user.click(await screen.findByRole('button', { name: /Anna K\./ }))
    await user.click(await screen.findByRole('button', { name: '11:30' }))

    expect(getAvailableSlots).toHaveBeenCalledWith({
      slug: SLUG,
      offeringId: haircut.id,
      employeeId: anna.id,
      date: '2026-11-26',
    })
    expect(summary().getByText("Men's haircut")).toBeInTheDocument()
    expect(summary().getByText('Anna K.')).toBeInTheDocument()
    expect(summary().getByText('Thu 26 Nov, 11:30')).toBeInTheDocument()
    expect(summary().getByText(/80/)).toBeInTheDocument()
    expect(
      summary().getByRole('button', { name: 'Confirm booking' }),
    ).toBeEnabled()
  })

  it('lists only specialists who perform the service', async () => {
    renderAt(`/businesses/${SLUG}/book?offeringId=${haircut.id}`)

    const specialists = await screen.findByRole('group', { name: 'Specialist' })

    expect(
      within(specialists).getByRole('button', { name: /Anna K\./ }),
    ).toBeInTheDocument()
    expect(
      within(specialists).getByRole('button', { name: /Bartek W\./ }),
    ).toBeInTheDocument()
    expect(
      within(specialists).queryByRole('button', { name: /Celina Z\./ }),
    ).not.toBeInTheDocument()
  })

  it('clears the picked time when the specialist changes', async () => {
    const user = userEvent.setup()
    renderAt(`/businesses/${SLUG}/book?offeringId=${haircut.id}`)

    await user.click(await screen.findByRole('button', { name: /Anna K\./ }))
    await user.click(await screen.findByRole('button', { name: '11:30' }))
    expect(summary().getByText('Thu 26 Nov, 11:30')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Bartek W\./ }))

    expect(summary().queryByText('Thu 26 Nov, 11:30')).not.toBeInTheDocument()
    expect(
      summary().getByRole('button', { name: 'Pick a time to continue' }),
    ).toBeDisabled()
  })

  it('moves a day that has passed to today after midnight', async () => {
    const user = userEvent.setup()
    renderAt(`/businesses/${SLUG}/book?offeringId=${haircut.id}`)
    await user.click(await screen.findByRole('button', { name: /Anna K\./ }))
    await user.click(await screen.findByRole('button', { name: 'Fri 27' }))
    await user.click(screen.getByRole('button', { name: 'Thu 26' }))
    await screen.findByRole('button', { name: '11:30' })

    vi.setSystemTime(new Date('2026-11-26T23:30:00Z'))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await user.click(screen.getByRole('button', { name: /Bartek W\./ }))

    expect(screen.getByRole('button', { name: 'Fri 27' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(getAvailableSlots).toHaveBeenLastCalledWith(
      expect.objectContaining({ employeeId: bartek.id, date: '2026-11-27' }),
    )
  })

  it('explains an unknown service and links back to the list', async () => {
    renderAt(`/businesses/${SLUG}/book?offeringId=unknown`)

    expect(
      await screen.findByText(
        'This service is not available. Please pick one from the list.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See services' })).toHaveAttribute(
      'href',
      `/businesses/${SLUG}`,
    )
  })

  it('is reached from the Book button on the business page', async () => {
    const user = userEvent.setup()
    const router = renderAt(`/businesses/${SLUG}`)

    await user.click(
      await screen.findByRole('link', { name: "Book Men's haircut" }),
    )

    expect(router.state.location.pathname).toBe(`/businesses/${SLUG}/book`)
    expect(router.state.location.search).toBe(`?offeringId=${haircut.id}`)
    expect(
      await screen.findByRole('heading', { name: 'Book a visit' }),
    ).toBeInTheDocument()
  })

  it('restores the picked specialist, day and time from the URL', async () => {
    renderAt(pickedUrl)

    expect(
      await (
        await findSummary()
      ).findByRole('button', { name: 'Confirm booking' }),
    ).toBeEnabled()
    expect(summary().getByText('Anna K.')).toBeInTheDocument()
    expect(summary().getByText('Thu 26 Nov, 11:30')).toBeInTheDocument()
    expect(getAvailableSlots).toHaveBeenCalledTimes(1)
  })

  it('ignores a time that is not in the latest free slots', async () => {
    renderAt(pickedUrl.replace(START, '2026-11-26T12:00:00Z'))

    await screen.findByRole('button', { name: '11:30' })

    expect(
      summary().getByRole('button', { name: 'Pick a time to continue' }),
    ).toBeDisabled()
    expect(summary().queryByText(/Thu 26 Nov/)).not.toBeInTheDocument()
  })

  it.each(['abc', '2026-02-31', '2026-11-25', '2027-06-01'])(
    'falls back to today for the date %s in the URL',
    async (date) => {
      renderAt(pickedUrl.replace('date=2026-11-26', `date=${date}`))

      await screen.findByRole('button', { name: '11:30' })

      expect(getAvailableSlots).toHaveBeenCalledWith(
        expect.objectContaining({ date: '2026-11-26' }),
      )
      expect(getAvailableSlots).not.toHaveBeenCalledWith(
        expect.objectContaining({ date }),
      )
    },
  )

  it('ignores a specialist who does not perform the service', async () => {
    renderAt(pickedUrl.replace(anna.id, celina.id))

    expect(
      await screen.findByText('Choose a specialist to see free times.'),
    ).toBeInTheDocument()
    expect(getAvailableSlots).not.toHaveBeenCalled()
  })

  it('asks a guest to log in and keeps the choice for after login', async () => {
    vi.mocked(getMe).mockResolvedValue(null)
    const user = userEvent.setup()
    const router = renderAt(pickedUrl)

    await user.click(
      await (
        await findSummary()
      ).findByRole('link', { name: 'Log in to book' }),
    )

    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.state).toEqual({
      from: expect.objectContaining({
        pathname: `/businesses/${SLUG}/book`,
        search: expect.stringContaining(`start=${START}`),
      }),
    })
    expect(screen.queryByLabelText(/Note for the business/)).toBeNull()
  })

  it('books the visit with the note and shows the confirmation', async () => {
    const user = userEvent.setup()
    renderAt(pickedUrl)

    await user.type(
      await screen.findByLabelText('Note for the business (optional)'),
      '  First visit  ',
    )
    await user.click(summary().getByRole('button', { name: 'Confirm booking' }))

    const heading = await screen.findByRole('heading', {
      name: "You're booked!",
    })
    expect(heading).toHaveFocus()
    expect(vi.mocked(createAppointment).mock.calls[0][0]).toEqual({
      body: {
        offeringId: haircut.id,
        employeeId: anna.id,
        startTime: START,
        clientNote: 'First visit',
      },
      idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
    })
    expect(screen.getByText('Thu 26 Nov, 11:30')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Back to Barber Shop' }),
    ).toHaveAttribute('href', `/businesses/${SLUG}`)
    expect(
      screen.getByRole('link', { name: 'See my appointments' }),
    ).toHaveAttribute('href', '/appointments')
  })

  it('refreshes free times and asks for another one when the slot was taken', async () => {
    vi.mocked(getAvailableSlots)
      .mockResolvedValueOnce([
        { startTime: START, localTime: '11:30' },
        { startTime: '2026-11-26T10:45:00Z', localTime: '11:45' },
      ])
      .mockResolvedValue([
        { startTime: '2026-11-26T10:45:00Z', localTime: '11:45' },
      ])
    vi.mocked(createAppointment).mockRejectedValue(conflict('SLOT_TAKEN'))
    const user = userEvent.setup()
    renderAt(pickedUrl)

    await user.click(
      await (
        await findSummary()
      ).findByRole('button', { name: 'Confirm booking' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Someone has just booked this time. Please pick another one.',
    )
    expect(getAvailableSlots).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: '11:30' })).toBeNull()
    expect(
      summary().getByRole('button', { name: 'Pick a time to continue' }),
    ).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '11:45' }))

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('explains that the client already has a visit at this time', async () => {
    vi.mocked(createAppointment).mockRejectedValue(conflict('CLIENT_OVERLAP'))
    const user = userEvent.setup()
    renderAt(pickedUrl)

    await user.click(
      await (
        await findSummary()
      ).findByRole('button', { name: 'Confirm booking' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You already have another visit at this time.',
    )
  })

  it('keeps the choice while the booking is being sent', async () => {
    let respond: (appointment: Appointment) => void = () => {}
    vi.mocked(createAppointment).mockReturnValue(
      new Promise((resolve) => {
        respond = resolve
      }),
    )
    const user = userEvent.setup()
    const router = renderAt(pickedUrl)

    await user.click(
      await (
        await findSummary()
      ).findByRole('button', {
        name: 'Confirm booking',
      }),
    )
    expect(summary().getByRole('button', { name: 'Booking…' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '11:45' }))

    expect(router.state.location.search).toContain(`start=${START}`)
    act(() => respond(booked))
    expect(
      await screen.findByRole('heading', { name: "You're booked!" }),
    ).toBeInTheDocument()
    expect(createAppointment).toHaveBeenCalledTimes(1)
  })

  it('offers to log in again when the session has expired', async () => {
    vi.mocked(createAppointment).mockRejectedValue(
      new ApiError({ status: 401 }),
    )
    const user = userEvent.setup()
    renderAt(pickedUrl)

    await user.click(
      await (
        await findSummary()
      ).findByRole('button', {
        name: 'Confirm booking',
      }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your session has expired. Please log in again.',
    )
    expect(
      summary().getByRole('link', { name: 'Log in to book' }),
    ).toHaveAttribute('href', '/login')
  })

  it('explains a failed login check instead of a silently disabled button', async () => {
    vi.mocked(getMe).mockRejectedValue(new ApiError({ status: 503 }))
    renderAt(pickedUrl)

    expect(
      await screen.findByRole('alert', {}, { timeout: 5000 }),
    ).toHaveTextContent(
      "We couldn't check if you're logged in. Please refresh the page.",
    )
    expect(
      summary().getByRole('button', { name: 'Confirm booking' }),
    ).toBeDisabled()
  })

  it('retries with the same idempotency key until the choice changes', async () => {
    vi.mocked(createAppointment).mockRejectedValue(
      new TypeError('Failed to fetch'),
    )
    const user = userEvent.setup()
    renderAt(pickedUrl)
    const confirm = await (
      await findSummary()
    ).findByRole('button', {
      name: 'Confirm booking',
    })

    await user.click(confirm)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "We couldn't book this visit. Please try again.",
    )
    await user.click(confirm)
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: '11:45' }))
    await user.click(summary().getByRole('button', { name: 'Confirm booking' }))
    await screen.findByRole('alert')

    const [first, retry, changed] = idempotencyKeys()
    expect(retry).toBe(first)
    expect(changed).not.toBe(first)
  })
})
