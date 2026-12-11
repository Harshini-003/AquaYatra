# Architecture

```mermaid
flowchart LR
    B[Browser] --> W[React and Vite]
    W -->|HTTPS JSON and bearer token| A[Express API on Railway]
    A -->|Prisma over private network| D[(MySQL)]
    A -->|Test orders and capture verification| R[Razorpay test mode]
    R -->|Signed capture webhook| A
    A -->|Optional itinerary generation| G[Groq]
    W -->|Map tiles on demand| O[OpenStreetMap]
```

Vercel serves the production SPA and rewrites deep links to its entry document. Local Docker Compose serves the same SPA with Nginx proxying API requests to Express. Compose runs a one-shot Prisma migration before starting Express. Railway runs the migration in its pre-deploy step.

The React/Vite frontend renders pages and uses versioned JSON endpoints under `/api/v1`. In development, Vite forwards API calls to Express on port 5001. Production hosting will configure an explicit API origin and server-side CORS allowlist.

One Node.js LTS process runs the strict TypeScript Express application. Identity and catalog are the first modules. Availability, booking, payments, reviews, trips and administration will follow. Routes compose middleware and controllers, controllers parse Zod schemas, services enforce business rules and transaction boundaries, and repositories use Prisma to access MySQL. Prisma Migrations owns schema changes. Centralized middleware formats API errors and Helmet sets browser security headers. Swagger UI renders the versioned OpenAPI document locally.

The booking service reserves an entire boat for one customer group. A Prisma interactive transaction locks the customer row to serialize request-key retries, then locks the boat row with a parameterized MySQL SELECT FOR UPDATE. Under READ COMMITTED it checks the slot and active reservations after acquiring the lock. The overlap test treats intervals as half-open, so a trip may start when another trip ends. Cancellation takes the same boat lock and marks the owned reservation cancelled. Availability writers must take this lock, and schedules referenced by bookings must remain immutable. A generated column and unique index enforce one active reservation per slot as a database backstop.

Checkout attaches an optional test-only Razorpay order to an existing reservation. The stable booking UUID is the merchant receipt. The server verifies checkout HMAC using its stored order ID, then fetches the provider capture and matches currency and amount. Webhooks verify the raw signed body. Both paths serialize payment state changes on the booking's boat lock. Unique provider IDs prevent duplicate records. Captures on cancelled or departed bookings enter manual reconciliation and preserve the existing booking state.

The owner can issue one opaque QR token per eligible booking. Public verification checks current eligibility, omits customer identity and expires at the end of the trip. Reservations, cancellations and verified payment transitions write in-app notifications in their source transaction. Groq receives only bounded trip preferences and an editorial destination guide, with structured validation and a local fallback.

Short-lived JWTs identify the caller. Authentication middleware looks up the current account and role, and role middleware rejects unauthorized roles. Each protected domain enforces resource ownership, and operator routes require an approved profile. Express Rate Limit protects account and trip-generation endpoints. Audit records capture administrative state changes without credentials or tokens.

The account page uses the identity endpoints to create a customer, start a session and restore the current profile after reload. It keeps the bearer token in per-tab session storage. The catalog API exposes the region directory and editorial guides from MySQL. Home, Explore India and state guides use the catalog API with bundled guides as an offline fallback.

The dashboard module authorizes every operator request with both the current account role and its approved operator profile. Application decisions lock the applicant account and atomically update the profile, role and audit log. Customers keep access to personal history after approval. Fleet writes check ownership after locking the boat row. Staff cancellations use the same inventory lock, and an operator can only cancel a reservation on an owned boat. Audit events record administrator decisions, guide edits and staff cancellations.

Operators can deactivate owned boats under the inventory lock. Deactivation closes the listing to new reservations and preserves departures and booking history. Administrators can restore listings. Analytics calculate occupancy from actual scheduled and reserved intervals, and aggregate confirmed Razorpay test captures separately from demo reservation values.

Analytics query scheduled and reserved intervals from MySQL within a 30-day window. They merge overlapping intervals per boat before calculating occupancy. Booked and demo values use decimal arithmetic. The admin payment list tracks test captures and reconciliation separately.

Groq and Razorpay are server-side integrations. Trip planning can fall back to catalog-based suggestions. Checkout reports test payment availability without marking a booking paid when provider access fails. Leaflet displays OpenStreetMap attribution. Images retain their source, license and attribution.

## Enterprise catalog route

The React state directory reads `GET /api/v1/catalog/regions`. Guide pages resolve a compound region and destination slug from the documented catalog response. The Express controller calls the catalog service and Prisma repository. The MySQL region relation supplies region names, and the destination row supplies editorial provenance.

## Discovery data flow

The public catalog search route validates query parameters before the repository applies MySQL filters and bounded pagination. Boat discovery applies date and price to the same upcoming slot and excludes overlapping reserved slots.

Paid non-demo reservations expire under the same boat-locking protocol used for overlap checks. Captures and reservations serialize on the boat row. Recovery uses a per-user transaction for token replacement and consumption, a single-use digest and a versioned session.
