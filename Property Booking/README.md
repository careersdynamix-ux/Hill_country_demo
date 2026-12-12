# Hill Country Nature Retreat

A cinematic, motion-driven property booking website and host administration dashboard for **Marlena’s Hill Country Nature Retreat** in Blanco, Texas. Built with zero third-party runtime dependencies using Node.js (`>=18`) and vanilla HTML/CSS/JavaScript.

## Project Structure

- `server.js` — Zero-dependency HTTP server, REST API, `scrypt` authentication, `X-CSRF-Token` validation, rate limiting, and static asset serving (`/assets/P1`–`/assets/P4`).
- `index.html`, `styles.css`, `enhancements.css`, `app.js` — Public cinematic booking website with custom GPU-accelerated motion engine (Ken Burns hero, staggered line reveals, scroll-triggered mask/slide reveals, animated counters, magnetic buttons, 3D tilt cards, parallax depth, scroll-spy header, ambient desktop cursor, and `prefers-reduced-motion` support).
- `admin.html`, `admin.css`, `admin.js` — Isolated host login screen and authenticated dashboard (`[hidden] { display: none !important; }`) with Overview, Booking Requests, Properties, and interactive Availability Calendar.
- `property-data.js` — Photo manifest for `P1/`, `P2/`, `P3/`, `P4/`.
- `data/` — Runtime JSON database (`database.json`) and hashed admin credential (`admin-credential.json`).
- `test/api.test.js` — Automated Node.js test suite (`node --test`).

## Environment Variables

- `PORT` — Server port (default `3000`).
- `HOST` — Bind address (default `127.0.0.1` in dev, `0.0.0.0` when `NODE_ENV=production`).
- `DATA_DIR` — Directory for `database.json` and `admin-credential.json` (default `./data`).
- `ADMIN_PASSWORD` — Initial admin password on first startup (when `admin-credential.json` does not yet exist).
- `NODE_ENV` — Set to `production` to enable `Secure` cookies and HSTS.
- `TRUST_PROXY` — Set to `1` when behind a trusted HTTPS reverse proxy.

## Local Development (Windows PowerShell)

```powershell
cd "d:\Property_Booking_hardened\Property Booking"

# Optional on first run (or after deleting data/admin-credential.json):
$env:ADMIN_PASSWORD = "YourStrongAdminPassword123!"

node server.js
```

Open:
- Public website: `http://127.0.0.1:3000/`
- Host portal: `http://127.0.0.1:3000/admin.html`

## Tests (Windows PowerShell)

```powershell
npm test
```

## Production Deployment

```powershell
docker build -t retreat .
docker run -d -p 3000:3000 -v retreat-data:/app/data -e NODE_ENV=production -e ADMIN_PASSWORD="YourStrongPassword" --name retreat-app retreat
```

Serve behind an HTTPS reverse proxy (Nginx, Caddy, or Cloudflare) with `TRUST_PROXY=1` and back up `/app/data` regularly. See [DEPLOYMENT.md](DEPLOYMENT.md) for the full launch checklist.
