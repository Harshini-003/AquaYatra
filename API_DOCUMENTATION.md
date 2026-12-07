# API documentation

See [API.md](API.md) for endpoint usage. The running API serves OpenAPI at `/api/v1/openapi.json` on port 5001. The frontend uses the Vite proxy in local development.

`GET /api/v1/catalog/regions` returns state and territory slugs, names and kinds. `GET /api/v1/catalog/destinations` returns editorial guides in display order, including `regionSlug`, `slug` and nullable `sourceUrl`. A blank `image` identifies a guide without a licensed destination photo.
