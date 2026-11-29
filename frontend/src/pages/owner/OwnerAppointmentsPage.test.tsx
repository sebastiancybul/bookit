import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { OwnerAppointmentsPage } from '@/pages/owner/OwnerAppointmentsPage'
import { getMyBusiness, type Business } from '@/services/businesses'
import { listMyEmployees, type Employee } from '@/services/employees'
import {
  changeOwnerAppointment,
  getOwnerDay,
  type OwnerAppointment,
} from '@/services/ownerAppointments'

vi.mock('@/services/businesses', () => ({
  getMyBusiness: vi.fn(),
}))

vi.mock('@/services/employees', () => ({
  listMyEmployees: vi.fn(),
}))

vi.mock('@/services/ownerAppointments', () => ({
  getOwnerDay: vi.fn(),
  changeOwnerAppointment: vi.fn(),
}))

const NOW = new Date('2026-12-02T10:20:00Z')

const business: Business = {
  publicId: 'k3f9x2ab',
  slug: 'k3f9x2ab-barber-shop-krakow',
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

const employees: Employee[] = [
  {
    id: 'emp-anna',
    displayName: 'Anna',
    position: null,
    offeringIds: [],
    accountEmail: null,
  },
  {
    id: 'emp-bart',
    displayName: 'Bart',
    position: null,
    offeringIds: [],
    accountEmail: null,
  },
]

function appointment(overrides: Partial<OwnerAppointment>): OwnerAppointment {
  return {
    id: 'apt-started',
    status: 'CONFIRMED',
    startTime: '2026-12-02T10:00:00Z',
    endTime: '2026-12-02T10:45:00Z',
    employeeId: 'emp-anna',
    employeeName: 'Anna',
    offeringName: "Men's haircut",
    priceAmount: 8000,
    currency: 'PLN',
    client: {
      firstName: 'Ola',
      lastName: 'Lis',
      phone: '+48600300400',
    },
    clientNote: null,
    cancelledBy: null,
    ...overrides,
  }
}

const started = appointment({})
const future = appointment({
  id: 'apt-future',
  startTime: '2026-12-02T13:00:00Z',
  endTime: '2026-12-02T13:30:00Z',
  employeeId: 'emp-bart',
  employeeName: 'Bart',
  offeringName: 'Beard trim',
  client: {
    firstName: 'Jan',
    lastName: 'Rak',
    phone: '+48500100200',
  },
})
const cancelled = appointment({
  id: 'apt-cancelled',
  status: 'CANCELLED',
  startTime: '2026-12-02T15:00:00Z',
  endTime: '2026-12-02T15:45:00Z',
  cancelledBy: 'CLIENT',
  client: {
    firstName: 'Ewa',
    lastName: 'Kot',
    phone: '+48700100200',
  },
})
const orphan = appointment({
  id: 'apt-orphan',
  startTime: '2026-12-02T08:00:00Z',
  endTime: '2026-12-02T08:30:00Z',
  employeeId: 'emp-gone',
  employeeName: 'Celina',
  status: 'COMPLETED',
})

function dayOf(date: string, appointments: OwnerAppointment[]) {
  return { date, timezone: 'Europe/Warsaw', appointments }
}

function renderPage(url: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  const router = createMemoryRouter(
    [{ path: '/owner/appointments', element: <OwnerAppointmentsPage /> }],
    { initialEntries: [url] },
  )
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

describe('OwnerAppointmentsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    vi.mocked(getMyBusiness).mockReset().mockResolvedValue(business)
    vi.mocked(listMyEmployees).mockReset().mockResolvedValue(employees)
    vi.mocked(getOwnerDay)
      .mockReset()
      .mockImplementation(async (date) =>
        dayOf(date, date === '2026-12-02' ? [started, future, cancelled] : []),
      )
    vi.mocked(changeOwnerAppointment).mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows today by specialist with cancelled visits listed below', async () => {
    renderPage('/owner/appointments')

    const anna = await screen.findByRole('list', { name: 'Visits with Anna' })
    expect(
      within(anna).getByRole('button', {
        name: "Ola Lis, 11:00–11:45, Men's haircut, Confirmed",
      }),
    ).toBeInTheDocument()
    const bart = screen.getByRole('list', { name: 'Visits with Bart' })
    expect(within(bart).getByRole('button', { name: /Jan Rak/ })).toBeVisible()
    expect(getOwnerDay).toHaveBeenCalledWith('2026-12-02')
    expect(
      screen.getByText(/Wednesday, 2 December 2026 · 2 visits/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ewa Kot, / })).toBeNull()
    const cancelledList = screen.getByRole('region', { name: 'Cancelled (1)' })
    expect(within(cancelledList).getByText(/by client/)).toBeInTheDocument()
  })

  it('gives a deleted employee with visits their own column', async () => {
    vi.mocked(getOwnerDay).mockResolvedValue(dayOf('2026-12-02', [orphan]))

    renderPage('/owner/appointments')

    expect(
      await screen.findByRole('list', { name: 'Visits with Celina' }),
    ).toBeInTheDocument()
  })

  it('moves between days through the URL', async () => {
    const user = userEvent.setup()
    const router = renderPage('/owner/appointments?date=2026-12-05')

    expect(
      await screen.findByText(/Saturday, 5 December 2026 · 0 visits/),
    ).toBeInTheDocument()
    expect(screen.getByText('No visits on this day.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next day' }))
    expect(router.state.location.search).toBe('?date=2026-12-06')
    await waitFor(() => expect(getOwnerDay).toHaveBeenCalledWith('2026-12-06'))

    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(router.state.location.search).toBe('')
  })

  it('falls back to today for a date the backend would reject', async () => {
    renderPage('/owner/appointments?date=2040-01-01')

    await screen.findByRole('list', { name: 'Visits with Anna' })
    expect(getOwnerDay).toHaveBeenCalledWith('2026-12-02')
    expect(getOwnerDay).not.toHaveBeenCalledWith('2040-01-01')
  })

  it('falls back to today for a broken date in the URL', async () => {
    renderPage('/owner/appointments?date=2026-02-30')

    await screen.findByRole('list', { name: 'Visits with Anna' })
    expect(getOwnerDay).toHaveBeenCalledWith('2026-12-02')
  })

  it('marks a started visit as completed', async () => {
    const user = userEvent.setup()
    vi.mocked(changeOwnerAppointment).mockResolvedValue({
      ...started,
      status: 'COMPLETED',
    })
    renderPage('/owner/appointments')

    await user.click(await screen.findByRole('button', { name: /Ola Lis, / }))
    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByRole('link', { name: '+48600300400' }),
    ).toHaveAttribute('href', 'tel:+48600300400')
    expect(
      within(dialog).queryByRole('button', { name: 'Cancel visit' }),
    ).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Completed' }))

    expect(changeOwnerAppointment).toHaveBeenCalledWith(
      { id: 'apt-started', action: 'complete' },
      expect.anything(),
    )
    expect(
      await screen.findByText(
        'The visit of Ola Lis has been marked as completed.',
      ),
    ).toBeInTheDocument()
    await waitFor(() => expect(getOwnerDay).toHaveBeenCalledTimes(2))
  })

  it('cancels a future visit only after confirming', async () => {
    const user = userEvent.setup()
    vi.mocked(changeOwnerAppointment).mockResolvedValue({
      ...future,
      status: 'CANCELLED',
      cancelledBy: 'BUSINESS',
    })
    renderPage('/owner/appointments')

    await user.click(await screen.findByRole('button', { name: /Jan Rak, / }))
    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).queryByRole('button', { name: 'Completed' }),
    ).toBeNull()
    await user.click(
      within(dialog).getByRole('button', { name: 'Cancel visit' }),
    )
    expect(changeOwnerAppointment).not.toHaveBeenCalled()
    await user.click(
      within(dialog).getByRole('button', { name: 'Yes, cancel visit' }),
    )

    expect(changeOwnerAppointment).toHaveBeenCalledWith(
      { id: 'apt-future', action: 'cancel' },
      expect.anything(),
    )
    expect(
      await screen.findByText('The visit of Jan Rak has been cancelled.'),
    ).toBeInTheDocument()
  })

  it('switches the buttons when the visit starts while the page is open', async () => {
    const user = userEvent.setup()
    renderPage('/owner/appointments')
    await user.click(await screen.findByRole('button', { name: /Jan Rak, / }))
    expect(screen.getByRole('button', { name: 'Cancel visit' })).toBeVisible()

    vi.setSystemTime(new Date('2026-12-02T13:00:00Z'))
    window.dispatchEvent(new Event('focus'))

    expect(
      await screen.findByRole('button', { name: 'Completed' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel visit' })).toBeNull()
  })

  it('explains a conflict and refreshes the day', async () => {
    const user = userEvent.setup()
    vi.mocked(changeOwnerAppointment).mockRejectedValue(
      new ApiError({ status: 409, code: 'APPOINTMENT_NOT_CONFIRMED' }),
    )
    renderPage('/owner/appointments')

    await user.click(await screen.findByRole('button', { name: /Ola Lis, / }))
    await user.click(screen.getByRole('button', { name: 'No-show' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This visit was changed in the meantime. The calendar has been refreshed.',
    )
    await waitFor(() => expect(getOwnerDay).toHaveBeenCalledTimes(2))
  })

  it('starts a reopened visit from scratch', async () => {
    const user = userEvent.setup()
    renderPage('/owner/appointments')

    await user.click(await screen.findByRole('button', { name: /Jan Rak, / }))
    await user.click(screen.getByRole('button', { name: 'Cancel visit' }))
    expect(
      screen.getByRole('button', { name: 'Yes, cancel visit' }),
    ).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(screen.getByRole('button', { name: /Jan Rak, / }))
    expect(
      await screen.findByRole('button', { name: 'Cancel visit' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Yes, cancel visit' }),
    ).toBeNull()
  })

  it('keeps drawing the previous day on its own date while the next one loads', async () => {
    const user = userEvent.setup()
    renderPage('/owner/appointments')
    await screen.findByRole('button', { name: /Ola Lis, 11:00–11:45/ })
    vi.mocked(getOwnerDay).mockImplementation(() => new Promise(() => {}))

    await user.click(screen.getByRole('button', { name: 'Next day' }))

    expect(
      await screen.findByText('Thursday, 3 December 2026'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Ola Lis, 11:00–11:45/ }),
    ).toBeInTheDocument()
  })

  it('filters the calendar by specialist through the URL', async () => {
    const user = userEvent.setup()
    const router = renderPage('/owner/appointments')
    await screen.findByRole('list', { name: 'Visits with Anna' })
    const filter = screen.getByRole('group', { name: 'Specialists' })

    await user.click(within(filter).getByRole('button', { name: /Bart/ }))

    expect(router.state.location.search).toBe('?specialists=emp-bart')
    expect(screen.queryByRole('list', { name: 'Visits with Anna' })).toBeNull()
    expect(screen.getByRole('list', { name: 'Visits with Bart' })).toBeVisible()
    expect(screen.getByText(/1 visit · filtered/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Cancelled/ })).toBeNull()
    expect(
      within(filter).getByRole('button', { name: /Bart/ }),
    ).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(filter).getByRole('button', { name: /Anna/ }))
    expect(router.state.location.search).toBe('')

    await user.click(within(filter).getByRole('button', { name: /Anna/ }))
    await user.click(within(filter).getByRole('button', { name: 'All' }))
    expect(router.state.location.search).toBe('')
    expect(screen.getByRole('list', { name: 'Visits with Bart' })).toBeVisible()
  })

  it('keeps the specialist filter when moving to another day', async () => {
    const user = userEvent.setup()
    const router = renderPage('/owner/appointments?specialists=emp-anna')

    await screen.findByRole('list', { name: 'Visits with Anna' })
    expect(screen.queryByRole('list', { name: 'Visits with Bart' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Next day' }))

    expect(router.state.location.search).toBe(
      '?specialists=emp-anna&date=2026-12-03',
    )
  })

  it('points to the employees page when there are no specialists', async () => {
    vi.mocked(listMyEmployees).mockResolvedValue([])
    vi.mocked(getOwnerDay).mockResolvedValue(dayOf('2026-12-02', []))

    renderPage('/owner/appointments')

    expect(
      await screen.findByRole('link', { name: 'Add employees' }),
    ).toHaveAttribute('href', '/owner/employees')
  })
})
