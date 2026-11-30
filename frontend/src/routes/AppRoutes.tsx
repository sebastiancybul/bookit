import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import {
  PanelLayout,
  type PanelMenuItem,
} from '@/components/layouts/PanelLayout'
import { PublicLayout } from '@/components/layouts/PublicLayout'
import { BookingPage } from '@/pages/BookingPage'
import { BusinessPage } from '@/pages/BusinessPage'
import { CreateBusinessPage } from '@/pages/CreateBusinessPage'
import { EmployeeDayPage } from '@/pages/employee/EmployeeDayPage'
import { ErrorPage } from '@/pages/ErrorPage'
import { HomePage } from '@/pages/HomePage'
import { LoginPage } from '@/pages/LoginPage'
import { MyAppointmentsPage } from '@/pages/MyAppointmentsPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { OwnerAppointmentsPage } from '@/pages/owner/OwnerAppointmentsPage'
import { OwnerBusinessPage } from '@/pages/owner/OwnerBusinessPage'
import { OwnerDashboardPage } from '@/pages/owner/OwnerDashboardPage'
import { OwnerEmployeesPage } from '@/pages/owner/OwnerEmployeesPage'
import { OwnerOfferingsPage } from '@/pages/owner/OwnerOfferingsPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { ProtectedRoute } from '@/routes/ProtectedRoute'
import { PublicRoute } from '@/routes/PublicRoute'

const ownerMenu: PanelMenuItem[] = [
  { to: '/owner', label: 'Overview', end: true },
  { to: '/owner/appointments', label: 'Appointments', end: false },
  { to: '/owner/business', label: 'Business', end: false },
  { to: '/owner/services', label: 'Services', end: false },
  { to: '/owner/employees', label: 'Employees', end: false },
]

const employeeMenu: PanelMenuItem[] = [
  { to: '/employee', label: 'My day', end: true },
]

const router = createBrowserRouter([
  {
    ErrorBoundary: ErrorPage,
    children: [
      {
        Component: PublicLayout,
        children: [
          { index: true, Component: HomePage },
          { path: 'businesses/:slug', Component: BusinessPage },
          { path: 'businesses/:slug/book', Component: BookingPage },
          {
            Component: ProtectedRoute,
            children: [
              { path: 'business/new', Component: CreateBusinessPage },
              { path: 'appointments', Component: MyAppointmentsPage },
            ],
          },
          {
            Component: PublicRoute,
            children: [
              { path: 'login', Component: LoginPage },
              { path: 'register', Component: RegisterPage },
            ],
          },
          { path: '*', Component: NotFoundPage },
        ],
      },
      {
        element: <ProtectedRoute requiredRole="ROLE_OWNER" />,
        children: [
          {
            path: 'owner',
            element: <PanelLayout label="Owner panel" menu={ownerMenu} />,
            children: [
              { index: true, Component: OwnerDashboardPage },
              { path: 'appointments', Component: OwnerAppointmentsPage },
              { path: 'business', Component: OwnerBusinessPage },
              { path: 'services', Component: OwnerOfferingsPage },
              { path: 'employees', Component: OwnerEmployeesPage },
            ],
          },
        ],
      },
      {
        element: <ProtectedRoute requiredRole="ROLE_EMPLOYEE" />,
        children: [
          {
            path: 'employee',
            element: <PanelLayout label="Employee panel" menu={employeeMenu} />,
            children: [{ index: true, Component: EmployeeDayPage }],
          },
        ],
      },
    ],
  },
])

export function AppRoutes() {
  return <RouterProvider router={router} />
}
