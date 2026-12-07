# AquaYatra workspace instructions

- Use React, TypeScript, Vite, Tailwind CSS and Framer Motion for the frontend. Use Node.js 24 LTS, Express, strict TypeScript, MySQL, Prisma ORM and Prisma Migrations for the backend.
- Keep the backend a modular monolith. Organize each domain by routes, controllers, services, repositories and Zod schemas. Share authentication, authorization and centralized error middleware.
- Use JWT, BCrypt, Helmet, explicit CORS, Express Rate Limit and Swagger/OpenAPI. Verify APIs with Vitest and Supertest and browser workflows with Playwright.
- Validate inputs at API boundaries and enforce roles and resource ownership server-side. Keep secrets in environment variables and amounts in decimal-safe types.
- Serialize all inventory writes on the boat row and preserve booked departure timestamps. If a write needs both a customer lock and a boat lock, acquire them in that order.
- Label demonstration data and retain source and license credits for destination photography.
- Before advancing a phase, run its verification checks, fix failures and record the outcome in TASKS.md. Report changed files, run commands and remaining dependencies.
- Obtain approval before pushing to GitHub, publishing publicly, purchasing hosting or activating real payments.

- Distinguish editorial source verification, photography provenance and bookable inventory. Keep public release claims aligned with the latest recorded verification.
