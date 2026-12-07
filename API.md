# AquaYatra API

Read the interactive Swagger documentation at `http://localhost:5001/docs/`. The machine-readable contract is at `/api/v1/openapi.json` on the API origin. Production clients use the configured Railway HTTPS origin.

| Area | REST paths |
| --- | --- |
| Health and catalog | GET `/health`, `/catalog/regions`, `/catalog/destinations` |
| Identity | POST `/auth/register`, `/auth/login` and GET `/auth/me` |
| Discovery | GET `/boats`, `/boats/{slug}/availability` |
| Booking | GET and POST `/bookings` and POST `/bookings/{id}/cancel` |
| Wishlist | GET `/wishlist` and PUT or DELETE `/wishlist/{slug}` |
| Reviews | GET `/boats/{slug}/reviews` and POST `/bookings/{id}/review` |
| Checkout | POST `/bookings/{id}/payment/order`, `/bookings/{id}/payment/verify`, `/webhooks/razorpay` |
| Travel | POST `/planner`, `/bookings/{id}/ticket` and GET `/tickets/verify/{token}` |
| Inbox | GET `/notifications` and POST `/notifications/read` |
| Staff | `/dashboard/application`, `/dashboard/operator/*` and `/dashboard/admin/*` |

The following routes cover dashboard management.

| Method and path | Access and behavior |
| --- | --- |
| PATCH `/dashboard/account/profile` | Signed-in account. An email change requires the current password |
| GET `/dashboard/admin/users` | Admin. Supports `q`, `role`, `status` and `page` |
| PATCH `/dashboard/admin/users/{id}/status` | Admin. Accepts `{ "suspended": true }` or false for non-admin accounts |
| GET and PATCH `/dashboard/admin/boats` | Admin. List at the collection and edit at `/boats/{id}`. Use `/boats/{id}/status` to archive or restore |
| GET and PATCH `/dashboard/admin/reviews` | Admin. List at the collection and set `hidden` at `/reviews/{bookingId}` |
| GET and PATCH `/dashboard/operator/reviews` | Approved operator. List visible owned reviews and set or clear `reply` at `/reviews/{bookingId}` |
| PUT and DELETE `/dashboard/operator/fleet/{id}/photo` | Approved owner. PUT a raw PNG, JPEG or WebP body up to 2 MB. DELETE clears the photo |
| GET `/dashboard/boat-photos/{slug}` | Public photo for a listed boat |
| PATCH `/dashboard/operator/fleet/{id}/schedule/{slotId}/price` | Approved owner. Set a decimal INR string for a future departure with no booking history |

Paths in the table start with `/api/v1`. Send `Authorization: Bearer <access-token>` to authenticated endpoints. Reservation creation accepts `slotId`, `guests` and a UUID `requestKey`. Reuse that key for retries of the same request. Express returns 409 when the departure conflicts with an active reservation or the request key belongs to another payload. The Razorpay webhook expects `X-Razorpay-Signature` over the original request body and accepts test captures only.

Errors include a machine-readable `code` and a user-facing `message`. Invalid inputs return 400, missing credentials return 401, role restrictions return 403, and unavailable integrations can return 503. The public ticket check exposes trip details and validity. Customer records require authentication and ownership.
