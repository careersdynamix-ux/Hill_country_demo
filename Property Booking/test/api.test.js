const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');

test('booking and admin rules', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-')), base = 'http://127.0.0.1:3999';
  const child = spawn('node', ['server.js'], { env: { ...process.env, HOST: '127.0.0.1', PORT: '3999', DATA_DIR: dir, ADMIN_PASSWORD: 'test-only-password' } });
  t.after(() => child.kill());
  await new Promise(done => child.stdout.on('data', d => String(d).includes('running') && done()));
  let cookie = '';
  let csrfToken = '';
  const call = (url, method = 'GET', body, headers = {}) => fetch(base + url, {
    method,
    headers: { cookie, ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}), ...headers },
    body: body && JSON.stringify(body)
  });
  const stay = { propertyId: 'P1', checkin: '2030-03-01', checkout: '2030-03-04', guests: 2, name: 'Test Guest', phone: '+15550001111' };
  const book = over => call('/api/bookings', 'POST', { ...stay, ...over });
  assert.equal((await call('/api/admin/bookings')).status, 401);
  assert.equal((await book({ checkin: '2030-02-30' })).status, 400);
  assert.equal((await book({ checkin: '2020-01-01' })).status, 400);
  assert.equal((await book({ guests: 99 })).status, 400);
  assert.equal((await book()).status, 201);
  assert.equal((await book()).status, 409);
  assert.equal((await book({ phone: '+15550002222' })).status, 201);

  const login = await call('/api/admin/login', 'POST', { password: 'test-only-password' });
  assert.equal(login.status, 200);
  cookie = login.headers.get('set-cookie').split(';')[0];
  const loginData = await login.json();
  csrfToken = loginData.csrfToken;
  assert.ok(csrfToken);

  const [a, b] = (await (await call('/api/admin/bookings')).json()).bookings;
  const set = (x, status, h) => call(`/api/admin/bookings/${x.id}`, 'PATCH', { status }, h);
  assert.equal((await set(a, 'confirmed', { 'x-csrf-token': '' })).status, 403);
  assert.equal((await set(a, 'confirmed', { origin: 'https://evil.example' })).status, 403);
  assert.equal((await set(a, 'confirmed')).status, 200);
  assert.equal((await set(b, 'confirmed')).status, 409);
  assert.equal((await book({ phone: '+15550003333', checkin: '2030-03-04', checkout: '2030-03-06' })).status, 201);
  assert.equal((await set(a, 'pending_review')).status, 409);

  const avail = await (await call('/api/availability?propertyId=P1')).json();
  assert.equal(avail.unavailable.length, 1);
  assert.equal(avail.unavailable[0].type, 'booked');

  const patchProp = await call('/api/admin/properties/P1', 'PATCH', {
    features: [{ label: '1 Bedroom', icon: 'bedroom' }, { label: '1 King Bed', icon: 'bed' }],
    amenities: [{ label: 'Hot tub', icon: 'hottub' }],
    houseRules: [{ label: 'No smoking', icon: 'no-smoking', detail: 'Strictly enforced indoors.' }]
  });
  assert.equal(patchProp.status, 200);
  const publicProps = await (await call('/api/properties')).json();
  const p1 = publicProps.properties.find(p => p.id === 'P1');
  assert.equal(p1.features.length, 2);
  assert.equal(p1.features[1].label, '1 King Bed');
  assert.equal(p1.amenities.length, 1);
  assert.equal(p1.amenities[0].label, 'Hot tub');
  assert.equal(p1.houseRules.length, 1);
  assert.equal(p1.houseRules[0].detail, 'Strictly enforced indoors.');
});
