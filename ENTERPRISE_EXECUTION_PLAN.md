# AquaYatra enterprise execution plan

The local source checkpoint is AquaYatra-source-3efff114-3aa8-40c6-846b-0ef46655efd3.zip in the system temporary directory.

| Workstream | Release evidence |
| --- | --- |
| Design | Shared palette, responsive public and role-based layouts, keyboard and reduced-motion checks, screenshots |
| Catalog | 36-region directory, sourced guides, stable guide links, image provenance and verified inventory |
| Customer journeys | Discovery, booking, cancellation, account recovery, tickets, notifications and reviewed policies |
| Inventory and payments | MySQL contention tests, expiring holds, payment reconciliation and sandbox evidence |
| Staff workflows | Role and ownership checks, operator and admin management, audit logs and analytics |
| Release | TypeScript, lint, API and browser tests, accessibility audit, Docker smoke test and approved publication |

See TASKS.md for verification and open dependencies.

The 7 December continuation added 13 sourced guides, print-to-PDF ticket support and a FAQ. See [TEST_REPORT.md](TEST_REPORT.md) and [FINAL_AUDIT.md](FINAL_AUDIT.md) for evidence and outstanding requirements.

## Next acceptance checks

- Expand sourced catalog coverage and obtain destination-specific image permissions or compatible licenses. Import only verified records and report guide counts by region.
- Add and verify expiring booking holds, expanded discovery filters and account recovery. Run the existing MySQL contention and authorization suites after changes.
- Review all screens against the original Matcha reference when supplied. Complete accessibility, performance and production policies.
- Verify live Groq with a replacement key and Razorpay with sandbox credentials. Keep sensitive values out of the logs and repository.
- Confirm the AquaYatra repository under the correct GitHub account. Prepare commits and a publication checklist against the verified repository history.

## Sprint result

- The Playwright review test supports independent desktop and mobile reservation fixtures. Both viewports passed without a shared booking.
- The verified national catalog and search are live in the preview. The 250-guide target still requires 142 sourced records.
- Remaining release work includes expiring holds and payment transitions, secure account recovery, locality and GPS completion, rights-cleared destination photos and live provider checks. The design reference and verified GitHub remote are still unavailable.

Verified hold lifecycle, recovery and Git isolation in the closure sprint. The active verification database has 130 guides and 53 demo experiences. Full browser and MySQL outcomes are recorded in TEST_REPORT.md.

The 11 December audit supersedes those checkpoint counts. A fresh MySQL seed delivered 185 guides across all 36 regions and 53 demo boats. The 250-guide target remains 65 short. See [the test report](TEST_REPORT.md) for current verification.
