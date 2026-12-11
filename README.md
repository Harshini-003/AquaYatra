# AquaYatra

A water-travel marketplace for discovering Indian destinations, reserving boats and managing departures. Customers can plan itineraries, split group costs and access digital tickets. Operators and administrators use role-scoped dashboards.

## Local containers

Install Docker with Compose v2. Copy `.env.example` to `.env`. Set separate URL-safe values for `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD`, plus a random `AQUAYATRA_JWT_SECRET` of at least 32 characters. Hex strings work for all three.

```powershell
docker compose --profile app up --build -d --wait
docker compose --profile app exec backend npm run db:seed
```

Open the site at http://localhost:5174 and Swagger at http://localhost:5001/docs/. Compose retains MySQL data in a named volume. Stop services with `docker compose --profile app down`.

For MySQL with native Node development, run `docker compose up -d --wait mysql`. Set `DATABASE_URL` in `.env` to `mysql://aquayatra:<password>@127.0.0.1:3307/aquayatra`, using your chosen password, then follow the native commands below.

## Release preparation

GitHub Actions runs checks on pushes and pull requests. It builds both images locally and tests against disposable MySQL. Manual workflow dispatch also packages the images and static build as a short-lived Actions artifact. Provider releases require a separate approved action.

For a future Vercel release, set the Root Directory to `frontend`, the Node.js version to 24.x and the build-time variable `VITE_API_ORIGIN` to the Railway API's HTTPS origin without a path. Add the exact Vercel site origin to the backend's comma-separated `AQUAYATRA_ALLOWED_ORIGINS`. The Vite variable is public and should contain only the API origin. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)

For Railway, review the MySQL and API definitions in `.railway/railway.ts`. Set the API source Root Directory to `/backend` so Railway uses its Dockerfile. Define shared `AQUAYATRA_JWT_SECRET` and `AQUAYATRA_ALLOWED_ORIGINS` in the environment. The MySQL service provides the private `MYSQL_URL` reference. Use Railway's assigned `PORT` and add optional provider credentials to the API service. Confirm the pre-deploy command is `npm run db:deploy` and health path is `/api/v1/health`. Demo seeding is an explicit separate operation. [Railway infrastructure configuration](https://docs.railway.com/infrastructure-as-code/reference) · [Railway pre-deploy commands](https://docs.railway.com/deployments/pre-deploy-command)

See the [architecture diagram](ARCHITECTURE.md) and [REST API guide](API_DOCUMENTATION.md).

A pan-India marketplace for houseboats, cruises, Shikara rides and other water tourism experiences. The React frontend currently includes a photography-led homepage, Explore India search and a region directory backed by MySQL.

## Local development

Install Node.js 24 LTS with npm and MySQL 8. Create an empty local MySQL database and an account with access to it. From the workspace root, copy `.env.example` to `.env` and set `DATABASE_URL` to a URL such as `mysql://USER:PASSWORD@127.0.0.1:3307/aquayatra`. Use URL-encoded credentials and set `AQUAYATRA_JWT_SECRET` to a randomly generated secret of at least 32 characters.

Backend:

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix backend run db:deploy
npm.cmd --prefix backend run build
npm.cmd --prefix backend run db:seed
npm.cmd --prefix backend run dev
```

Frontend:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5174. The homepage and Explore India read destination guides from MySQL through the Vite API proxy. Bundled editorial guides are available when the API is offline. Use **Sign in** in the header to create an account, sign in, or open your profile. Swagger UI at http://localhost:5001/docs/ documents the catalog and account endpoints. Image credits are in the footer.

Use `http://127.0.0.1:5174/` for AquaYatra. Vite uses strict port binding and proxies `/api` to `http://127.0.0.1:5001`. The Playwright runner uses 5175 so it can run alongside Vite.

This Windows workspace uses its own MySQL process at `127.0.0.1:3307`, the `aquayatra` schema, and a schema-scoped login in the ignored `.env` file. Local data is stored in `.npm-cache/aquayatra-local-mysql`. Keep this directory to retain local bookings and accounts. After restarting Windows, start MySQL in its own PowerShell terminal from the workspace root if port 3307 is idle.

```powershell
$aquaData = (Resolve-Path '.npm-cache/aquayatra-local-mysql').Path
& 'C:/Program Files/MySQL/MySQL Server 8.0/bin/mysqld.exe' --no-defaults --bind-address=127.0.0.1 --port=3307 --mysqlx=OFF "--datadir=$aquaData" --console
```

Use either the native stack or Compose with the defaults. Both reserve host ports 5174, 5001, and 3307.

On 2 December 2026, Edge verified AquaYatra’s title and homepage on 5174 and loaded four destination guides through Express on 5001. The dedicated database applied all five migrations and serves 36 regions. See [TASKS.md](TASKS.md) for the port and CORS checks.

## Verification

```powershell
npm.cmd --prefix backend run build
npm.cmd --prefix backend test
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
```

For browser tests, run `npx.cmd playwright install chromium` inside `frontend`, then run `npm.cmd --prefix frontend run test:e2e` from the workspace root. To use an installed Microsoft Edge instead, set `$env:PLAYWRIGHT_CHANNEL = 'msedge'` before running the suite.

To include the live account and catalog browser tests, start the API against a seeded test database and set `$env:AQUAYATRA_LIVE_E2E = '1'` before running Playwright. These tests create unique test accounts.

## Boat reservations

Select up to three boats on the Boats page to compare their next available departure, private-trip price, capacity, amenities and rating. Save boats from their detail pages and manage them in the wishlist. Booking history shows the review form after an uncancelled trip ends. Boat details show the overall average and up to 30 recent verified reviews.

Open **Boats** to search the fleet, choose an available departure and reserve the entire boat for your group. Sign in to see your booking history or cancel before departure. The seed adds four demo boats and two departures per day for the next 14 days. Rerun the seed to extend the schedule. Checkout only uses Razorpay test mode.

After applying migrations to a dedicated MySQL test database, set `AQUAYATRA_BOOKING_TEST_DATABASE_URL` in the test shell to that connection URL and run `npm.cmd --prefix backend test`. This enables the MySQL concurrency suite. With the API and seed running against that test database, the live Playwright suite also exercises reservation and cancellation.

## Dashboards

Apply the dashboard migration with `npm.cmd --prefix backend run db:deploy`. Sign in and use **Open dashboard**. Customers can open their booking history and apply to operate boats. An approved applicant sees the operator dashboard after refreshing, and can manage their fleet, priced departures and reservations. Administrators can review applications, view the user directory, edit destination guides, manage bookings and read the audit log.

To provision an administrator for your own local database, first register a dedicated account through the app. Then run the following from the workspace root, substituting that account's email.

```powershell
npm.cmd --prefix backend run admin:provision -- admin@example.com
```

Provisioning requires access to the MySQL database and records an audit event. The dashboard integration test uses `AQUAYATRA_BOOKING_TEST_DATABASE_URL`. The live dashboard Playwright test also requires `AQUAYATRA_E2E_ADMIN_EMAIL` and `AQUAYATRA_E2E_ADMIN_PASSWORD` for a provisioned test administrator.

Analytics cover 30 days starting at the current UTC midnight. Booked revenue is the value of active non-demo reservations for departures starting in that window. Demo value is reported separately. Occupancy is the share of scheduled boat-hours reserved. Overlapping intervals for one boat count once.

Operators can preview and manage one photo per boat, reply to visible reviews on their own boats, and reprice future departures with no booking history. Photos are stored in MySQL and accept PNG, JPEG or WebP files up to 2 MB. Administrators can search and filter users, suspend or activate non-admin accounts, edit or archive fleet listings, and hide or restore reviews. Archived boats retain prior reservations. Hidden reviews are excluded from public ratings. Customers can update their profile and reach tickets, cancellations and review submission from booking history.

## Checkout, trip planning and tickets

Apply the latest migration with `npm.cmd --prefix backend run db:deploy` and restart Express. Configure provider settings in the root `.env`, using `.env.example` as the template.

| Environment variable | Required for |
| --- | --- |
| `DATABASE_URL` | MySQL migrations, API and booking storage |
| `AQUAYATRA_JWT_SECRET` | JWT authentication. Use at least 32 randomly generated characters |
| `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` | Razorpay Checkout and payment verification. Generate a test-mode pair. The public key ID is returned to checkout. The secret stays in Express |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay test capture webhooks. Set the same independent signing secret in the Razorpay test dashboard |
| `GROQ_API_KEY` | Groq-generated itineraries. Leave blank to use the local guide planner |
| `GROQ_MODEL` | Optional Groq model override. Defaults to `openai/gpt-oss-20b` |

Use **Razorpay test checkout** from a reservation and set automatic capture in the Razorpay test dashboard. Configure the test `payment.captured` event at `POST /api/v1/webhooks/razorpay` on your chosen reachable environment. The authenticated checkout callback also verifies captures directly. A cancelled or late capture is flagged in **Admin dashboard → Payments** for manual test reconciliation. The app does not issue refunds automatically. [Razorpay integration](https://github.com/razorpay/markdown-docs/blob/master/payments/payment-gateway/quick-integration/integration-steps.md)

**Trip planner** builds a guide-based itinerary in Groq or falls back to the local catalog. It includes a group cost splitter that distributes remaining paise exactly. Destination maps load when opened and use Leaflet with attributed OpenStreetMap tiles. They require no map API key. [Groq API](https://console.groq.com/docs/api-reference) · [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/)

**Booking history** links to QR tickets for captured bookings and eligible demo or zero-cost bookings. The ticket's verification link uses the current website origin, which must be reachable from the scanning device. **Booking notifications** in the customer dashboard provides an in-app inbox for confirmations, cancellations and payment updates. QR tickets, the calculator and the inbox require no provider keys.

Node.js runs the Express API. Prisma applies versioned SQL and gives repositories a typed way to query MySQL. The identity service checks passwords with BCrypt and issues 15-minute bearer JWTs. The frontend keeps the token in per-tab session storage and removes it on sign-out. Role middleware reads the account's current role from MySQL. Booking, payment and service integrations are tracked in [TASKS.md](TASKS.md). See [project plan](PROJECT_PLAN.md), [architecture](ARCHITECTURE.md) and [database design](DATABASE_SCHEMA.md).

## Enterprise update

Explore the region directory at `/states` and open individual editorial guides under `/states/:region/:destination`. The directory includes 36 regions. The seed defines 185 guides across all 36 regions and 53 synthetic demonstration boats. See the destination sources document for counts by region. Guides without licensed photos use a botanical placeholder. See [destination sources](DESTINATION_DATA_SOURCES.md), the [design system](DESIGN_SYSTEM.md), [API documentation](API_DOCUMENTATION.md) and the [enterprise execution plan](ENTERPRISE_EXECUTION_PLAN.md).

For native backend development, store replacement provider credentials in the ignored `backend/.env`. The backend loads that file before the workspace `.env`. Set provider values through the environment for hosted deployments. Use the deterministic planner fallback while credentials are unavailable.

## Screenshots and verification

[Desktop homepage](docs/screenshots/home-desktop.png) · [Tablet homepage](docs/screenshots/home-tablet.png) · [Mobile homepage](docs/screenshots/home-mobile.png) · [Region directory](docs/screenshots/region-directory.png) · [Customer dashboard](docs/screenshots/customer-dashboard.png) · [Demo ticket](docs/screenshots/digital-ticket.png)

See the [test report](TEST_REPORT.md) for the latest counts and the [release audit](FINAL_AUDIT.md) for outstanding features and provider limitations. The ticket screen supports browser printing and Save as PDF.

[Operator dashboard](docs/screenshots/operator-dashboard.png) · [Administrator dashboard](docs/screenshots/admin-dashboard.png)

Operators can edit their profile and archive an owned boat while preserving existing bookings. Administrators can restore archived listings. Dashboard analytics display confirmed Razorpay test captures separately from demo booking value and scheduled occupancy.

### Run with a dedicated Compose database

Set `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` and `AQUAYATRA_JWT_SECRET` in the ignored workspace `.env`. Choose URL-safe database passwords. Use free loopback ports to coexist with Windows MySQL and the development preview.

```powershell
$env:MYSQL_LOCAL_PORT = '3309'
$env:API_LOCAL_PORT = '5003'
$env:WEB_LOCAL_PORT = '5176'
docker compose -p aquayatra-local --profile app up -d --build --wait
docker compose -p aquayatra-local --profile app exec -T backend node dist/catalog/seed.js
```

Open http://127.0.0.1:5176 and use http://127.0.0.1:5003/docs/ for Swagger. Reuse the same Compose project name to retain the same MySQL volume. Compose reads database, port and JWT settings from the workspace `.env`. Put provider credentials in the optional, ignored `backend/.env`.

New sprint captures include [national filters](docs/screenshots/national-location-filter.png), [tablet filters](docs/screenshots/tablet-national-location-filter.png), [mobile filters](docs/screenshots/mobile-national-location-filter.png) and [booking discovery](docs/screenshots/booking-discovery.png).

## Booking holds and password recovery

Paid, non-demo reservations hold inventory for 15 minutes by default. Set `BOOKING_HOLD_MINUTES` between 1 and 60. The hold cannot run past the departure. The API releases expired inventory during availability checks and expires rows under the boat lock when another customer reserves. Payment captured after expiration is flagged for reconciliation.

For recovery email, set `RECOVERY_DELIVERY_URL`, `RECOVERY_DELIVERY_KEY` and `RECOVERY_PUBLIC_ORIGIN` in the backend environment. Configure a trusted HTTPS mail relay that accepts a POST with fields `email`, `resetUrl` and `expiresInMinutes` and authenticates the bearer credential. Disable request-body logging in the relay. The application serves the request and reset screens locally. Tests use an isolated delivery callback.

## Browser portfolio demo

The portfolio build uses a public editorial snapshot with 185 guides, 36 regions and 53 sample experiences. Search, destination pages and deterministic trip planning run in the browser. Booking simulations disappear with the page. Accounts, checkout and saved bookings remain in the Docker application.

```powershell
npm.cmd --prefix backend run build
node backend/dist/catalog/export-portfolio.js
npm.cmd --prefix frontend run build:portfolio
npm.cmd --prefix frontend exec vite preview -- --host 127.0.0.1 --port 5180
```

The snapshot is generated from the seed inputs and contains only editorial guides and synthetic inventory. See [deployment](DEPLOYMENT.md) and [destination sources](DESTINATION_DATA_SOURCES.md).
