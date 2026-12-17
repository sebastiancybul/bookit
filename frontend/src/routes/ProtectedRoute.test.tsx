import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { ProtectedRoute } from '@/routes/ProtectedRoute'
import { meQueryKey } from '@/hooks/useMe'
import { getMe, type User } from '@/services/auth'

vi.mock('@/services/auth', () => ({
  getMe: vi.fn(),
}))

const owner = {
  id: '0193a1b2-0000-7000-8000-0000000000c1',
  email: 'owner@test.pl',
  firstName: 'Olga',
  lastName: 'Nowak',
  roles: ['ROLE_OWNER'],
} as User

function renderRoute() {
  const queryClient = new QueryClient()
  const router = createMemoryRouter(
    [
      {
        errorElement: <p>Error page</p>,
        children: [
          {
            element: <ProtectedRoute requiredRole="ROLE_OWNER" />,
            children: [{ path: '/owner', element: <p>Owner page</p> }],
          },
          { path: '/login', element: <p>Login page</p> },
          { path: '/', element: <p>Home page</p> },
        ],
      },
    ],
    { initialEntries: ['/owner'] },
  )
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return queryClient
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    vi.mocked(getMe).mockReset()
  })

  it('keeps the page when refreshing a known user fails', async () => {
    vi.mocked(getMe)
      .mockResolvedValueOnce(owner)
      .mockRejectedValue(new ApiError({ status: 403 }))
    const queryClient = renderRoute()
    expect(await screen.findByText('Owner page')).toBeInTheDocument()

    await act(() => queryClient.invalidateQueries({ queryKey: meQueryKey }))

    await waitFor(() =>
      expect(queryClient.getQueryState(meQueryKey)?.status).toBe('error'),
    )
    expect(screen.getByText('Owner page')).toBeInTheDocument()
    expect(screen.queryByText('Error page')).not.toBeInTheDocument()
  })

  it('shows the error page when the user cannot be loaded at all', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(getMe).mockRejectedValue(new ApiError({ status: 403 }))
    renderRoute()

    expect(await screen.findByText('Error page')).toBeInTheDocument()
    consoleError.mockRestore()
  })

  it('sends a logged-out user to the login page', async () => {
    vi.mocked(getMe).mockResolvedValue(null)
    renderRoute()

    expect(await screen.findByText('Login page')).toBeInTheDocument()
  })

  it('sends a user without the required role to the home page', async () => {
    vi.mocked(getMe).mockResolvedValue({ ...owner, roles: ['ROLE_CLIENT'] })
    renderRoute()

    expect(await screen.findByText('Home page')).toBeInTheDocument()
  })
})
