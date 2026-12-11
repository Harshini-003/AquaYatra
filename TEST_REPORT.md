# AquaYatra test report

## 11 December 2026 release verification

| Check | Result |
| --- | --- |
| Strict TypeScript, ESLint, and backend/frontend/portfolio builds | Passed |
| Prisma and isolated MySQL 8.4 | 12 migrations applied. Two seed runs each reported 185 guides, 36 regions and 53 synthetic boats |
| Vitest and Supertest with MySQL | 21 passed across six files, including concurrent bookings, payment fixtures, role and ownership checks |
| Playwright with the actual API and MySQL | 27 passed in Edge across desktop, tablet and mobile |
| Docker Compose startup and restart | Both images built. MySQL, Express and the frontend reached healthy status. The frontend proxy still returned all 185 guides and 36 regions after restart |
| Homepage spot checks | 390, 820 and 1440 px. Correct title and heading, reachable keyboard focus, no horizontal overflow or broken loaded images |
| Screenshot artifacts | 32 PNGs decoded. All 12 linked screenshot paths resolved |
| npm dependency audit | Zero reported vulnerabilities in both full dependency trees after updating Prisma and applying a targeted Effect override |

The operator test initially archived the fixture before evaluating its public photo. The test now verifies archive and restoration before separately checking public photo operations. The subsequent suite passed.

The first hosted CI run failed during Compose interpolation. The workflow now makes the generated JWT secret available to Compose in the same step. The [subsequent CI run](https://github.com/Harshini-003/AquaYatra/actions/runs/48833805119) passed.

The backend was rerun on Prisma 7.10.1. All 21 tests passed against the migrated MySQL database. The administrator and operator screenshots were refreshed using synthetic accounts and the updated payment labels.

## 7 December 2026

| Check | Result |
| --- | --- |
| Frontend and backend TypeScript | Passed |
| Repository ESLint | Passed |
| Frontend and backend production builds | Passed |
| Standalone Vitest and Supertest | 9 passed, 8 skipped without a MySQL connection |

The previous session's fresh MySQL run recorded 17 passing tests, including concurrent reservations and ownership checks. Its connected browser runner reported 20 passing cases and two skips before shutdown interrupted the runner summary. The release checklist tracks verification for the current changes separately.

## Connected verification

- Isolated MySQL 8.4 on port 3308 applied all eight migrations. The repeat deploy reported zero pending migrations. Two compiled seed runs each finished with 36 regions, 20 guides and four demo boats.
- Vitest and Supertest against MySQL passed all 17 cases in four files, including competing reservations, ownership, provider-signature fixtures and review moderation.
- The focused Playwright public and discovery run passed 9 cases across desktop, tablet and mobile. The full connected run passed 21 cases, failed one mobile reserve confirmation timeout and skipped the desktop-only review fixture on mobile. The booking wait now asserts HTTP 201 before checking the page confirmation.
- Backend and frontend Docker images built. The Compose MySQL, migration, API and frontend services started and the seed completed. The first HTTP smoke script stopped because its PowerShell variable collided with a built-in. The persistence check was retried against the same Compose volume.
- The existing MySQL account at port 3307 returned 1045 when the execution environment reached it from its NAT address. No grants or data were changed.
- Playwright exercised the deterministic planner and unavailable Razorpay checkout. Live Groq and Razorpay verification remain pending. Browser map interaction passed with intercepted tiles. The external tile screenshot attempt did not load tiles.

The Compose restart preserved all 20 guides in its dedicated MySQL 8.0 volume. The frontend returned AquaYatra HTML and its proxy returned API health UP and all 20 MySQL-backed rows. The native verification stack returned Swagger HTTP 200. A direct POST to the planner returned a deterministic two-day Ooty Lake itinerary from the seeded catalog.

The first targeted booking retry passed on desktop. Mobile registration hit the normal auth rate limit after repeated runs against one API process. Restarted the isolated API to clear its in-memory test window. The next targeted run passed both booking cases including reserve, cancel and slot release. Across the connected full run and targeted retry, 22 of the 23 distinct cases passed. The mobile review intentionally skips the one-use desktop fixture.

## Final completion sprint

| Check | Evidence |
| --- | --- |
| API and MySQL integration | 19 passed in five files, no skips |
| Connected browser suite | Initial run 19 passed, four failed and two skipped |
| Browser retries | All four initial failures passed on the next targeted run, alongside a second mobile route audit. Both review cases passed on desktop and mobile with independent fixtures |
| Unique browser cases | 25 passed across the full run and retries. A single clean full-suite run is still pending |
| Catalog and inventory | 108 guides across 36 regions, 53 synthetic boats, two idempotent seed runs |
| MySQL migrations | Both new migrations applied. Ten total |
| Combined filters | Hussain Sagar matched destination locality, category and listing filters. Telangana boat search matched two results with date, price, guest count and amenities combined |
| Docker | Both images built. Compose frontend, backend and MySQL passed health checks. All 108 guides persisted across shutdown and restart |
| Static checks | TypeScript, ESLint and both production builds passed |

The browser suite and targeted retries used one isolated MySQL database. The initial browser failure count is recorded separately from the eventual case coverage. Live Groq and Razorpay provider checks remain pending. Earlier connected test results remain above for historical reference.

The live Edge tile requests returned `ERR_NETWORK_ACCESS_DENIED` from the execution environment. The Leaflet widget and fallback remained available. A successful external tile load remains unverified.

## Development closure verification

| Check | Result |
| --- | --- |
| MySQL and API | 21 passed, 0 failed, 0 skipped in six files |
| Full browser run 1 | 25 passed, 2 failed on pending UI assertions, 0 skipped |
| Full browser run 2 | 27 passed, 0 failed, 0 skipped, 0 retries |
| Migrations and seed | 12 migrations. Two seed runs produced 130 guides and 53 demo experiences |
| Compose | Frontend proxy, backend and MySQL healthy. Preserved all 130 guides across a restart |

Recovery token delivery passed with an isolated callback. The browser run verified the neutral forgot-password response. Production email, live Groq, live Razorpay checkout and external tiles still require their own verification.

## 8 December 2026 final local rerun

| Check | Result |
| --- | --- |
| Backend strict TypeScript | Passed |
| Frontend strict TypeScript | Passed |
| Repository ESLint | Passed |
| Backend production build | Passed |
| Frontend production build | Passed |
| Public portfolio build | Passed; 185 guides and 53 synthetic experiences exported |
| Standalone Vitest and Supertest | 11 passed, 10 skipped without MySQL |
| Microsoft Edge Playwright | 9 passed, 18 skipped |
| Docker Compose | Blocked: Docker Desktop/Linux engine unavailable |

The Playwright run used the public fallback and discovery flows. Live account, dashboard, booking and travel-provider cases were skipped because no reachable MySQL-backed API was available. The native Express process served `/api/v1/health`, but catalog queries could not reach the configured database and timed out. Live Razorpay, Groq, recovery relay and hosted tile checks are not claimed as passed.

After the clean browser run, the final MySQL rerun caught an analytics regression that hid active holds from the existing reserved-inventory metrics. Corrected the query to count active reservations through expiration, and the next full MySQL suite passed all 21 cases. Both builds and static checks passed. The updated image was decoded in Edge for the destination screenshot.
