# API documentation

See [API.md](API.md) for endpoint usage. The running API serves OpenAPI at `/api/v1/openapi.json` on port 5001. The frontend uses the Vite proxy in local development.

`GET /api/v1/catalog/regions` returns state and territory slugs, names and kinds. `GET /api/v1/catalog/destinations` returns editorial guides in display order, including `regionSlug`, `slug` and nullable `sourceUrl`. A blank `image` identifies a guide without a licensed destination photo.

`POST /api/v1/dashboard/operator/fleet/{id}/archive` returns 204 for an approved operator's own boat. Existing departures and reservations are kept. Administrator listing restoration is available through the admin boat status endpoint.

The operator and administrator analytics endpoints return 30-day scheduled occupancy and distinct values for reservations on demo and non-demo boats. `capturedTestValue` is the INR value of confirmed Razorpay test captures within the reported capture window.
