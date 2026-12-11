# Deployment

See [README.md](README.md) for native and Compose installation, environment variables and the proposed Vercel and Railway configuration. Frontend and backend Dockerfiles are in their respective directories.

Use the dedicated AquaYatra MySQL database. Apply Prisma migrations before serving the API. Seed only environments intended for demonstration. Verify the frontend API origin, backend CORS, liveness, database reads and a sandbox-only checkout in a release candidate. Hosted verification requires the project owner's approval.

The 11 December local Compose run validated both application images, Prisma migration startup and persistence of the 185-guide catalog after restarting services. The authorized GitHub publication is source-only. This audit did not initiate a deployment.


## Free-first hosting check on 7 December 2026

Vercel Hobby is a candidate for the frontend of a personal portfolio. Railway documents a Free plan with no credit card, a single-node MySQL option, one 0.5 GB volume, sleeping services and a shared monthly usage credit of $1. An Express service and MySQL instance would draw from the same credit. Quota exhaustion can stop the services, so uptime and end-to-end account eligibility remain unverified. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Railway Free plan](https://docs.railway.com/pricing/free-plan)

Use the existing local Docker stack as the complete demonstration until hosted verification is authorized.

Local Compose verification now covers the expanded 108-guide catalog, ten migrations, 53 synthetic experiences and persistence after restart. The free hosting configuration remains a proposal. No cloud resources have been provisioned.

The closure Compose run verified all 12 migrations and 130-guide persistence. The confirmed GitHub repository is awaiting publication approval. Free-first hosting remains a documented candidate without a verified deployment.

Vercel's frontend root is `frontend`. Its portfolio build is `npm run build:portfolio`, and the SPA rewrite serves destination routes on refresh. The build needs no provider keys. Docker continues to build the standard frontend against the Express API. Vercel project discovery is gated by consent for the existing Hobby scope.
