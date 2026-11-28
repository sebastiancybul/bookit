import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { LoginPage } from '@/pages/LoginPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { PublicRoute } from '@/routes/PublicRoute'
import { getMe, register } from '@/services/auth'

vi.mock('@/services/auth', () => ({
  register: vi.fn(),
  getMe: vi.fn(),
  login: vi.fn(),
}))

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: {
        retry: false,
      },
    },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.mocked(register).mockReset()
    vi.mocked(getMe).mockReset()
    vi.mocked(getMe).mockResolvedValue(null)
  })

  it('shows validation messages and does not call the API for an empty form', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Enter your first name')).toBeInTheDocument()
    expect(screen.getByText('Enter your last name')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(register).not.toHaveBeenCalled()
  })

  it('shows EMAIL_TAKEN from the server under the email field', async () => {
    vi.mocked(register).mockRejectedValue(
      new ApiError({
        status: 409,
        title: 'Conflict',
        detail: 'An account with this email already exists',
        code: 'EMAIL_TAKEN',
      }),
    )
    const user = userEvent.setup()
    renderPage()

    await user.type(screen.getByLabelText('First name'), 'Jan')
    await user.type(screen.getByLabelText('Last name'), 'Kowalski')
    await user.type(screen.getByLabelText('Email'), 'jan@test.pl')
    await user.type(screen.getByLabelText('Phone'), '+48600123456')
    await user.type(screen.getByLabelText('Password'), 'Secret123!x')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(register).toHaveBeenCalledTimes(1)
  })

  it('returns to the page that sent the user to log in after signing up instead', async () => {
    vi.mocked(register).mockResolvedValue({
      id: 'user-jan',
      firstName: 'Jan',
      lastName: 'Kowalski',
      email: 'jan@test.pl',
      roles: ['ROLE_CLIENT'],
    })
    const from = {
      pathname: '/businesses/barber/book',
      search: '?offeringId=off-1&start=2026-12-05T13:00:00Z',
    }
    const router = createMemoryRouter(
      [
        {
          element: <PublicRoute />,
          children: [
            { path: '/login', element: <LoginPage /> },
            { path: '/register', element: <RegisterPage /> },
          ],
        },
        { path: '/businesses/:slug/book', element: <p>Booking page</p> },
      ],
      { initialEntries: [{ pathname: '/login', state: { from } }] },
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: 'Sign up' }))
    await user.type(await screen.findByLabelText('First name'), 'Jan')
    await user.type(screen.getByLabelText('Last name'), 'Kowalski')
    await user.type(screen.getByLabelText('Email'), 'jan@test.pl')
    await user.type(screen.getByLabelText('Phone'), '+48600123456')
    await user.type(screen.getByLabelText('Password'), 'Secret123!x')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Booking page')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(from.pathname)
    expect(router.state.location.search).toBe(from.search)
  })
})
