# MySQL schema

The customer features migration adds `wishlist_items` and `reviews`. The dashboard management migration adds account suspension timestamps, archived fleet state, review visibility and operator replies, and `boat_photos`. Each boat can have one photo. The photo row stores the raster bytes, MIME type and update time in MySQL.

Prisma Migrations owns the MySQL schema. The first five migrations create the catalog, identity, inventory, booking, operator, audit, payment, ticket and inbox tables. The idempotent seed covers 28 states, 8 union territories, four destination guides and four demo boats. Tables described in future tense below remain design targets.

| Tables | Purpose and constraints |
| --- | --- |
| regions, destinations | All 28 states and 8 union territories. Unique region slug and destination slug per region. Guides store descriptions, photo references, and editorial order. City indexing and experience search follow in Phase 4 |
| users, operator_profiles | Users have a unique normalized email, BCrypt hash and server-assigned role. Operator profiles are keyed by user ID and track the business name, approval status and review dates |
| experiences, experience_images, amenities, experience_amenities | Operator-owned listings with type, capacity, destination and demo marker. Image source and license. Unique amenity per listing |
| boats, availability_slots | A boat references its destination and, for operator-managed listings, its owner profile. It has amenities and a capacity between 1 and 100. Departures have UTC timestamps, an INR decimal price and a unique boat/start/end tuple. Scheduled departures can overlap as alternatives |
| bookings | Customer and slot references, guest count, immutable INR total, reservation status and cancellation time. Unique customer/request key. A nullable generated active-slot key permits only one active booking per slot. Locked writes prevent overlaps across different slots on the same boat |
| payments | One test order per booking. Unique Razorpay order and capture IDs, immutable INR amount in integer paise, capture timestamp and open, paid or review status |
| wishlist_items, reviews | Unique customer/listing favorites. Unique booking review linked to its owner and gated on completed travel. Moderation status |
| tickets, booking_notices, audit_events | One QR token per booking. One notification per booking and event kind, with a read timestamp. Append-only audit records identify the actor, action, subject and timestamp |

Store amounts as DECIMAL(12,2), timestamps in UTC and display schedules in Asia/Kolkata. Convert amounts to integer paise only at the payment provider boundary. Seed curated demonstration destinations across the requested regions, with demo markers on seeded listings, prices, schedules and reviews.

## Editorial provenance

Migration `202612060001_destination_source` adds nullable `destinations.source_url`. The existing unique region and destination slug pair supports destination URLs within a region. Existing guide rows can omit a source link. Blank image keys indicate guides awaiting licensed photography.

## Catalog source metadata

Migration `20261207000000_catalog_provenance` adds nullable locality and ISO-formatted source review date fields to destinations. The existing region and slug constraint remains the seed upsert key.

Fleet deactivation sets `boats.archived` while preserving existing departure and booking records. Dashboard payment totals aggregate `payments.amount_minor` for confirmed captures and exclude demo inventory.

The two closure migrations add a nullable hold expiration timestamp, a per-user session version and a password reset table. The reset table stores a SHA-256 digest and expiry. A successful reset consumes the token and increments the session version in one transaction.
