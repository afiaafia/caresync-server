# CareSync Server

CareSync Server is an Express 5 API using TypeScript, Mongoose, MongoDB, Zod,
Helmet, and Better Auth 1.7.30.

## Project overview

CareSync provides specialist discovery, Better Auth authentication and role
management, doctor profiles and availability, appointments, SSLCommerz
sandbox/live payment initiation, medical records, AI symptom assistance,
analytics, support workflows, and admin management. The live client is at
<https://caresync-client.vercel.app>.

## Verified local test accounts

The integration setup provisions these accounts in the configured CareSync
MongoDB database:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@caresync.com` | `Admin@1234` |
| Doctor/Operator | `doctor@caresync.com` | `Doctor@1234` |
| Patient | `patient@caresync.com` | `Password123!` |

Store production credentials securely; these accounts are intended for
development/demo environments.

## Local setup

1. Install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to a MongoDB connection string, and set
   `BETTER_AUTH_SECRET` to a unique random value of at least 32 characters.
   For example, generate a value locally with `openssl rand -base64 32`.
4. Set `CLIENT_URL` to the exact browser origin that is allowed to call the API
   (the server normalizes it to an origin, without a trailing slash).
   `BETTER_AUTH_URL` must be the API's base URL.
5. Start the server with `pnpm dev`.

The server validates its environment on startup. Mongoose and Better Auth connect
to the `caresync` database; Better Auth uses its supported MongoDB adapter and a
separate native MongoDB client. The health endpoint is `GET /api/health`.

## Optional integrations

- **Payments:** set `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD`
  together. `SSLCOMMERZ_SANDBOX=true` selects the sandbox; set it to `false`
  only for production credentials. Provider callbacks must be reachable over
  HTTPS. Set `PAYMENT_CALLBACK_URL` to the public API origin used in those
  callbacks (for example, a secure tunnel in local sandbox testing); otherwise
  `BETTER_AUTH_URL` is used. Checkout amounts use the booked slot's fee
  snapshot in BDT; legacy appointments fall back to the doctor's configured
  fee. Successful callbacks are confirmed against SSLCommerz's validation API
  before a transaction is marked paid. New bookings also snapshot the selected
  slot's visit mode.
  Payment attempts are retained for audit. Refund processing is not
  implemented; appointments with pending or paid transactions cannot be
  cancelled through the current API.
- **AI symptom assistant:** set `GEMINI_API_KEY`; `GEMINI_MODEL` defaults to
  `gemini-3.5-flash-lite`. The endpoint returns schema-checked triage guidance and
  specialty suggestions, not a diagnosis. Missing credentials and upstream
  failures return explicit service errors.
- **Images:** set `IMGBB_API_KEY` to enable public profile-avatar uploads.
  Doctors can upload their own profile image through
  `POST /api/users/me/avatar`; the resulting HTTPS ImgBB URL is saved to their
  CareSync account and doctor profile. Administrators can upload department
  service photos using `POST /api/departments/:departmentId/image`. Both
  endpoints accept JPEG, PNG, and WebP files up to 5 MB and validate file
  signatures; only ImgBB-hosted HTTPS URLs are stored. The platform does not
  provide a stock-photo gallery: upload images for which CareSync has
  publication rights.
  Doctor verification documents are stored outside static/public directories
  under `UPLOAD_STORAGE_PATH` (default `.private-uploads`). The directory must
  be writable and persistent on the API host and backed up appropriately.
  Uploads are limited to 5 MB and checked by file signature. Documents are
  served only to their owner or an administrator. Configure durable private
  storage before using multiple API instances or an ephemeral/serverless host.
- **Demo catalogue:** `pnpm seed:demo` uses only `MONGODB_URI` and the fixed
  `caresync` database. It creates six departments and twelve explicitly
  fictional doctor/user profiles, uploads eighteen distinct photographs under
  the Unsplash License through ImgBB, and is safe to rerun. The guarded seed
  creates doctors in a pending/unverified/inactive demo state; the live
  assignment directory may separately run an approval/publication step to make
  the 12 catalogue doctors visible/active for presentation. The seed script
  itself creates no slots or appointments and assigns no clinician role.
  `pnpm verify:demo` checks
  record counts, references, required fields, safe statuses, and image URLs
  without modifying records. Run these database-writing commands only when the
  configured `MONGODB_URI` is the intended target.
- `MONGODB_URI`, `BETTER_AUTH_SECRET`, `CLIENT_URL`, and `BETTER_AUTH_URL`
  remain required. Secrets belong only in the server environment; never set
  them as `NEXT_PUBLIC_*` variables.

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
  `DELETE /api/departments/:departmentId`. Administrators upload ImgBB-backed
  department/service photography with
  `POST /api/departments/:departmentId/image`. A department referenced by
  Doctor profiles cannot be deleted.
- `GET /api/doctors` supports search, department, fee and location filters,
  sorting (including patient rating), and page/limit pagination. Public results
  require an active, approved, verified doctor and include public professional
  details plus ratings computed from completed, rated appointments.
  `GET /api/doctors/:doctorId` returns a verified public profile. Operators
  manage their own professional details with `GET/PATCH /api/doctors/me`;
  registration numbers and verification state are admin-controlled. Admins can
  update a Doctor profile by ID.
  Admins approve or reject pending Doctor registrations under
  `/api/doctors/registrations/:doctorId/{approve,reject}`.
  Demo records are listed separately by `GET /api/doctors/demo`,
  `GET /api/doctors/demo/featured`, and `GET /api/doctors/demo/:doctorId`.
  Their responses are marked `isDemo: true`; they do not appear in verified
  results, cannot be approved, and are not eligible for appointments.
- `GET /api/doctors/:doctorId/slots` returns public availability for booking.
  Operators create, list, update, and delete their own slots with
  `POST /api/slots`, `GET /api/slots/mine`, and
  `PATCH/DELETE /api/slots/:slotId`. Booked slots cannot be edited or deleted.
  Slots may specify `consultationFee` and `mode` (`online` or `in_person`); the
  authenticated operator profile supplies the doctor identity.
  `GET /api/slots/availability` is restricted to Operators and only returns
  their own available slots.
- Users book with `POST /api/appointments`, list their own appointments with
  `GET /api/appointments`, read an owned appointment by ID, and cancel it with
  `PATCH /api/appointments/:appointmentId/cancel`. Operators manage only their
  Doctor's appointments; Admins can manage all appointments. Operator/Admin
status updates use `PATCH /api/appointments/:appointmentId/status` to mark
attendance in progress, complete a finished visit, or cancel an eligible
booking. Completion is rejected before the scheduled end time.

Booking atomically changes a slot from available to booked before creating its
appointment record. Concurrent requests therefore cannot both claim the same
slot; if record creation fails, the reservation is released.

## Assignment 10 API additions

All protected routes use the existing Better Auth HTTP-only session cookie and
`requireRole` middleware.

- `GET /api/analytics/operator` — an operator's paid revenue, monthly and
  lifetime appointment volume, and average patient rating. Rating data comes
  from a patient's one-time `POST /api/appointments/:appointmentId/rating`
  submission after a completed appointment.
- `GET /api/analytics/admin` — platform appointment volume, per-doctor revenue
  and rating aggregates, payment totals by transaction state, and account
  counts by role, plus the most-booked specialties. Revenue includes only
  provider-validated paid transactions.
- `GET /api/analytics/public` — aggregate completed-visit and rating counts
  with reviews explicitly opted into public display; no patient identity is
  returned. `GET /api/doctors/featured` returns verified, active specialists
  ordered by real patient ratings and completed appointment data.
- `POST /api/payments` — patient-only SSLCommerz checkout initiation for an
  owned upcoming appointment. Required JSON fields: `appointmentId`, `phone`,
  `address`, `city`, and `postalCode`. The response contains a payment ID and a
  provider checkout URL. SSLCommerz returns to
  `POST /api/payments/callback/{success,failure,cancel}`; success is accepted
  only after server-to-server validation; IPN notifications use
  `POST /api/payments/callback/ipn`. `GET /api/payments` returns
  role-scoped, paginated transaction history; `GET /api/payments/:paymentId`
  returns one authorized transaction.
- `POST /api/ai/assess` — patient-only Gemini symptom assessment. JSON fields:
  `symptoms` (5–2000 characters), optional `duration`, and optional `age`.
- `GET /api/medical-records` — patients receive their own appointment and
  consultation history. Operators must provide `patientId` and can access
  only patients who have an appointment with their approved doctor profile.
  Administrators may inspect a specified patient's history.
- `PUT /api/medical-records/appointments/:appointmentId/consultation` —
  operator-only notes, assessment, and prescription upsert for an appointment
  owned by that operator's doctor profile after it is marked completed.
- `GET /api/admin/users` and `PATCH /api/admin/users/:userId/role` — protected
  administrator user listing and role updates. Operator assignment requires an
  approved doctor profile; an administrator cannot change their own role or
  demote the last administrator.
- `PATCH /api/admin/users/:userId/suspension` — administrator suspension and
  reactivation through Better Auth; the last active administrator and the
  acting administrator cannot be suspended. A suspended doctor's public
  profile is deactivated and restored when that account is reactivated.
- `POST /api/support/tickets` — validated public support request submission.
  Administrators list tickets with `GET /api/support/tickets` and update a
  ticket with `PATCH /api/support/tickets/:ticketId`. Submissions are limited
  to three per email address per hour.
- `POST /api/doctors/me/documents?kind=license|identity|certificate` — owner
  uploads a private verification document as
  `application/octet-stream`; at least one license document is required before
  administrator approval. `GET /api/doctors/:doctorId/documents/:documentId`
  is owner/admin-only.
- `POST /api/users/me/avatar` — authenticated ImgBB avatar upload as
  `application/octet-stream`. The returned HTTPS image URL is saved to the
  user's CareSync profile and, when present, their doctor profile.

Google sign-in is enabled when both `BETTER_AUTH_GOOGLE_ID` and
`BETTER_AUTH_GOOGLE_SECRET` are configured. In Google Cloud, add
`${BETTER_AUTH_URL}/api/auth/callback/google` as an authorized redirect URI.
Google-created accounts receive the default `user` role; doctor access still
requires the existing registration and Admin approval flow. If neither
credential is set, Google sign-in is disabled.

## Live deployment

- Live client: `https://caresync-client.vercel.app`
- Live API: `https://caresync-server.onrender.com`

Set `CLIENT_URL` on the API host to the exact live client origin, without a
trailing slash, and set `BETTER_AUTH_URL` to `https://caresync-server.onrender.com`.
Confirm the API health endpoint and auth/payment CORS behavior after any
hosting configuration change.

## Validation

Request schemas can be applied with the shared Zod `validate` middleware.
Validation failures, Mongoose validation and cast errors, duplicate-key
conflicts, unknown routes, and unexpected errors use a consistent JSON error
shape. Unknown errors are logged server-side and returned without internal
details.

## Checks

- `pnpm typecheck`
- `pnpm build`
- `pnpm lint`
- `pnpm test`

## Test/demo login instructions

The following credentials are intended for a configured CareSync demo or
development environment:

| Role | Email | Password |
| --- | --- | --- |
| Patient | `patient@caresync.com` | `Password123!` |
| Doctor/Operator | `doctor@caresync.com` | `Doctor@1234` |
| Admin | `admin@caresync.com` | `Admin@1234` |

Use the live deployment only if these accounts have been provisioned there;
otherwise create isolated test accounts or provision the demo environment
before submission. Never publish or reuse production secrets.

Live Better Auth/MongoDB tests run only when `TEST_MONGODB_URI` is set to a
separate isolated MongoDB endpoint with a different host from `MONGODB_URI`;
otherwise those tests are skipped to avoid writing to an unverified database.
The live tests create uniquely named temporary accounts and domain records,
then remove only those generated records. No password, session token, or cookie
is printed. Unit and HTTP middleware tests run with `pnpm test` without MongoDB access.
`TEST_MONGODB_URI` is intentionally not used by the running server.
