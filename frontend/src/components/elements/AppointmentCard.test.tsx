import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AppointmentCard } from '@/components/elements/AppointmentCard'
import type { ClientAppointment } from '@/services/appointments'

const upcoming: ClientAppointment = {
  id: 'apt-1',
  status: 'CONFIRMED',
  startTime: '2026-12-05T13:00:00Z',
  endTime: '2026-12-05T13:45:00Z',
  offeringName: "Men's haircut",
  priceAmount: 8000,
  currency: 'PLN',
  clientNote: 'First visit',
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

function renderCard(
  appointment: ClientAppointment,
  past = false,
  onCancel = vi.fn(),
) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <AppointmentCard
            appointment={appointment}
            past={past}
            onCancel={onCancel}
          />
        ),
      },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
  return onCancel
}

describe('AppointmentCard', () => {
  it('shows the visit details in the business time zone', () => {
    renderCard(upcoming)

    expect(
      screen.getByRole('heading', { name: "Men's haircut" }),
    ).toBeInTheDocument()
    expect(screen.getByText('Sat 5 Dec 2026, 14:00–14:45')).toBeInTheDocument()
    expect(screen.getByText('Anna K.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Barber Shop' })).toHaveAttribute(
      'href',
      '/businesses/k3f9x2ab-barber-shop-krakow',
    )
    expect(screen.getByText('80 zł')).toBeInTheDocument()
    expect(screen.getByText('First visit')).toBeInTheDocument()
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
  })

  it('offers free cancellation until the deadline', async () => {
    const user = userEvent.setup()
    const onCancel = renderCard(upcoming)

    expect(
      screen.getByText('Free cancellation until Fri 4 Dec 2026, 14:00.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel visit' }))

    expect(onCancel).toHaveBeenCalledWith(upcoming)
  })

  it('hides the cancel button after the deadline', () => {
    renderCard({ ...upcoming, cancellable: false })

    expect(
      screen.getByText('Free cancellation ended Fri 4 Dec 2026, 14:00.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Cancel visit' }),
    ).not.toBeInTheDocument()
  })

  it.each([
    [{ status: 'CANCELLED', cancelledBy: 'CLIENT' }, 'Cancelled by you'],
    [
      { status: 'CANCELLED', cancelledBy: 'BUSINESS' },
      'Cancelled by the business',
    ],
    [{ status: 'CANCELLED', cancelledBy: null }, 'Cancelled'],
    [{ status: 'COMPLETED' }, 'Completed'],
    [{ status: 'NO_SHOW' }, 'No-show'],
    [{ status: 'CONFIRMED' }, 'Finished'],
  ] as const)(
    'shows the status of a past visit %o as "%s" without cancellation',
    (changes, label) => {
      renderCard({ ...upcoming, ...changes, cancellable: false }, true)

      expect(screen.getByText(label)).toBeInTheDocument()
      expect(screen.queryByText(/Free cancellation/)).not.toBeInTheDocument()
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
    },
  )

  it('does not show the note row without a note', () => {
    renderCard({ ...upcoming, clientNote: null })

    expect(screen.queryByText('Your note')).not.toBeInTheDocument()
  })
})
