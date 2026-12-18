# CareSync Server

CareSync Server is an Express 5 API using TypeScript, Mongoose, MongoDB, Zod,
Helmet, and Better Auth 1.7.30.

## Local setup

1. Install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to a MongoDB connection string, and set
   `BETTER_AUTH_SECRET` to a unique random value of at least 32 characters.
   For example, generate a value locally with `openssl rand -base64 32`.
4. Set `CLIENT_URL` to the exact browser origin that is allowed to call the API.
   `BETTER_AUTH_URL` must be the API's base URL.
5. Start the server with `pnpm dev`.

The server validates its environment on startup. Mongoose and Better Auth connect
to the `caresync` database; Better Auth uses its supported MongoDB adapter and a
separate native MongoDB client. The health endpoint is `GET /api/health`.

## Authentication and roles

Better Auth handles authentication under `/api/auth/*` and stores users,
sessions, and related records in MongoDB. Public email/password sign-up is
enabled, but new accounts always receive the `user` role. Passwords must be at
least six characters and contain uppercase and lowercase letters. This policy
also applies to password changes, resets, and Admin-created credentials.

There is deliberately no public Admin registration or role-promotion endpoint.
The `role` field is not accepted from public registration. Patients use the
standard sign-up flow. A signed-in User can submit a Doctor profile at
`POST /api/doctors/registrations`; the profile stays inactive and pending until
an Admin reviews it at `GET /api/doctors/registrations/pending` and approves it
at `POST /api/doctors/registrations/:doctorId/approve`. Approval assigns the
`operator` role. Provision the first administrator through a restricted,
audited operator procedure, then use protected Admin operations for subsequent
role management. The API exposes `requireAuth` and `requireRole(...)`
middleware for protecting application routes.

Sessions expire after seven days and refresh after one day. Session cookies are
HTTP-only and use `SameSite=Lax`; they are marked `Secure` in production.
Configure HTTPS and the correct `CLIENT_URL`/`BETTER_AUTH_URL` for production.

## Phase 2 API

Protected profile routes use the existing Better Auth session cookie:

- `GET/PATCH /api/users/me` reads or updates the signed-in user's name, image,
  phone, birth date, gender, and address. Email and role are not editable here.
- `GET /api/departments` and `GET /api/departments/:departmentId` list active
  departments and return active department details. Admins manage departments
  with `GET /api/departments/admin`, `POST /api/departments`,
  `PATCH /api/departments/:departmentId`, and
  `DELETE /api/departments/:departmentId`. A department referenced by Doctor
  profiles cannot be deleted.
- `GET /api/doctors` supports search, department, fee and location filters,
  sorting, and page/limit pagination. `GET /api/doctors/:doctorId` returns a
  verified public profile. Operators manage their own profile with
  `GET/PATCH /api/doctors/me`; Admins can update a Doctor profile by ID.
  Admins approve or reject pending Doctor registrations under
  `/api/doctors/registrations/:doctorId/{approve,reject}`.
- `GET /api/doctors/:doctorId/slots` returns public availability for booking.
  Operators create, list, update, and delete their own slots with
  `POST /api/slots`, `GET /api/slots/mine`, and
  `PATCH/DELETE /api/slots/:slotId`. Booked slots cannot be edited or deleted.
  `GET /api/slots/availability` is restricted to Operators and only returns
  their own available slots.
- Users book with `POST /api/appointments`, list their own appointments with
  `GET /api/appointments`, read an owned appointment by ID, and cancel it with
  `PATCH /api/appointments/:appointmentId/cancel`. Operators manage only their
  Doctor's appointments; Admins can manage all appointments. Operator/Admin
  status updates use `PATCH /api/appointments/:appointmentId/status`.

Booking atomically changes a slot from available to booked before creating its
appointment record. Concurrent requests therefore cannot both claim the same
slot; if record creation fails, the reservation is released.

## Validation

Request schemas can be applied with the shared Zod `validate` middleware.
Validation failures, Mongoose validation and cast errors, duplicate-key
conflicts, unknown routes, and unexpected errors use a consistent JSON error
shape. Unknown errors are logged server-side and returned without internal
details.

## Checks

- `pnpm typecheck`
- `pnpm build`
- `pnpm test`

The test suite includes live Better Auth/MongoDB checks and requires the
configured database to be isolated and non-production. It creates uniquely
named temporary User/Admin accounts and a Doctor profile, then removes only
those generated records during cleanup. No password, session token, or cookie
is printed.
