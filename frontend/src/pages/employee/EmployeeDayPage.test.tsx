import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { EmployeeDayPage } from '@/pages/employee/EmployeeDayPage'
import {
  changeEmployeeAppointment,
  getEmployeeDay,
} from '@/services/employeeAppointments'
import type { OwnerAppointment } from '@/services/ownerAppointments'

vi.mock('@/services/employeeAppointments', () => ({
  getEmployeeDay: vi.fn(),
  changeEmployeeAppointment: vi.fn(),
}))

const NOW = new Date('2026-12-02T10:20:00Z')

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
    clientNote: 'Short on the sides',
    cancelledBy: null,
    ...overrides,
  }
}

const started = appointment({})
const future = appointment({
  id: 'apt-future',
  startTime: '2026-12-02T13:00:00Z',
  endTime: '2026-12-02T13:30:00Z',
  offeringName: 'Beard trim',
  clientNote: null,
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
  clientNote: null,
  client: {
    firstName: 'Ewa',
    lastName: 'Kot',
    phone: '+48700100200',
  },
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
    [{ path: '/employee', element: <EmployeeDayPage /> }],
    { initialEntries: [url] },
  )
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

function card(name: RegExp) {
  return screen.getByRole('article', { name })
}

describe('EmployeeDayPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    vi.mocked(getEmployeeDay)
      .mockReset()
      .mockImplementation(async (date) =>
        dayOf(date, date === '2026-12-02' ? [started, future, cancelled] : []),
      )
    vi.mocked(changeEmployeeAppointment).mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("lists today's visits with attendance buttons only for started ones", async () => {
    renderPage('/employee')

    const list = await screen.findByRole('list', { name: 'Visits' })
    expect(within(list).getAllByRole('article')).toHaveLength(3)
    expect(getEmployeeDay).toHaveBeenCalledWith('2026-12-02')
    expect(
      screen.getByText(/Wednesday, 2 December 2026 · 2 visits/),
    ).toBeInTheDocument()

    const ola = card(/11:00–11:45 · Ola Lis/)
    expect(
      within(ola).getByRole('link', { name: '+48600300400' }),
    ).toHaveAttribute('href', 'tel:+48600300400')
    expect(within(ola).getByText('Short on the sides')).toBeInTheDocument()
    expect(
      within(ola).getByRole('button', { name: 'Completed' }),
    ).toBeInTheDocument()

    const jan = card(/14:00–14:30 · Jan Rak/)
    expect(within(jan).queryByRole('button')).toBeNull()

    const ewa = card(/Ewa Kot/)
    expect(within(ewa).getByText('Cancelled by the client')).toBeInTheDocument()
    expect(within(ewa).queryByRole('button')).toBeNull()
  })

  it('marks a started visit as completed', async () => {
    const user = userEvent.setup()
    vi.mocked(changeEmployeeAppointment).mockResolvedValue({
      ...started,
      status: 'COMPLETED',
    })
    renderPage('/employee')

    await screen.findByRole('list', { name: 'Visits' })
    await user.click(
      within(card(/Ola Lis/)).getByRole('button', { name: 'Completed' }),
    )

    expect(changeEmployeeAppointment).toHaveBeenCalledWith(
      { id: 'apt-started', action: 'complete' },
      expect.anything(),
    )
    expect(
      await screen.findByText(
        'The visit of Ola Lis has been marked as completed.',
      ),
    ).toBeInTheDocument()
    await waitFor(() => expect(getEmployeeDay).toHaveBeenCalledTimes(2))
  })

  it('explains a conflict and refreshes the list', async () => {
    const user = userEvent.setup()
    vi.mocked(changeEmployeeAppointment).mockRejectedValue(
      new ApiError({ status: 409, code: 'APPOINTMENT_NOT_CONFIRMED' }),
    )
    renderPage('/employee')

    await screen.findByRole('list', { name: 'Visits' })
    await user.click(
      within(card(/Ola Lis/)).getByRole('button', { name: 'No-show' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This visit was changed in the meantime. The list has been refreshed.',
    )
    await waitFor(() => expect(getEmployeeDay).toHaveBeenCalledTimes(2))
  })

  it('moves between days through the URL', async () => {
    const user = userEvent.setup()
    const router = renderPage('/employee?date=2026-12-05')

    expect(
      await screen.findByText(/Saturday, 5 December 2026 · 0 visits/),
    ).toBeInTheDocument()
    expect(screen.getByText('No visits on this day.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next day' }))
    expect(router.state.location.search).toBe('?date=2026-12-06')
    await waitFor(() =>
      expect(getEmployeeDay).toHaveBeenCalledWith('2026-12-06'),
    )

    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(router.state.location.search).toBe('')
  })

  it('tells an unlinked employee to log in again', async () => {
    vi.mocked(getEmployeeDay).mockRejectedValue(
      new ApiError({ status: 404, title: 'Not Found' }),
    )
    renderPage('/employee')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your account is no longer linked to a business.',
    )
    expect(screen.queryByRole('button', { name: 'Next day' })).toBeNull()
  })
  it('asks a newly linked employee to log in again', async () => {
    vi.mocked(getEmployeeDay).mockRejectedValue(
      new ApiError({ status: 403, title: 'Forbidden' }),
    )
    renderPage('/employee')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Log out and log in again to open the employee panel.',
    )
  })
})
