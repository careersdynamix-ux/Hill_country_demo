const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const ROOT = __dirname;
const BUNDLED_DATA_DIR = path.join(ROOT, 'data');
const DATA_DIR = path.resolve(
  process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/hill-country-data' : BUNDLED_DATA_DIR)
);
const PROD = process.env.NODE_ENV === 'production';
const HOST = process.env.HOST || (PROD ? '0.0.0.0' : '127.0.0.1');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL = 12 * 60 * 60 * 1000;
const sessions = new Map();

const DEFAULT_PROPERTY_EXTRAS = {
  P1: {
    features: [
      { label: '1 Bedroom', icon: 'bedroom' },
      { label: '2 Beds', icon: 'bed' },
      { label: '1 Bathroom', icon: 'bath' }
    ],
    amenities: [
      { label: 'Hot water', icon: 'water' },
      { label: 'Shampoo', icon: 'shampoo' },
      { label: 'Air conditioning', icon: 'ac' },
      { label: 'Heating', icon: 'heating' },
      { label: 'Wireless Internet', icon: 'wifi' },
      { label: 'Kitchen', icon: 'kitchen' },
      { label: 'Coffee maker', icon: 'coffee' },
      { label: 'Refrigerator', icon: 'fridge' },
      { label: 'Dishes and silverware', icon: 'dishes' },
      { label: 'Bed linens', icon: 'bed' },
      { label: 'Extra pillows and blankets', icon: 'bed' },
      { label: 'Private entrance', icon: 'door' },
      { label: 'Patio or balcony', icon: 'patio' },
      { label: 'Garden or backyard', icon: 'garden' },
      { label: 'Free parking on premises', icon: 'parking' },
      { label: 'BBQ grill', icon: 'grill' },
      { label: 'Smoke detector', icon: 'smoke' },
      { label: 'Carbon monoxide detector', icon: 'detector' }
    ],
    houseRules: [
      { label: 'Pets allowed — additional fee', icon: 'pets', detail: 'Contact us to let us know you’re bringing your pet, and to get details about the additional fee.' },
      { label: 'No smoking', icon: 'no-smoking', detail: '' },
      { label: 'No parties or events are allowed', icon: 'no-parties', detail: '' },
      { label: 'Suitable for children (2 to 12 years)', icon: 'children', detail: '' }
    ]
  },
  P2: {
    features: [
      { label: '1 Bedroom', icon: 'bedroom' },
      { label: '1 Bed', icon: 'bed' },
      { label: '1 Bathroom', icon: 'bath' }
    ],
    amenities: [
      { label: 'Hot water', icon: 'water' },
      { label: 'Air conditioning', icon: 'ac' },
      { label: 'Heating', icon: 'heating' },
      { label: 'Wireless Internet', icon: 'wifi' },
      { label: 'Kitchen', icon: 'kitchen' },
      { label: 'Coffee maker', icon: 'coffee' },
      { label: 'Refrigerator', icon: 'fridge' },
      { label: 'Dishes and silverware', icon: 'dishes' },
      { label: 'Bed linens', icon: 'bed' },
      { label: 'Private entrance', icon: 'door' },
      { label: 'Patio or balcony', icon: 'patio' },
      { label: 'Garden or backyard', icon: 'garden' },
      { label: 'Free parking on premises', icon: 'parking' },
      { label: 'Smoke detector', icon: 'smoke' },
      { label: 'Carbon monoxide detector', icon: 'detector' }
    ],
    houseRules: [
      { label: 'No smoking', icon: 'no-smoking', detail: '' },
      { label: 'No parties or events are allowed', icon: 'no-parties', detail: '' },
      { label: 'Suitable for children (2 to 12 years)', icon: 'children', detail: '' },
      { label: 'Suitable for infants (under 2 years)', icon: 'infant', detail: '' }
    ]
  },
  P3: {
    features: [
      { label: '1 Bedroom', icon: 'bedroom' },
      { label: '1 Bed', icon: 'bed' },
      { label: '1 Bathroom', icon: 'bath' }
    ],
    amenities: [
      { label: 'Hot water', icon: 'water' },
      { label: 'Shampoo', icon: 'shampoo' },
      { label: 'Air conditioning', icon: 'ac' },
      { label: 'Heating', icon: 'heating' },
      { label: 'Wireless Internet', icon: 'wifi' },
      { label: 'Kitchen', icon: 'kitchen' },
      { label: 'Coffee maker', icon: 'coffee' },
      { label: 'Refrigerator', icon: 'fridge' },
      { label: 'Dishes and silverware', icon: 'dishes' },
      { label: 'Bed linens', icon: 'bed' },
      { label: 'Hair dryer', icon: 'dryer' },
      { label: 'Private entrance', icon: 'door' },
      { label: 'Patio or balcony', icon: 'patio' },
      { label: 'Garden or backyard', icon: 'garden' },
      { label: 'Free parking on premises', icon: 'parking' },
      { label: 'Smoke detector', icon: 'smoke' },
      { label: 'Carbon monoxide detector', icon: 'detector' }
    ],
    houseRules: [
      { label: 'No smoking', icon: 'no-smoking', detail: '' },
      { label: 'No parties or events are allowed', icon: 'no-parties', detail: '' },
      { label: 'Suitable for children (2 to 12 years)', icon: 'children', detail: '' }
    ]
  },
  P4: {
    features: [
      { label: '4 Bedrooms', icon: 'bedroom' },
      { label: '5 Beds', icon: 'bed' },
      { label: '3 Bathrooms', icon: 'bath' }
    ],
    amenities: [
      { label: 'Pool', icon: 'pool' },
      { label: 'Hot water', icon: 'water' },
      { label: 'Shampoo', icon: 'shampoo' },
      { label: 'Air conditioning', icon: 'ac' },
      { label: 'Heating', icon: 'heating' },
      { label: 'Wireless Internet', icon: 'wifi' },
      { label: 'Kitchen', icon: 'kitchen' },
      { label: 'Coffee maker', icon: 'coffee' },
      { label: 'Oven', icon: 'oven' },
      { label: 'Stove', icon: 'stove' },
      { label: 'Refrigerator', icon: 'fridge' },
      { label: 'Dishes and silverware', icon: 'dishes' },
      { label: 'Bed linens', icon: 'bed' },
      { label: 'Extra pillows and blankets', icon: 'bed' },
      { label: 'Hair dryer', icon: 'dryer' },
      { label: 'Iron', icon: 'iron' },
      { label: 'BBQ grill', icon: 'grill' },
      { label: 'Patio or balcony', icon: 'patio' },
      { label: 'Garden or backyard', icon: 'garden' },
      { label: 'Free parking on premises', icon: 'parking' },
      { label: 'Private entrance', icon: 'door' },
      { label: 'Long term stays allowed', icon: 'shield' },
      { label: 'Smoke detector', icon: 'smoke' },
      { label: 'Carbon monoxide detector', icon: 'detector' }
    ],
    houseRules: [
      { label: 'Pets allowed — additional fee', icon: 'pets', detail: 'Contact us to let us know you’re bringing your pet, and to get details about the additional fee.' },
      { label: 'No smoking', icon: 'no-smoking', detail: '' },
      { label: 'No parties or events are allowed', icon: 'no-parties', detail: '' },
      { label: 'Suitable for children (2 to 12 years)', icon: 'children', detail: '' },
      { label: 'Suitable for infants (under 2 years)', icon: 'infant', detail: '' }
    ]
  }
};

function applyPropertyDefaults(property) {
  const defaults = DEFAULT_PROPERTY_EXTRAS[property.id] || { features: [], amenities: [], houseRules: [] };
  if (!Array.isArray(property.features)) property.features = defaults.features.map(item => ({ ...item }));
  if (!Array.isArray(property.amenities)) property.amenities = defaults.amenities.map(item => ({ ...item }));
  if (!Array.isArray(property.houseRules)) property.houseRules = defaults.houseRules.map(item => ({ ...item }));
  return property;
}

const demoProperties = [
  { id: 'P1', slug: 'cabin-hill-country', name: 'The Cabin at Hill Country Nature Retreat', shortName: 'The Cabin', category: 'CABIN · ENTIRE PLACE', location: 'Texas Hill Country', description: 'A handcrafted timber cabin framed by the trees. Marlena and Eugene built their homestead and rentals themselves, using reclaimed lumber and recycled materials wherever they could.', nightlyRate: 189, capacity: 4, bedrooms: 1, bathrooms: 1, published: true, demoRate: true, demoCapacity: true, rating: 4.99, reviews: 557, tags: ['Hand-built cabin', 'Nature retreat', 'Reclaimed materials'], hero: '91a32adc-08dc-498c-bf1d-7d3415ab3e20.jpeg' },
  { id: 'P2', slug: 'secluded-nature-airstream', name: 'Secluded Nature Airstream | Trails, Hiking', shortName: 'The Airstream', category: 'AIRSTREAM · ENTIRE PLACE', location: 'Texas Hill Country', description: 'A quiet nature stay with trails and the outdoors close at hand. The homestead is powered by the grid and solar, with rainwater catchment, a small garden and chickens.', nightlyRate: 149, capacity: 2, bedrooms: 1, bathrooms: 1, published: true, demoRate: true, demoCapacity: true, rating: 4.99, reviews: 160, tags: ['Trails & hiking', 'Solar powered', 'Garden homestead'], hero: '00f72bf8-034b-4d55-aaa4-b25fdb29b872.jpg' },
  { id: 'P3', slug: 'treehouse-nature-retreat', name: 'The Treehouse at Hill Country Nature Retreat', shortName: 'The Treehouse', category: 'TREEHOUSE · ENTIRE PLACE', location: 'Texas Hill Country', description: 'A tree-lined escape shaped by years of hands-on building. Marlena and Eugene are always working on new projects and caring for the land around their homestead.', nightlyRate: 219, capacity: 3, bedrooms: 1, bathrooms: 1, published: true, demoRate: true, demoCapacity: true, rating: 4.99, reviews: 203, tags: ['Among the trees', 'Hand-built', 'Outdoor living'], hero: '9eafa44d-33c2-4ba7-979a-905028720524.jpeg' },
  { id: 'P4', slug: 'all-spaces-pool', name: 'All Spaces + Pool at Hill Country Nature Retreat', shortName: 'All Spaces + Pool', category: 'FULL RETREAT · ENTIRE PLACE', location: 'Texas Hill Country', description: 'Make room for everyone at the full nature retreat. Gather around the shared outdoor spaces and pool, surrounded by the eco-minded homestead Marlena and Eugene built themselves.', nightlyRate: 849, capacity: 10, bedrooms: 4, bathrooms: 3, published: true, demoRate: true, demoCapacity: true, rating: null, reviews: null, tags: ['Pool', 'Full retreat', 'Group stay'], hero: '385518d2-d76e-4530-bd1d-d00d9869707a.jpeg' }
].map(applyPropertyDefaults);

function seedDatabase() {
  return { properties: demoProperties.map(p => ({ ...p })), bookings: [], blocks: [], statusHistory: [] };
}

async function loadDatabase() {
  await fs.promises.mkdir(DATA_DIR, { recursive: true });
  try {
    const parsed = JSON.parse(await fs.promises.readFile(DB_FILE, 'utf8'));
    if (Array.isArray(parsed.properties)) parsed.properties.forEach(applyPropertyDefaults);
    return parsed;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    try {
      const bundledDb = path.join(BUNDLED_DATA_DIR, 'database.json');
      const parsed = JSON.parse(await fs.promises.readFile(bundledDb, 'utf8'));
      if (Array.isArray(parsed.properties)) parsed.properties.forEach(applyPropertyDefaults);
      await saveDatabase(parsed);
      return parsed;
    } catch {
      const db = seedDatabase();
      await saveDatabase(db);
      return db;
    }
  }
}

let db;
let writeQueue = Promise.resolve();
function saveDatabase(value = db) {
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    const tempFile = `${DB_FILE}.tmp`;
    await fs.promises.writeFile(tempFile, JSON.stringify(value, null, 2), { mode: 0o600 });
    await fs.promises.rename(tempFile, DB_FILE);
  });
  return writeQueue;
}

function json(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 64 * 1024) throw Object.assign(new Error('Request body is too large.'), { status: 413 });
  }
  try { const value = body ? JSON.parse(body) : {}; if (!value || typeof value !== 'object') throw new Error(); return value; }
  catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}

function cookieValue(req, key) {
  const cookies = (req.headers.cookie || '').split(';').map(v => v.trim());
  const item = cookies.find(v => v.startsWith(`${key}=`));
  return item ? decodeURIComponent(item.slice(key.length + 1)) : '';
}

function getSession(req) {
  const token = cookieValue(req, 'morrow_session');
  const session = sessions.get(token);
  if (!session || session.expires < Date.now()) { sessions.delete(token); return null; }
  return { token, ...session };
}

function isAdmin(req) {
  return Boolean(getSession(req));
}

function requireAdmin(req, res) {
  const session = getSession(req);
  if (!session) {
    json(res, 401, { error: 'Please sign in to the admin dashboard.' });
    return null;
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    const csrfHeader = req.headers['x-csrf-token'];
    if (!csrfHeader || csrfHeader !== session.csrfToken) {
      json(res, 403, { error: 'Invalid or missing security token. Please refresh and try again.' });
      return null;
    }
  }
  return session;
}

function dayCount(checkin, checkout) {
  return (Date.parse(`${checkout}T00:00:00Z`) - Date.parse(`${checkin}T00:00:00Z`)) / 86400000;
}

const realDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());
const bookingAttempts = new Map();
const clientIp = req => (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress;
const NEXT = { pending_review: ['awaiting_advance', 'confirmed', 'declined', 'cancelled', 'expired'], awaiting_advance: ['confirmed', 'declined', 'cancelled', 'expired'], confirmed: ['cancelled'] };

function validDateRange(checkin, checkout) {
  return realDate(checkin) && realDate(checkout) && dayCount(checkin, checkout) >= 1;
}

function overlaps(aStart, aEnd, bStart, bEnd) { return aStart < bEnd && bStart < aEnd; }

function conflict(propertyId, checkin, checkout, exceptId = '') {
  const booking = db.bookings.find(b => b.id !== exceptId && b.propertyId === propertyId && b.status === 'confirmed' && overlaps(checkin, checkout, b.checkin, b.checkout));
  if (booking) return { type: 'booking', reference: booking.reference };
  const block = db.blocks.find(b => b.propertyId === propertyId && overlaps(checkin, checkout, b.start, b.end));
  if (block) return { type: 'blocked' };
  return null;
}

function cleanProperty(property) {
  const photos = (global.photoData || []).find(item => item.id === property.id)?.images || [];
  return { ...property, photos: photos.map(file => `/assets/${property.id}/${encodeURIComponent(file)}`), hero: `/assets/${property.id}/${encodeURIComponent(property.hero)}` };
}

function parseRange(url) {
  const propertyId = url.searchParams.get('propertyId');
  const checkin = url.searchParams.get('checkin');
  const checkout = url.searchParams.get('checkout');
  if (!propertyId || !validDateRange(checkin, checkout)) return { error: 'Choose valid check-in and check-out dates.' };
  return { propertyId, checkin, checkout };
}

async function handleApi(req, res, url) {
  const method = req.method;
  const route = url.pathname;

  if (route === '/api/session' && method === 'GET') {
    const session = getSession(req);
    return json(res, 200, { authenticated: Boolean(session), csrfToken: session ? session.csrfToken : null });
  }

  if (route === '/api/admin/login' && method === 'POST') {
    const body = await readBody(req);
    const now = Date.now();
    const recent = (loginAttempts.get(clientIp(req)) || []).filter(time => now - time < 10 * 60 * 1000);
    if (recent.length >= 10) return json(res, 429, { error: 'Too many attempts. Wait a few minutes and try again.' });
    recent.push(now); loginAttempts.set(clientIp(req), recent);
    const supplied = String(body.password || '');
    const candidate = await scrypt(supplied, adminSalt, 64);
    if (supplied.length < 1 || !crypto.timingSafeEqual(candidate, adminHash)) return json(res, 401, { error: 'That password did not match.' });
    const token = crypto.randomBytes(32).toString('base64url');
    const csrfToken = crypto.randomBytes(24).toString('base64url');
    sessions.set(token, { expires: now + SESSION_TTL, csrfToken });
    return json(res, 200, { authenticated: true, csrfToken }, { 'Set-Cookie': `morrow_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL / 1000}${PROD ? '; Secure' : ''}` });
  }

  if (route === '/api/admin/logout' && method === 'POST') {
    const token = cookieValue(req, 'morrow_session'); sessions.delete(token);
    return json(res, 200, { authenticated: false }, { 'Set-Cookie': 'morrow_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }

  if (route === '/api/properties' && method === 'GET') {
    const range = parseRange(url);
    const properties = db.properties.filter(property => property.published).map(cleanProperty);
    if (range.error) return json(res, 200, { properties, availability: null });
    const property = db.properties.find(item => item.id === range.propertyId && item.published);
    if (!property) return json(res, 404, { error: 'That stay could not be found.' });
    const issue = conflict(property.id, range.checkin, range.checkout);
    return json(res, 200, { properties, availability: { available: !issue, reason: issue?.type || null, nights: dayCount(range.checkin, range.checkout), estimate: dayCount(range.checkin, range.checkout) * property.nightlyRate, currency: 'USD', demoRate: property.demoRate } });
  }

  if (route === '/api/availability' && method === 'GET') {
    const propertyId = url.searchParams.get('propertyId');
    const publishedIds = new Set(db.properties.filter(p => p.published).map(p => p.id));
    if (propertyId && !publishedIds.has(propertyId)) return json(res, 404, { error: 'That stay could not be found.' });
    const booked = db.bookings
      .filter(b => b.status === 'confirmed' && publishedIds.has(b.propertyId) && (!propertyId || b.propertyId === propertyId))
      .map(b => ({ propertyId: b.propertyId, start: b.checkin, end: b.checkout, type: 'booked' }));
    const blocked = db.blocks
      .filter(b => publishedIds.has(b.propertyId) && (!propertyId || b.propertyId === propertyId))
      .map(b => ({ propertyId: b.propertyId, start: b.start, end: b.end, type: 'blocked' }));
    return json(res, 200, { unavailable: [...booked, ...blocked] });
  }

  if (route === '/api/bookings' && method === 'POST') {
    const ip = clientIp(req);
    const hits = (bookingAttempts.get(ip) || []).filter(t => Date.now() - t < 600000);
    if (hits.length >= 10) return json(res, 429, { error: 'Too many requests. Please try again in a few minutes.' });
    bookingAttempts.set(ip, [...hits, Date.now()]);
    const body = await readBody(req);
    const property = db.properties.find(item => item.id === body.propertyId && item.published);
    if (!property) return json(res, 400, { error: 'Choose an available stay.' });
    if (!validDateRange(body.checkin, body.checkout)) return json(res, 400, { error: 'Check-out must be after check-in.' });
    if (body.checkin < today()) return json(res, 400, { error: 'Check-in cannot be in the past.' });
    const guests = Number(body.guests);
    if (!Number.isInteger(guests) || guests < 1 || guests > property.capacity) return json(res, 400, { error: `This stay accepts up to ${property.capacity} guests (demo capacity).` });
    const name = String(body.name || '').trim().slice(0, 100);
    const phone = String(body.phone || '').trim().slice(0, 30);
    const email = String(body.email || '').trim().slice(0, 150);
    if (name.length < 2 || !/^\+?[\d ()-]{7,24}$/.test(phone)) return json(res, 400, { error: 'Enter your name and a valid mobile number.' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: 'Enter a valid email address.' });
    const issue = conflict(property.id, body.checkin, body.checkout);
    if (issue) return json(res, 409, { error: issue.type === 'blocked' ? 'Those dates are blocked. Please choose different dates.' : 'Those dates are already confirmed. Please choose different dates.' });
    if (db.bookings.some(b => ['pending_review', 'awaiting_advance'].includes(b.status) && b.propertyId === property.id && b.checkin === body.checkin && b.checkout === body.checkout && b.customer.phone === phone)) return json(res, 409, { error: 'We already have your request for these dates.' });
    const nights = dayCount(body.checkin, body.checkout);
    const booking = { id: crypto.randomUUID(), reference: `MR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`, propertyId: property.id, propertyName: property.name, checkin: body.checkin, checkout: body.checkout, guests, nights, quotedNightlyRate: property.nightlyRate, estimatedTotal: nights * property.nightlyRate, currency: 'USD', demoRate: property.demoRate, customer: { name, phone, email }, message: String(body.message || '').trim().slice(0, 1500), status: 'pending_review', createdAt: new Date().toISOString(), history: [{ status: 'pending_review', at: new Date().toISOString(), note: 'Booking request submitted.' }] };
    db.bookings.unshift(booking); await saveDatabase();
    return json(res, 201, { reference: booking.reference, status: booking.status, property: booking.propertyName, checkin: booking.checkin, checkout: booking.checkout, nights, estimatedTotal: booking.estimatedTotal, currency: booking.currency, demoRate: property.demoRate });
  }

  if (route.startsWith('/api/admin/')) {
    if (!requireAdmin(req, res)) return;
    if (route === '/api/admin/overview' && method === 'GET') {
      const bookings = db.bookings;
      return json(res, 200, { properties: db.properties.length, newRequests: bookings.filter(b => b.status === 'pending_review').length, awaitingAdvance: bookings.filter(b => b.status === 'awaiting_advance').length, confirmed: bookings.filter(b => b.status === 'confirmed').length, upcoming: bookings.filter(b => b.status === 'confirmed' && b.checkin >= new Date().toISOString().slice(0, 10)).length, cancelled: bookings.filter(b => b.status === 'cancelled').length });
    }
    if (route === '/api/admin/bookings' && method === 'GET') return json(res, 200, { bookings: db.bookings });
    if (route === '/api/admin/properties' && method === 'GET') return json(res, 200, { properties: db.properties.map(cleanProperty) });
    if (route === '/api/admin/blocks' && method === 'GET') return json(res, 200, { blocks: db.blocks });

    const bookingMatch = route.match(/^\/api\/admin\/bookings\/([^/]+)$/);
    if (bookingMatch && method === 'PATCH') {
      const body = await readBody(req);
      const booking = db.bookings.find(item => item.id === bookingMatch[1]);
      if (!booking) return json(res, 404, { error: 'Booking not found.' });
      const allowed = ['pending_review', 'awaiting_advance', 'confirmed', 'declined', 'cancelled', 'expired'];
      if (!allowed.includes(body.status)) return json(res, 400, { error: 'Choose a valid booking status.' });
      if (body.status !== booking.status && !NEXT[booking.status]?.includes(body.status)) return json(res, 409, { error: 'That status change is not allowed.' });
      if (body.status === 'confirmed') {
        const issue = conflict(booking.propertyId, booking.checkin, booking.checkout, booking.id);
        if (issue) return json(res, 409, { error: 'These dates conflict with a confirmed booking or blocked dates.' });
      }
      const prior = booking.status; booking.status = body.status;
      if (Object.hasOwn(body, 'adminNotes')) booking.adminNotes = String(body.adminNotes || '').slice(0, 2000);
      const entry = { status: body.status, at: new Date().toISOString(), note: String(body.note || '').slice(0, 300) };
      booking.history.push(entry); db.statusHistory.push({ bookingId: booking.id, oldStatus: prior, ...entry }); await saveDatabase();
      return json(res, 200, { booking });
    }

    const propertyMatch = route.match(/^\/api\/admin\/properties\/([^/]+)$/);
    if (propertyMatch && method === 'PATCH') {
      const property = db.properties.find(item => item.id === propertyMatch[1]);
      if (!property) return json(res, 404, { error: 'Property not found.' });
      const body = await readBody(req);
      if (body.name !== undefined) property.name = String(body.name).trim().slice(0, 120);
      if (body.description !== undefined) property.description = String(body.description).trim().slice(0, 2000);
      if (body.nightlyRate !== undefined) { const rate = Number(body.nightlyRate); if (!Number.isFinite(rate) || rate < 1 || rate > 50000) return json(res, 400, { error: 'Enter a nightly rate between $1 and $50,000.' }); property.nightlyRate = rate; property.demoRate = false; }
      if (body.capacity !== undefined) { const cap = Number(body.capacity); if (!Number.isInteger(cap) || cap < 1 || cap > 30) return json(res, 400, { error: 'Guest capacity must be from 1 to 30.' }); property.capacity = cap; property.demoCapacity = false; }
      if (body.published !== undefined) property.published = Boolean(body.published);
      const sanitizeList = (arr, maxItems, withDetail = false) => {
        if (!Array.isArray(arr)) return null;
        return arr
          .slice(0, maxItems)
          .map(item => {
            const label = String(item?.label || '').trim().slice(0, 100);
            if (!label) return null;
            const icon = String(item?.icon || 'check').trim().slice(0, 30);
            const clean = { label, icon };
            if (withDetail) clean.detail = String(item?.detail || '').trim().slice(0, 400);
            return clean;
          })
          .filter(Boolean);
      };
      if (body.features !== undefined) {
        const list = sanitizeList(body.features, 20, false);
        if (!list) return json(res, 400, { error: 'Features must be a list.' });
        property.features = list;
      }
      if (body.amenities !== undefined) {
        const list = sanitizeList(body.amenities, 60, false);
        if (!list) return json(res, 400, { error: 'Amenities must be a list.' });
        property.amenities = list;
      }
      if (body.houseRules !== undefined) {
        const list = sanitizeList(body.houseRules, 30, true);
        if (!list) return json(res, 400, { error: 'House rules must be a list.' });
        property.houseRules = list;
      }
      await saveDatabase(); return json(res, 200, { property: cleanProperty(property) });
    }

    if (route === '/api/admin/blocks' && method === 'POST') {
      const body = await readBody(req);
      const property = db.properties.find(item => item.id === body.propertyId);
      if (!property || !validDateRange(body.start, body.end)) return json(res, 400, { error: 'Choose a property and a valid date range.' });
      if (conflict(property.id, body.start, body.end)) return json(res, 409, { error: 'These dates overlap a confirmed booking or existing blocked dates.' });
      const block = { id: crypto.randomUUID(), propertyId: property.id, propertyName: property.name, start: body.start, end: body.end, note: String(body.note || '').slice(0, 150) };
      db.blocks.push(block); await saveDatabase(); return json(res, 201, { block });
    }
    const blockMatch = route.match(/^\/api\/admin\/blocks\/([^/]+)$/);
    if (blockMatch && method === 'DELETE') {
      const index = db.blocks.findIndex(item => item.id === blockMatch[1]);
      if (index < 0) return json(res, 404, { error: 'Blocked dates not found.' });
      db.blocks.splice(index, 1); await saveDatabase(); return json(res, 200, { removed: true });
    }
  }
  return json(res, 404, { error: 'Not found.' });
}

const loginAttempts = new Map();
let adminSalt;
let adminHash;
async function setupAdmin() {
  const credentialFile = path.join(DATA_DIR, 'admin-credential.json');
  let credential;
  try { credential = JSON.parse(await fs.promises.readFile(credentialFile, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!credential) {
    const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
    adminSalt = crypto.randomBytes(16);
    adminHash = await scrypt(password, adminSalt, 64);
    credential = { salt: adminSalt.toString('hex'), hash: adminHash.toString('hex'), createdAt: new Date().toISOString() };
    await fs.promises.writeFile(credentialFile, JSON.stringify(credential, null, 2), { mode: 0o600, flag: 'wx' });
    if (process.env.ADMIN_PASSWORD) console.log('Admin password initialized from ADMIN_PASSWORD.');
    else console.log(`Initial admin password (save this now): ${password}`);
  } else {
    adminSalt = Buffer.from(credential.salt, 'hex');
    adminHash = Buffer.from(credential.hash, 'hex');
    if (process.env.ADMIN_PASSWORD) console.warn('An existing admin credential is stored; ADMIN_PASSWORD only applies during first setup.');
  }
}

function mime(file) {
  return ({ '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' })[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

async function serveStatic(req, res, url) {
  let requested = decodeURIComponent(url.pathname);
  if (requested === '/') requested = '/index.html';
  if (requested === '/admin' || requested === '/admin/') requested = '/admin.html';
  let file;
  if (requested.startsWith('/assets/')) {
    const assetPath = requested.slice('/assets/'.length);
    if (!/^(P1|P2|P3|P4)\//.test(assetPath)) { res.writeHead(404); return res.end('Not found.'); }
    file = path.join(ROOT, assetPath);
    const resolvedAsset = path.resolve(file);
    const inPropertyFolder = ['P1', 'P2', 'P3', 'P4'].some(folder => resolvedAsset.startsWith(path.join(ROOT, folder) + path.sep));
    if (!inPropertyFolder) { res.writeHead(404); return res.end('Not found.'); }
  } else {
    const allowed = new Set(['/index.html', '/admin.html', '/app.js', '/admin.js', '/styles.css', '/enhancements.css', '/admin.css', '/property-data.js']);
    if (!allowed.has(requested)) { res.writeHead(404); return res.end('Not found.'); }
    file = path.join(ROOT, requested.replace(/^\/+/, ''));
  }
  const resolved = path.resolve(file);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  try {
    const info = await fs.promises.stat(resolved);
    if (!info.isFile()) throw Object.assign(new Error(), { code: 'ENOENT' });
    res.writeHead(200, { 'Content-Type': mime(resolved), 'X-Content-Type-Options': 'nosniff', 'Cache-Control': resolved.includes(`${path.sep}P`) ? 'public, max-age=86400' : 'no-cache' });
    fs.createReadStream(resolved).pipe(res);
  } catch (error) {
    if (error.code === 'ENOENT') { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found.'); }
    else throw error;
  }
}

let initPromise = null;

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      db = await loadDatabase();
      const photoDataSource = fs.readFileSync(path.join(ROOT, 'property-data.js'), 'utf8');
      const photoMatch = photoDataSource.match(/window\.PROPERTY_PHOTOS\s*=\s*(\[[\s\S]*\]);/);
      global.photoData = photoMatch ? JSON.parse(photoMatch[1]) : [];
      await setupAdmin();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function requestHandler(req, res) {
  try {
    await ensureInitialized();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
    );
    if (PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const origin = req.headers.origin;
    if (origin && !['GET', 'HEAD'].includes(req.method) && origin.replace(/^https?:\/\//, '') !== req.headers.host) {
      return json(res, 403, { error: 'Cross-site request refused.' });
    }
    if (req.url === '/health') return json(res, 200, { ok: true });
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
    else if (['GET', 'HEAD'].includes(req.method)) await serveStatic(req, res, url);
    else json(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET, HEAD' });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong.' });
    else res.destroy();
  }
}

if (!process.env.VERCEL) {
  ensureInitialized()
    .then(() => {
      const server = http.createServer(requestHandler);
      server.listen(PORT, HOST, () => console.log(`Hill Country Nature Retreat is running at http://${HOST}:${PORT}`));
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}

module.exports = requestHandler;