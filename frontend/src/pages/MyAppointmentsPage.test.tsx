import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { MyAppointmentsPage } from '@/pages/MyAppointmentsPage'
import {
  cancelAppointment,
  listMyAppointments,
  type ClientAppointment,
  type ClientAppointmentPage,
} from '@/services/appointments'

vi.mock('@/services/appointments', () => ({
  listMyAppointments: vi.fn(),
  cancelAppointment: vi.fn(),
}))

const haircut: ClientAppointment = {
  id: 'apt-1',
  status: 'CONFIRMED',
  startTime: '2026-12-05T13:00:00Z',
  endTime: '2026-12-05T13:45:00Z',
  offeringName: "Men's haircut",
  priceAmount: 8000,
  currency: 'PLN',
  clientNote: null,
  employeeName: 'Anna K.',
  business: {
    name: 'Barber Shop',
    slug: 'k3f9x2ab-barber-shop-krakow',
    street: 'Floriańska 1',
    city: 'Kraków',
    timezone: 'Europe/Warsaw',
  },
  cancellable: true,
  freeCancellationUntil: '2026-12-04T13:00:00Z',
  cancelledBy: null,
}

function pageOf(
  content: ClientAppointment[],
  page = 0,
  totalPages = content.length > 0 ? 1 : 0,
): ClientAppointmentPage {
  return {
    content,
    page,
    size: 10,
    totalElements: content.length,
    totalPages,
  }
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
    [
      { path: '/appointments', element: <MyAppointmentsPage /> },
      { path: '/', element: <p>Home</p> },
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

function searchOf(router: ReturnType<typeof createMemoryRouter>) {
  return router.state.location.search
}

async function openCancelDialog() {
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Cancel visit' }))
  return { user, dialog: await screen.findByRole('alertdialog') }
}

describe('MyAppointmentsPage', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
    vi.mocked(listMyAppointments).mockReset()
    vi.mocked(listMyAppointments).mockResolvedValue(pageOf([haircut]))
    vi.mocked(cancelAppointment).mockReset()
  })

  it('lists upcoming visits by default', async () => {
    renderPage('/appointments')

    expect(
      await screen.findByRole('heading', { name: "Men's haircut" }),
    ).toBeInTheDocument()
    expect(listMyAppointments).toHaveBeenCalledWith({
      scope: 'UPCOMING',
      page: 0,
    })
    expect(screen.getByRole('link', { name: 'Upcoming' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('switches to past visits and keeps the tab in the URL', async () => {
    const user = userEvent.setup()
    vi.mocked(listMyAppointments).mockImplementation(async ({ scope, page }) =>
      scope === 'PAST'
        ? pageOf([{ ...haircut, status: 'COMPLETED', cancellable: false }])
        : pageOf([haircut], page, 3),
    )
    const router = renderPage('/appointments?page=2')
    expect(
      await screen.findByRole('button', { name: 'Page 2' }),
    ).toHaveAttribute('aria-current', 'page')

    await user.click(await screen.findByRole('link', { name: 'Past' }))

    expect(await screen.findByText('Completed')).toBeInTheDocument()
    expect(searchOf(router)).toBe('?scope=past')
    expect(listMyAppointments).toHaveBeenLastCalledWith({
      scope: 'PAST',
      page: 0,
    })
    expect(
      screen.queryByRole('button', { name: 'Cancel visit' }),
    ).not.toBeInTheDocument()
  })

  it('changes the page through the URL', async () => {
    const user = userEvent.setup()
    vi.mocked(listMyAppointments).mockImplementation(async ({ page }) =>
      pageOf([{ ...haircut, id: `apt-${page}` }], page, 3),
    )
    const router = renderPage('/appointments?scope=past')

    await user.click(await screen.findByRole('button', { name: 'Page 2' }))

    await waitFor(() => expect(searchOf(router)).toBe('?scope=past&page=2'))
    expect(listMyAppointments).toHaveBeenLastCalledWith({
      scope: 'PAST',
      page: 1,
    })
  })

  it('goes back to the last page when the requested one is out of range', async () => {
    vi.mocked(listMyAppointments).mockImplementation(async ({ page }) =>
      pageOf(page < 2 ? [haircut] : [], page, 2),
    )
    const router = renderPage('/appointments?page=7')

    await waitFor(() => expect(searchOf(router)).toBe('?page=2'))
  })

  it('shows an empty state with a link to search', async () => {
    vi.mocked(listMyAppointments).mockResolvedValue(pageOf([]))
    renderPage('/appointments')

    expect(
      await screen.findByText('You have no upcoming visits.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Find a business' }),
    ).toHaveAttribute('href', '/')
  })

  it('shows an error when the list cannot be loaded', async () => {
    vi.mocked(listMyAppointments).mockRejectedValue(
      new ApiError({ status: 403 }),
    )
    renderPage('/appointments')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "We couldn't load your appointments. Please try again.",
    )
  })

  it('cancels a visit after confirmation and refreshes the list', async () => {
    renderPage('/appointments')
    const { user, dialog } = await openCancelDialog()
    expect(dialog).toHaveTextContent(
      "Men's haircut with Anna K., Sat 5 Dec 2026, 14:00–14:45.",
    )
    vi.mocked(cancelAppointment).mockResolvedValue({
      ...haircut,
      status: 'CANCELLED',
      cancelledBy: 'CLIENT',
      cancellable: false,
    })
    vi.mocked(listMyAppointments).mockResolvedValue(pageOf([]))

    await user.click(
      within(dialog).getByRole('button', { name: 'Cancel visit' }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      "Your Men's haircut on Sat 5 Dec 2026, 14:00–14:45 has been cancelled.",
    )
    expect(cancelAppointment).toHaveBeenCalledWith(
      haircut.id,
      expect.anything(),
    )
    expect(
      await screen.findByText('You have no upcoming visits.'),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    )
  })

  it('keeps the visit when the client changes their mind', async () => {
    renderPage('/appointments')
    const { user, dialog } = await openCancelDialog()

    await user.click(within(dialog).getByRole('button', { name: 'Keep visit' }))

    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    )
    expect(cancelAppointment).not.toHaveBeenCalled()
  })

  it.each([
    [
      new ApiError({ status: 422, code: 'CANCELLATION_DEADLINE_PASSED' }),
      'The free cancellation period has ended. Contact the business to change this visit.',
    ],
    [
      new ApiError({ status: 409, code: 'APPOINTMENT_NOT_CANCELLABLE' }),
      'This visit has already been cancelled or changed. The list has been refreshed.',
    ],
    [
      new ApiError({ status: 404 }),
      "We couldn't find this visit. The list has been refreshed.",
    ],
  ])(
    'explains a %s and only lets the client close the dialog',
    async (error, message) => {
      renderPage('/appointments')
      const { user, dialog } = await openCancelDialog()
      vi.mocked(cancelAppointment).mockRejectedValue(error)

      await user.click(
        within(dialog).getByRole('button', { name: 'Cancel visit' }),
      )

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        message,
      )
      expect(
        within(dialog).getByRole('button', { name: 'Close' }),
      ).toBeInTheDocument()
      expect(
        within(dialog).queryByRole('button', { name: 'Cancel visit' }),
      ).not.toBeInTheDocument()
      await waitFor(() => expect(listMyAppointments).toHaveBeenCalledTimes(2))
    },
  )

  it('lets the client retry after a concurrent change', async () => {
    renderPage('/appointments')
    const { user, dialog } = await openCancelDialog()
    vi.mocked(cancelAppointment).mockRejectedValue(
      new ApiError({ status: 409, code: 'CONCURRENT_UPDATE' }),
    )

    await user.click(
      within(dialog).getByRole('button', { name: 'Cancel visit' }),
    )

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "We couldn't cancel this visit. Please try again.",
    )
    expect(
      within(dialog).getByRole('button', { name: 'Cancel visit' }),
    ).toBeEnabled()
  })

  it('hides the cancellation message after switching tabs', async () => {
    renderPage('/appointments')
    const { user, dialog } = await openCancelDialog()
    vi.mocked(cancelAppointment).mockResolvedValue({
      ...haircut,
      status: 'CANCELLED',
      cancelledBy: 'CLIENT',
      cancellable: false,
    })
    await user.click(
      within(dialog).getByRole('button', { name: 'Cancel visit' }),
    )
    expect(await screen.findByRole('status')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Past' }))

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('lets the client retry after an unexpected error', async () => {
    renderPage('/appointments')
    const { user, dialog } = await openCancelDialog()
    vi.mocked(cancelAppointment).mockRejectedValue(
      new ApiError({ status: 500 }),
    )

    await user.click(
      within(dialog).getByRole('button', { name: 'Cancel visit' }),
    )

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "We couldn't cancel this visit. Please try again.",
    )
    expect(
      within(dialog).getByRole('button', { name: 'Cancel visit' }),
    ).toBeEnabled()
  })
})
