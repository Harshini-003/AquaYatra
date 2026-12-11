# Project plan

| Phase | Deliverables | Exit check |
| --- | --- | --- |
| 1 | Workspace instructions, design documents, React/Vite and Node.js/Express bootstraps | Compile both projects and verify the status endpoint through Vite |
| 2 | Teal, navy, ivory and gold design system, accessible home, Explore India, state pages, discovery filters, licensed photography | Verify browsing and responsive keyboard-accessible controls |
| 3 | MySQL and Prisma Migrations, region and destination guide seeds, catalog and account APIs, connected frontend, Zod validation, Swagger/OpenAPI, JWT, BCrypt, role middleware, Helmet, CORS and Express Rate Limit | Migrate a fresh database, test authentication and role restrictions, and verify frontend catalog and account flows |
| 4 | Search results and detail pages, comparison, live availability, booking, cancellation, customer dashboard, wishlist, history and verified reviews | Test ownership and concurrent bookings against MySQL |
| 5 | Customer accounts, history, wishlist, tickets and reviews. Operator onboarding, owned fleet deactivation, photos, prices, amenities, schedules, bookings and review management. Admin approvals, destination and user management, booking/payment monitoring, reports, moderation and audit history | Exercise cross-role workflows and verify occupancy, demo reservations and confirmed test captures against MySQL records |
| 6 | Razorpay test checkout and admin payment monitoring, QR tickets, booking notifications, Leaflet maps, Groq itinerary planner and group cost calculator | Test signature verification, replay safety, late captures, optional-service fallback and ticket access |
| 7 | About, contact, FAQs, privacy, cancellation and error pages. Vitest and Supertest API coverage, Playwright browser coverage, security, performance and UI refinement | Run the integrated booking flow and check mobile and accessibility behavior |
| 8 | Docker, GitHub Actions, Vercel frontend and Railway-compatible backend configuration | Build local containers and validate deployment configuration without publishing |

Each phase ends with verification, TASKS.md updates, a summary of changes and exact local commands.

## Enterprise scope

Use [ENTERPRISE_EXECUTION_PLAN.md](ENTERPRISE_EXECUTION_PLAN.md) for cross-phase work and [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) for outstanding acceptance checks.
