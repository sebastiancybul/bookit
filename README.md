# Bookit

A booking app for service businesses (barbers, beauty salons, physio). Clients find a business, pick a service, a specialist and a free time slot. Owners manage their business, services, team, work schedules and appointments. Employees see their day and mark attendance.

**Live demo:** https://d25g8pqen9nfpr.cloudfront.net (hosted on AWS)

| Role | Email | Password |
|---|---|---|
| Client | `klient@demo.pl` | `Demo1234!` |
| Owner | `wlasciciel@demo.pl` | `Demo1234!` |
| Employee | `pracownik@demo.pl` | `Demo1234!` |

Demo data resets every night.

![Owner calendar](docs/screenshots/owner-calendar.png)

<p>
  <img src="docs/screenshots/booking.png" alt="Booking" width="49%">
  <img src="docs/screenshots/home.png" alt="Home" width="49%">
</p>

## Features

**Client**
- Register, log in, browse businesses with filters (city, category) and pagination
- Business page with services and team
- Booking wizard: service → specialist → free slot
- My appointments, cancellation within the business's free cancellation window

**Owner**
- Create and edit a business (a client account becomes an owner)
- Services CRUD (duration, buffer, price)
- Employees CRUD, assigning services, linking an employee to a user account
- Weekly work schedule per employee
- Day calendar of appointments, cancel / complete / no-show

**Employee**
- Day view of own appointments, marking completed / no-show

## Backend

- **Modules** (package-by-feature): `auth`, `user`, `business`, `offering`, `employee`, `schedule`, `appointment`, `shared`. Each has `entity`, `repository`, `dto`, `service`, `controller`. Modules talk through services and reference each other by ID, not JPA relations.
- **API** versioned under `/api/v1`, documented with OpenAPI ([Swagger UI](https://d25g8pqen9nfpr.cloudfront.net/swagger-ui/index.html)). Errors are returned as `ProblemDetail` (RFC 9457), security errors included.
- **Auth**: JWT in an `httpOnly` cookie plus CSRF token, roles `CLIENT`, `OWNER`, `EMPLOYEE`. Every owner endpoint is scoped to the owner's own business.
- **Availability**: free slots are computed from the employee's work schedule minus confirmed appointments, using the service duration and buffer. Booking requires a minimum lead time (1h) and is limited to 180 days ahead.
- **Double booking protection** in the database, not only in code: PostgreSQL exclusion constraints (`btree_gist`) reject overlapping confirmed appointments for the same employee (including buffer) and for the same client. Bookings carry an idempotency key, so a retried request does not create a second appointment.
- **Appointment lifecycle**: `CONFIRMED` → `CANCELLED` (by client or business) / `COMPLETED` / `NO_SHOW`, with optimistic locking (`@Version`) on status changes. Service name and price are copied into the appointment, so later edits don't change past visits.
- **Schema** managed by Flyway migrations, Hibernate only validates it.

## Stack

| Layer | Tech |
|---|---|
| Backend | Java 25, Spring Boot 4.1 (Web MVC, Security, Data JPA, Validation), Flyway, springdoc |
| Database | PostgreSQL 18 |
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, React Hook Form + Zod, Tailwind + shadcn |
| Tests | JUnit, MockMvc, Testcontainers, Vitest, Testing Library |
| DevOps | Docker Compose, nginx, GitHub Actions (CI), AWS (EC2, ECR, CloudFront) |

Frontend API types are generated from the backend's OpenAPI spec (`npm run gen:api`).

## Running

Requires Docker.

```bash
cp .env.example .env
docker compose --profile app up --build
```

The app runs at http://localhost.

For development, start the backend from `backend/` with `./mvnw spring-boot:run` (it starts Postgres from `compose.yaml` itself and runs with the `dev` profile; in IntelliJ set *Active profiles* to `dev`) and the frontend from `frontend/` with `npm install && npm run dev`.

## Deployment

Runs on AWS: CloudFront in front of an EC2 instance with Docker Compose, images from ECR. See [server setup](docs/deploy/server-setup.md) and [deploy](docs/deploy/deploy.md).

## Tests

```bash
cd backend && ./mvnw verify
cd frontend && npm test
```

---

Last update: 2026-12-21
