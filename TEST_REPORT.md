# AquaYatra test report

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

After the clean browser run, the final MySQL rerun caught an analytics regression that hid active holds from the existing reserved-inventory metrics. Corrected the query to count active reservations through expiration, and the next full MySQL suite passed all 21 cases. Both builds and static checks passed. The updated image was decoded in Edge for the destination screenshot.
