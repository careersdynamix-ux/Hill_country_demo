# Deployment plan and current capabilities

This document describes the current app in this workspace and the work needed before it can be used as a public booking website. The app is currently a local, single-process Node.js application. It is **not deployed to a public host** and is not ready to accept real customer information from the internet.

## What is already working

### Public website

- Responsive home page featuring Marlena and Eugene’s homestead story and the four supplied listings.
- Photo galleries mapped to the four supplied folders: Cabin, Airstream, Treehouse, and All Spaces + Pool.
- Listing details, ratings supplied in the user’s text, guest-count selection, and an enquiry form.
- Nightly estimates are calculated by the backend from the stored property rate and number of nights. The rate used for a request is stored with that request, so later rate edits do not change its quote.
- The form validates dates, contact details, and the selected listing’s guest limit. A request receives a booking reference and a `pending_review` status.
- The confirmation page tells the guest that the request is not yet a reservation and that the host will follow up about availability and advance payment.

### Host dashboard

At `/admin`, the single admin can:

- View request counts and recent booking activity. The dashboard refreshes while it is open.
- Open guest contact details, dates, guest count, message, estimate, reference, status history and internal notes.
- Change a request to pending review, awaiting advance, confirmed, declined, cancelled or expired.
- Edit listing name, description, nightly rate, guest capacity, and whether the listing is published.
- Block and unblock date ranges manually.

Confirmed bookings and manual blocks are checked for date overlap when guests submit requests and when the host confirms a request. Pending requests do not hold dates. The dashboard can therefore show several pending requests for the same dates; the host must decide which request to process.

### Local backend and data

- No third-party Node packages are required. Start it with `node server.js` and open `http://127.0.0.1:3000`.
- Booking data is persisted in `data/database.json`; the first run creates it from the four starter listings. The admin password hash is kept in `data/admin-credential.json`. The `data/` directory is excluded from source control.
- The first run generates a random admin password and prints it once. Admin passwords are scrypt-hashed. The session cookie is HTTP-only and SameSite Strict; sessions are held in memory and expire after 12 hours of inactivity.
- The server binds to `127.0.0.1`, so it is only reachable from the same computer. This is useful for local development, not public hosting.
- Admin APIs are protected by the login session. Guest booking input is validated on the server. The static file server only exposes the site files and supplied property image folders.

### Starter values currently on the site

These are demonstration values, not verified property terms. Rates are USD per night; capacities are sample maximums.

| Listing | Demo rate | Demo guest limit |
| --- | ---: | ---: |
| The Cabin at Hill Country Nature Retreat | $189 | 4 |
| Secluded Nature Airstream | Trails, Hiking | $149 | 2 |
| The Treehouse at Hill Country Nature Retreat | $219 | 3 |
| All Spaces + Pool at Hill Country Nature Retreat | $849 | 10 |

Update these in the host dashboard after Marlena confirms the real rates and capacities. The “demo” labels are removed for a rate or capacity after it is edited and saved.

## What remains before public launch

Complete these in order. A public launch should wait until the required owner decisions and production safeguards are complete.

### 1. Confirm the property and booking details

- [ ] Replace every demo rate and capacity with owner-approved values.
- [ ] Confirm each listing’s exact location, bedrooms, bathrooms, amenities, accessibility details, occupancy rules, check-in/check-out times, and house rules. Those details are not all present in the source text and are not currently editable in the dashboard.
- [ ] Set weekday/weekend or seasonal rates, taxes, cleaning fees, extra-guest charges, minimum stays, and any other price rules. Current estimates are simply `nightly rate × nights`.
- [ ] Decide whether a request ever holds dates. There is no temporary hold or expiry mechanism. At present only confirmed bookings and manual blocks prevent conflicting requests.
- [ ] Confirm the advance-payment amount, due date, cancellation/refund policy and what happens when payment is late. The site accepts no online payment.
- [ ] Supply the public contact details, response expectations, directions/check-in instructions, privacy notice, terms and cancellation policy for the live site.
- [ ] Confirm that the supplied photos, listing names, ratings, review counts and guest-review excerpt are approved for use on the owner’s independent website.
- [ ] Confirm that the full-retreat listing really has the listed demo bedrooms, bathrooms, capacity and pool scope before publishing those facts.

### 2. Move booking data to production storage

The JSON file is suitable only for a small, single-process local preview. It is not a multi-instance production database, has no backup service, and stores guest contact details as readable JSON. Before public booking:

- [ ] Move properties, customers, bookings, blocked dates and status history into a managed database such as PostgreSQL.
- [ ] Use database transactions/constraints to prevent overlapping confirmed reservations even when two host actions happen concurrently or the app runs on multiple instances.
- [ ] Migrate any real requests and owner edits from `data/database.json` during cutover; keep a protected pre-migration copy.
- [ ] Store database credentials in the host’s secret manager, not in source files or the repository.
- [ ] Configure automated backups, retention, access control and a tested restore procedure.
- [ ] Decide how long customer information and old requests should be retained, and implement deletion/retention controls.

### 3. Harden authentication and hosting

- [ ] Choose a Node.js host that can run this server process and provide persistent PostgreSQL storage. Configure the host’s currently supported Node.js LTS release; `package.json` currently says Node `>=18` and should be aligned with the chosen host.
- [ ] Add a production host binding/configuration. The current server binds only to `127.0.0.1`; most app hosts require a configurable interface or their documented container port binding.
- [ ] Put the app behind HTTPS with a custom domain and redirect HTTP to HTTPS.
- [ ] Set the session cookie’s `Secure` flag in production. The current cookie is HTTP-only and SameSite Strict but has no `Secure` flag because local development uses HTTP.
- [ ] Add an explicit Origin/CSRF defense to admin mutations. SameSite Strict helps, but there is no separate CSRF token or Origin check today.
- [ ] Add a password-change/reset flow, owner-only credential recovery and (if needed) named staff accounts with roles. There is one generated admin credential and no in-dashboard password management.
- [ ] Use persistent login rate limiting. The current login-attempt counter is in process memory and resets on restart.
- [ ] Add production security headers, including a considered Content Security Policy, and review proxy/header trust settings.
- [ ] Ensure logs never include guest contact details, passwords, session cookies or database credentials. The generated initial password is currently printed to the server console once.
- [ ] Restrict production database access, encrypt stored data and backups using the hosting platform’s supported controls, and grant the app only the permissions it needs.

### 4. Configure notifications and host operations

- [ ] Connect an email provider and deliver a notification to Marlena when a new request is saved.
- [ ] Send the guest a request-received email with the booking reference and a clear “not confirmed” message.
- [ ] Send guest updates when the host changes the status; only the `confirmed` status should be worded as a reservation confirmation.
- [ ] Add delivery logs/retry handling and verify sender-domain authentication with the selected mail provider.
- [ ] Decide whether dashboard-only alerts are enough. SMS/WhatsApp are not implemented.
- [ ] Add a basic health check, error monitoring, uptime alerts and a written process for responding to failed requests or email delivery.

### 5. Finish availability and listing operations

- [ ] Decide whether to launch with manual blocking only or implement Airbnb/iCal import/export. There is no calendar sync, sync timestamp, or sync-error view today.
- [ ] If adding iCal, account for delayed feeds and recheck availability before confirmation; do not assume the feed is real-time.
- [ ] Add photo upload, removal and gallery reordering if the owner needs to maintain photos without developer help. Current galleries are fixed local image files.
- [ ] Add editable amenities, facilities, bedroom/bathroom counts, location, check-in details, house rules and property-specific fees to the dashboard. These fields are currently seeded in code or omitted.
- [ ] Decide what a guest sees when a property is unpublished and how existing requests are handled if a listing is changed.

### 6. Verify the complete launch flow

No automated test suite or production acceptance run is included yet. Before launch, test these on the chosen production-like host and common desktop/mobile browsers:

- [ ] Public site loads with all four correct galleries and the final approved content.
- [ ] Admin sign-in succeeds with the production secret; unauthenticated requests cannot read guest details or mutate listings/bookings.
- [ ] Invalid dates, checkout on/before check-in, invalid phone/email, unpublished listings and over-capacity guest counts are rejected by the backend.
- [ ] A valid request is saved once, receives one reference, stores its quoted rate, and triggers the right admin/guest notifications.
- [ ] Requests clearly remain pending until the host confirms them.
- [ ] A confirmed booking or blocked date rejects an overlapping request; checkout day remains available according to the agreed hotel-style date boundary.
- [ ] Two overlapping requests cannot both be confirmed, including concurrent admin actions.
- [ ] Declining/cancelling a booking releases dates according to the owner-approved policy.
- [ ] Rate edits do not change existing booking quotes; property visibility changes behave as intended.
- [ ] Backup restore, email retry, logging, monitoring and recovery steps work.

### 7. Deploy and cut over

- [ ] Create the production service, database, image storage (if selected), secrets, email sender, domain and HTTPS configuration.
- [ ] Deploy a staging copy first; use synthetic booking data and verify the checklist above.
- [ ] Import approved property content and any existing availability blocks. Compare every listing and photo against the supplied materials.
- [ ] Take a final backup before cutover, then deploy the production build and test one end-to-end request with the owner.
- [ ] Remove test bookings, verify no demo values remain, and confirm the site’s public contact/policy links.
- [ ] Monitor requests, errors, emails, backups and uptime after launch. Keep a rollback build and document who owns each operational account.

## Current API surface

The same-origin API currently provides:

| Route | Purpose |
| --- | --- |
| `GET /api/properties` | Public published listings and gallery paths |
| `POST /api/bookings` | Validate and save a pending booking request |
| `GET /api/session` | Check whether the browser has an admin session |
| `POST /api/admin/login` / `logout` | Start/end the local admin session |
| `GET /api/admin/overview` | Admin counts |
| `GET /api/admin/bookings` | View requests and customer details |
| `PATCH /api/admin/bookings/:id` | Change status and internal notes |
| `GET /api/admin/properties` | View all properties |
| `PATCH /api/admin/properties/:id` | Edit name, description, nightly rate, capacity and published state |
| `GET/POST /api/admin/blocks` | List or create manually blocked date ranges |
| `DELETE /api/admin/blocks/:id` | Remove a manual date block |

## Deployment status summary

**Ready for:** local review and a single-owner functional demo on the same computer.

**Not ready for:** public internet traffic, real customer data at scale, multiple app instances, email-driven operations, automated calendar synchronization or online payment. Complete the data, storage, security, notification, test and operational items above before treating it as production-ready.
