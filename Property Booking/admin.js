const loginScreen = document.querySelector('#login-screen');
const dashboard = document.querySelector('#dashboard');
const toast = document.querySelector('#toast');
const sidebar = document.querySelector('#admin-sidebar');
const sidebarBackdrop = document.querySelector('#sidebar-backdrop');
const mobileMenuBtn = document.querySelector('#mobile-menu-btn');

let csrfToken = '';
let properties = [];
let bookings = [];
let blocks = [];
let currentView = 'overview';
let toastTimer;

const nowDate = new Date();
let calYear = nowDate.getFullYear();
let calMonth = nowDate.getMonth();
let calSelectionStart = '';

async function api(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (method !== 'GET' && method !== 'HEAD' && csrfToken) {
    headers['X-CSRF-Token'] = csrfToken;
  }
  const response = await fetch(url, { ...options, credentials: 'same-origin', headers });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && url !== '/api/admin/login' && url !== '/api/session') {
    exitToLogin();
    throw new Error(data.error || 'Your session has expired. Please sign in again.');
  }
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function money(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
}

function formatDate(value) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function isoDate(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function flash(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}

/* Mobile Sidebar Drawer */
function setDrawer(open) {
  sidebar.classList.toggle('open', open);
  sidebarBackdrop.hidden = !open;
  mobileMenuBtn?.setAttribute('aria-expanded', String(open));
}

mobileMenuBtn?.addEventListener('click', () => setDrawer(!sidebar.classList.contains('open')));
document.querySelector('#sidebar-close')?.addEventListener('click', () => setDrawer(false));
sidebarBackdrop?.addEventListener('click', () => setDrawer(false));

/* Password Show/Hide */
const passwordInput = document.querySelector('#admin-password');
const togglePasswordBtn = document.querySelector('#toggle-password');
togglePasswordBtn?.addEventListener('click', () => {
  const isPassword = passwordInput.type === 'password';
  passwordInput.type = isPassword ? 'text' : 'password';
  togglePasswordBtn.textContent = isPassword ? 'Hide' : 'Show';
  togglePasswordBtn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
});

/* Login & Session Transitions */
function exitToLogin() {
  csrfToken = '';
  properties = [];
  bookings = [];
  blocks = [];
  setDrawer(false);
  dashboard.hidden = true;
  loginScreen.hidden = false;
  const form = document.querySelector('#login-form');
  form?.reset();
  if (passwordInput) passwordInput.type = 'password';
  if (togglePasswordBtn) togglePasswordBtn.textContent = 'Show';
}

async function enterDashboard() {
  loginScreen.hidden = true;
  dashboard.hidden = false;
  switchView('overview');
  await refreshAll();
}

document.querySelector('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const errorBox = document.querySelector('#login-error');
  const submitBtn = document.querySelector('#login-submit');
  errorBox.hidden = true;
  submitBtn.disabled = true;

  try {
    const data = await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password: form.elements.password.value })
    });
    csrfToken = data.csrfToken || '';
    await enterDashboard();
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } finally {
    submitBtn.disabled = false;
  }
});

document.querySelector('#logout-button').addEventListener('click', async () => {
  try {
    await api('/api/admin/logout', { method: 'POST' });
  } catch {
    // Proceed to clear local state regardless
  } finally {
    exitToLogin();
  }
});

/* View Navigation */
const VIEW_META = {
  overview: { eyebrow: 'DASHBOARD OVERVIEW', title: 'Good day, Marlena' },
  bookings: { eyebrow: 'GUEST ENQUIRIES', title: 'Booking Requests' },
  properties: { eyebrow: 'YOUR RETREAT', title: 'Properties & Pricing' },
  availability: { eyebrow: 'CALENDAR & BLOCKS', title: 'Availability Calendar' }
};

function switchView(view) {
  currentView = view;
  document.querySelectorAll('.admin-view').forEach(section => {
    section.hidden = section.id !== `${view}-view`;
  });
  document.querySelectorAll('.side-link').forEach(button => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  const meta = VIEW_META[view] || VIEW_META.overview;
  document.querySelector('#view-eyebrow').textContent = meta.eyebrow;
  document.querySelector('#view-title').textContent = meta.title;
  setDrawer(false);
  if (view === 'availability') renderCalendar();
}

document.querySelectorAll('.side-link').forEach(button => {
  button.addEventListener('click', () => switchView(button.dataset.view));
});
document.querySelectorAll('[data-goto]').forEach(button => {
  button.addEventListener('click', () => switchView(button.dataset.goto));
});

/* Data Loading */
async function refreshAll() {
  try {
    const [summary, bookingData, propertyData, blockData] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/bookings'),
      api('/api/admin/properties'),
      api('/api/admin/blocks')
    ]);
    bookings = bookingData.bookings || [];
    properties = propertyData.properties || [];
    blocks = blockData.blocks || [];

    renderStats(summary);
    renderRecent();
    renderBookings();
    renderProperties();
    fillPropertyChoices();
    renderBlocks();
    renderCalendar();

    const pendingCount = summary.newRequests || 0;
    const sideBadge = document.querySelector('#request-count');
    sideBadge.textContent = pendingCount;
    sideBadge.hidden = pendingCount === 0;
    document.querySelector('#header-pending-count').textContent = pendingCount;
    document.querySelector('#sync-status').textContent = `Synced ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  } catch (error) {
    if (!dashboard.hidden) flash(error.message, true);
  }
}

document.querySelector('#refresh-btn')?.addEventListener('click', () => {
  refreshAll().then(() => flash('Dashboard refreshed.'));
});

/* Render Overview */
function renderStats(stats) {
  const items = [
    ['Total Properties', stats.properties, false],
    ['New Requests', stats.newRequests, stats.newRequests > 0],
    ['Awaiting Advance', stats.awaitingAdvance, false],
    ['Confirmed Stays', stats.confirmed, false],
    ['Upcoming Check-ins', stats.upcoming, false],
    ['Cancelled', stats.cancelled, false]
  ];
  document.querySelector('#stats').innerHTML = items.map(([label, count, highlight]) => `
    <div class="stat-card ${highlight ? 'highlight' : ''}">
      <span>${esc(label)}</span>
      <strong>${Number(count ?? 0)}</strong>
    </div>
  `).join('');
}

function statusLabel(value) {
  return ({
    pending_review: 'New / pending review',
    awaiting_advance: 'Awaiting advance',
    confirmed: 'Confirmed',
    declined: 'Declined',
    cancelled: 'Cancelled',
    expired: 'Expired'
  })[value] || value;
}

function renderRecent() {
  const recent = bookings.slice(0, 6);
  document.querySelector('#recent-bookings').innerHTML = recent.length
    ? recent.map(booking => `
        <div class="recent-row">
          <span><strong>${esc(booking.customer.name)}</strong><span class="recent-ref">${esc(booking.reference)}</span></span>
          <span>${esc(booking.propertyName)}</span>
          <span>${formatDate(booking.checkin)} – ${formatDate(booking.checkout)}</span>
          <span>${money(booking.estimatedTotal)}</span>
          <span class="status-pill ${esc(booking.status)}">${esc(statusLabel(booking.status))}</span>
        </div>
      `).join('')
    : '<div class="empty-state">No booking requests yet. New guest enquiries will appear here.</div>';
}

/* Render Booking Requests */
function bookingCard(booking) {
  const statuses = ['pending_review', 'awaiting_advance', 'confirmed', 'declined', 'cancelled', 'expired'];
  const showQuickConfirm = ['pending_review', 'awaiting_advance'].includes(booking.status);
  const showQuickAdvance = booking.status === 'pending_review';
  const showQuickDecline = ['pending_review', 'awaiting_advance'].includes(booking.status);

  return `
    <article class="booking-card" data-id="${esc(booking.id)}">
      <div class="booking-card-top">
        <div>
          <h3>${esc(booking.propertyName)}</h3>
          <span class="booking-ref">Ref: ${esc(booking.reference)} · Submitted ${formatDate(booking.createdAt.slice(0, 10))}</span>
        </div>
        <span class="status-pill ${esc(booking.status)}">${esc(statusLabel(booking.status))}</span>
      </div>

      <div class="booking-facts">
        <span>GUEST<strong>${esc(booking.customer.name)} · ${booking.guests} ${booking.guests === 1 ? 'guest' : 'guests'}</strong></span>
        <span>DATES<strong>${formatDate(booking.checkin)} — ${formatDate(booking.checkout)} (${booking.nights}n)</strong></span>
        <span>CONTACT<strong>${esc(booking.customer.phone)}${booking.customer.email ? `<br>${esc(booking.customer.email)}` : ''}</strong></span>
        <span>ESTIMATE<strong>${money(booking.estimatedTotal)} (${money(booking.quotedNightlyRate)}/night)</strong></span>
      </div>

      ${booking.message ? `<div class="booking-message">“${esc(booking.message)}”</div>` : ''}

      ${(showQuickConfirm || showQuickAdvance || showQuickDecline) ? `
        <div class="booking-quick-actions">
          ${showQuickAdvance ? `<button type="button" class="btn-quick-advance quick-action" data-status="awaiting_advance">Mark Awaiting Advance</button>` : ''}
          ${showQuickConfirm ? `<button type="button" class="btn-quick-confirm quick-action" data-status="confirmed">Confirm Booking</button>` : ''}
          ${showQuickDecline ? `<button type="button" class="btn-quick-decline quick-action" data-status="declined">Decline</button>` : ''}
        </div>
      ` : ''}

      <div class="booking-controls">
        <label>Status
          <select class="booking-status">
            ${statuses.map(s => `<option value="${s}" ${booking.status === s ? 'selected' : ''}>${statusLabel(s)}</option>`).join('')}
          </select>
        </label>
        <label>Internal notes
          <textarea class="booking-note" rows="1" placeholder="Add private host notes…">${esc(booking.adminNotes || '')}</textarea>
        </label>
        <button type="button" class="admin-button save-booking">Save Update</button>
      </div>
    </article>
  `;
}

async function updateBookingStatus(id, status, adminNotes, button) {
  if (button) button.disabled = true;
  try {
    await api(`/api/admin/bookings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNotes })
    });
    flash(`Booking updated to ${statusLabel(status)}.`);
    await refreshAll();
  } catch (error) {
    flash(error.message, true);
    if (button) button.disabled = false;
  }
}

function renderBookings() {
  const filter = document.querySelector('#booking-filter').value;
  const query = (document.querySelector('#booking-search')?.value || '').trim().toLowerCase();

  const visible = bookings.filter(b => {
    if (filter !== 'all' && b.status !== filter) return false;
    if (!query) return true;
    const haystack = [
      b.reference,
      b.propertyName,
      b.customer?.name,
      b.customer?.phone,
      b.customer?.email
    ].join(' ').toLowerCase();
    return haystack.includes(query);
  });

  const countEl = document.querySelector('#bookings-shown-count');
  if (countEl) countEl.textContent = `(${visible.length})`;

  const listEl = document.querySelector('#booking-list');
  listEl.innerHTML = visible.length
    ? `<div class="booking-list">${visible.map(bookingCard).join('')}</div>`
    : '<div class="empty-state">No booking requests match this filter.</div>';

  listEl.querySelectorAll('.save-booking').forEach(button => {
    button.addEventListener('click', () => {
      const card = button.closest('.booking-card');
      updateBookingStatus(
        card.dataset.id,
        card.querySelector('.booking-status').value,
        card.querySelector('.booking-note').value,
        button
      );
    });
  });

  listEl.querySelectorAll('.quick-action').forEach(button => {
    button.addEventListener('click', () => {
      const card = button.closest('.booking-card');
      updateBookingStatus(
        card.dataset.id,
        button.dataset.status,
        card.querySelector('.booking-note').value,
        button
      );
    });
  });
}

document.querySelector('#booking-filter').addEventListener('change', renderBookings);
document.querySelector('#booking-search')?.addEventListener('input', renderBookings);

/* Render Properties */
const ICON_OPTIONS = {
  features: [
    ['bedroom', 'Bedroom'], ['bed', 'Bed'], ['bath', 'Bathroom'], ['door', 'Entrance'],
    ['patio', 'Patio / Deck'], ['garden', 'Garden'], ['pool', 'Pool'], ['hottub', 'Hot tub'], ['check', 'Other']
  ],
  amenities: [
    ['water', 'Hot water'], ['shampoo', 'Shampoo'], ['ac', 'Air conditioning'], ['heating', 'Heating'],
    ['wifi', 'Wi-Fi'], ['kitchen', 'Kitchen'], ['coffee', 'Coffee maker'], ['fridge', 'Refrigerator'],
    ['oven', 'Oven'], ['stove', 'Stove'], ['dishes', 'Dishes'], ['bed', 'Linens / Pillows'],
    ['dryer', 'Hair dryer'], ['iron', 'Iron'], ['door', 'Private entrance'], ['patio', 'Patio / Balcony'],
    ['garden', 'Garden / Yard'], ['parking', 'Parking'], ['grill', 'BBQ grill'], ['pool', 'Pool'],
    ['hottub', 'Hot tub'], ['shield', 'Long-term / Safe'], ['smoke', 'Smoke detector'], ['detector', 'CO detector'], ['check', 'Other']
  ],
  rules: [
    ['pets', 'Pets'], ['no-smoking', 'No smoking'], ['no-parties', 'No parties'],
    ['children', 'Children'], ['infant', 'Infants'], ['quiet', 'Quiet hours'], ['shield', 'Policy'], ['check', 'Other']
  ]
};

function specRowHtml(kind, item = { label: '', icon: 'check', detail: '' }) {
  const opts = ICON_OPTIONS[kind] || ICON_OPTIONS.amenities;
  return `
    <div class="spec-edit-row ${kind === 'rules' ? 'has-detail' : ''}">
      <input type="text" class="spec-label-input" value="${esc(item.label || '')}" placeholder="Label (e.g., Hot tub)" maxlength="100" required>
      <select class="spec-icon-select" aria-label="Icon">
        ${opts.map(([val, text]) => `<option value="${val}" ${item.icon === val ? 'selected' : ''}>${text}</option>`).join('')}
      </select>
      <button type="button" class="spec-delete-btn" aria-label="Delete item" title="Delete">×</button>
      ${kind === 'rules' ? `<input type="text" class="spec-detail-input" value="${esc(item.detail || '')}" placeholder="Optional details note…" maxlength="400">` : ''}
    </div>
  `;
}

function renderProperties() {
  document.querySelector('#property-list').innerHTML = properties.map(property => {
    const features = property.features || [];
    const amenities = property.amenities || [];
    const rules = property.houseRules || [];
    return `
      <article class="property-admin-card" data-id="${esc(property.id)}">
        <div class="property-card-media">
          <img src="${esc(property.hero)}" alt="${esc(property.name)}">
          <span class="property-status-badge ${property.published ? '' : 'draft'}">
            ${property.published ? 'Published' : 'Unpublished'}
          </span>
        </div>
        <div class="property-admin-copy">
          <h3>${esc(property.name)}</h3>
          <p class="property-meta-sub">${esc(property.location)} · ${property.bedrooms} bed · ${property.bathrooms} bath</p>
          <form class="property-edit">
            <label class="full-span">Listing Name
              <input name="name" value="${esc(property.name)}" maxlength="120" required>
            </label>
            <label class="full-span">Description
              <textarea name="description" maxlength="2000" rows="3">${esc(property.description)}</textarea>
            </label>
            <label>Nightly Rate (USD)
              <input name="nightlyRate" type="number" min="1" max="50000" value="${property.nightlyRate}" required>
            </label>
            <label>Max Guests
              <input name="capacity" type="number" min="1" max="30" value="${property.capacity}" required>
            </label>
            <label class="published-field">
              <input name="published" type="checkbox" ${property.published ? 'checked' : ''}>
              <span>Published on public website</span>
            </label>

            <details class="admin-spec-group full-span">
              <summary>Property Features (<span class="spec-count">${features.length}</span>)</summary>
              <div class="spec-rows" data-kind="features">
                ${features.map(f => specRowHtml('features', f)).join('')}
              </div>
              <button type="button" class="btn-outline btn-sm add-spec-btn" data-kind="features">+ Add Feature</button>
            </details>

            <details class="admin-spec-group full-span">
              <summary>Amenities (<span class="spec-count">${amenities.length}</span>)</summary>
              <div class="spec-rows" data-kind="amenities">
                ${amenities.map(a => specRowHtml('amenities', a)).join('')}
              </div>
              <button type="button" class="btn-outline btn-sm add-spec-btn" data-kind="amenities">+ Add Amenity</button>
            </details>

            <details class="admin-spec-group full-span">
              <summary>House Rules (<span class="spec-count">${rules.length}</span>)</summary>
              <div class="spec-rows" data-kind="rules">
                ${rules.map(r => specRowHtml('rules', r)).join('')}
              </div>
              <button type="button" class="btn-outline btn-sm add-spec-btn" data-kind="rules">+ Add House Rule</button>
            </details>

            <button class="admin-button" type="submit">Save Listing Changes</button>
          </form>
          <p class="demo-label">
            ${property.demoRate ? 'Sample nightly rate' : 'Owner-set nightly rate'} · ${property.demoCapacity ? 'sample capacity' : 'owner-set capacity'}
          </p>
        </div>
      </article>
    `;
  }).join('');

  document.querySelectorAll('.property-admin-card').forEach(card => {
    const syncCount = group => {
      const countEl = group.querySelector('.spec-count');
      if (countEl) countEl.textContent = group.querySelectorAll('.spec-edit-row').length;
    };

    card.addEventListener('click', e => {
      const addBtn = e.target.closest('.add-spec-btn');
      if (addBtn) {
        const group = addBtn.closest('.admin-spec-group');
        const rows = group.querySelector('.spec-rows');
        rows.insertAdjacentHTML('beforeend', specRowHtml(addBtn.dataset.kind));
        syncCount(group);
        rows.lastElementChild?.querySelector('.spec-label-input')?.focus();
        return;
      }
      const delBtn = e.target.closest('.spec-delete-btn');
      if (delBtn) {
        const group = delBtn.closest('.admin-spec-group');
        delBtn.closest('.spec-edit-row')?.remove();
        syncCount(group);
      }
    });
  });

  document.querySelectorAll('.property-edit').forEach(form => {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const card = form.closest('.property-admin-card');
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;

      const collectList = kind => {
        return [...form.querySelectorAll(`.spec-rows[data-kind="${kind}"] .spec-edit-row`)]
          .map(row => {
            const label = row.querySelector('.spec-label-input')?.value.trim() || '';
            if (!label) return null;
            const icon = row.querySelector('.spec-icon-select')?.value || 'check';
            const item = { label, icon };
            if (kind === 'rules') item.detail = row.querySelector('.spec-detail-input')?.value.trim() || '';
            return item;
          })
          .filter(Boolean);
      };

      try {
        const property = properties.find(item => item.id === card.dataset.id);
        const changes = {
          name: form.elements.name.value,
          description: form.elements.description.value,
          published: form.elements.published.checked,
          features: collectList('features'),
          amenities: collectList('amenities'),
          houseRules: collectList('rules')
        };
        if (Number(form.elements.nightlyRate.value) !== property.nightlyRate) {
          changes.nightlyRate = Number(form.elements.nightlyRate.value);
        }
        if (Number(form.elements.capacity.value) !== property.capacity) {
          changes.capacity = Number(form.elements.capacity.value);
        }
        await api(`/api/admin/properties/${encodeURIComponent(card.dataset.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(changes)
        });
        flash('Property listing, features, amenities, and rules saved.');
        await refreshAll();
      } catch (error) {
        flash(error.message, true);
        submit.disabled = false;
      }
    });
  });
}

/* Availability Calendar & Blocks */
function fillPropertyChoices() {
  const blockSelect = document.querySelector('#block-property-select');
  const calSelect = document.querySelector('#calendar-property-select');
  const currentBlockVal = blockSelect?.value;
  const currentCalVal = calSelect?.value;

  const optionsHtml = properties.map(p => `<option value="${esc(p.id)}">${esc(p.shortName || p.name)}</option>`).join('');
  if (blockSelect) {
    blockSelect.innerHTML = optionsHtml;
    if (currentBlockVal && properties.some(p => p.id === currentBlockVal)) blockSelect.value = currentBlockVal;
  }
  if (calSelect) {
    calSelect.innerHTML = optionsHtml;
    if (currentCalVal && properties.some(p => p.id === currentCalVal)) calSelect.value = currentCalVal;
  }
}

function renderCalendar() {
  const calGrid = document.querySelector('#calendar-grid');
  const monthLabel = document.querySelector('#calendar-month-label');
  const calSelect = document.querySelector('#calendar-property-select');
  if (!calGrid || !calSelect || !properties.length) return;

  const propertyId = calSelect.value || properties[0].id;
  const monthStart = new Date(calYear, calMonth, 1);
  monthLabel.textContent = monthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const firstDow = monthStart.getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayIso = new Intl.DateTimeFormat('en-CA').format(new Date());

  const confirmedForProp = bookings.filter(b => b.propertyId === propertyId && b.status === 'confirmed');
  const blocksForProp = blocks.filter(b => b.propertyId === propertyId);

  const dows = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let html = dows.map(d => `<div class="cal-dow">${d}</div>`).join('');

  for (let i = 0; i < firstDow; i++) {
    html += '<div class="cal-day empty"></div>';
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = isoDate(calYear, calMonth, day);
    const booked = confirmedForProp.find(b => iso >= b.checkin && iso < b.checkout);
    const blocked = blocksForProp.find(b => iso >= b.start && iso < b.end);
    const isPast = iso < todayIso;
    const isToday = iso === todayIso;
    const isSelected = iso === calSelectionStart;

    const classes = ['cal-day'];
    if (isPast) classes.push('past');
    if (isToday) classes.push('today');
    if (booked) classes.push('booked');
    else if (blocked) classes.push('blocked');
    if (isSelected) classes.push('selected');

    let tag = '';
    let title = iso;
    if (booked) {
      tag = booked.customer?.name || booked.reference;
      title = `Confirmed: ${booked.customer?.name} (${booked.reference})`;
    } else if (blocked) {
      tag = blocked.note || 'Blocked';
      title = `Blocked: ${blocked.note || 'Owner blocked'}`;
    }

    html += `
      <button type="button" class="${classes.join(' ')}" data-date="${iso}" title="${esc(title)}">
        <span class="cal-num">${day}</span>
        ${tag ? `<span class="cal-tag">${esc(tag)}</span>` : ''}
      </button>
    `;
  }

  calGrid.innerHTML = html;

  calGrid.querySelectorAll('.cal-day[data-date]').forEach(btn => {
    btn.addEventListener('click', () => {
      const clicked = btn.dataset.date;
      const startInput = document.querySelector('#block-start');
      const endInput = document.querySelector('#block-end');
      const blockProp = document.querySelector('#block-property-select');
      if (blockProp) blockProp.value = propertyId;

      if (!calSelectionStart || clicked <= calSelectionStart) {
        calSelectionStart = clicked;
        if (startInput) startInput.value = clicked;
        if (endInput) endInput.value = '';
      } else {
        if (startInput) startInput.value = calSelectionStart;
        if (endInput) endInput.value = clicked;
        calSelectionStart = '';
      }
      renderCalendar();
    });
  });
}

document.querySelector('#calendar-property-select')?.addEventListener('change', () => {
  calSelectionStart = '';
  renderCalendar();
});
document.querySelector('#cal-prev')?.addEventListener('click', () => {
  calMonth -= 1;
  if (calMonth < 0) { calMonth = 11; calYear -= 1; }
  renderCalendar();
});
document.querySelector('#cal-next')?.addEventListener('click', () => {
  calMonth += 1;
  if (calMonth > 11) { calMonth = 0; calYear += 1; }
  renderCalendar();
});
document.querySelector('#cal-today')?.addEventListener('click', () => {
  const t = new Date();
  calYear = t.getFullYear();
  calMonth = t.getMonth();
  renderCalendar();
});

function renderBlocks() {
  const list = document.querySelector('#block-list');
  list.innerHTML = blocks.length
    ? `<div class="block-list">${blocks.map(block => `
        <div class="block-row" data-id="${esc(block.id)}">
          <div class="block-row-info">
            <strong>${esc(block.propertyName)}</strong>
            <span>${formatDate(block.start)} — ${formatDate(block.end)} · ${esc(block.note || 'Owner blocked')}</span>
          </div>
          <button type="button" class="remove-block">Unblock</button>
        </div>
      `).join('')}</div>`
    : '<div class="empty-state">No manually blocked dates.</div>';

  list.querySelectorAll('.remove-block').forEach(button => {
    button.addEventListener('click', async () => {
      const row = button.closest('.block-row');
      button.disabled = true;
      try {
        await api(`/api/admin/blocks/${encodeURIComponent(row.dataset.id)}`, { method: 'DELETE' });
        flash('Dates unblocked and available again.');
        await refreshAll();
      } catch (error) {
        flash(error.message, true);
        button.disabled = false;
      }
    });
  });
}

document.querySelector('#block-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await api('/api/admin/blocks', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form).entries()))
    });
    form.reset();
    calSelectionStart = '';
    flash('Dates blocked successfully.');
    await refreshAll();
  } catch (error) {
    flash(error.message, true);
  } finally {
    button.disabled = false;
  }
});

/* Initial Session Check */
api('/api/session')
  .then(({ authenticated, csrfToken: token }) => {
    if (authenticated) {
      csrfToken = token || '';
      enterDashboard();
    } else {
      exitToLogin();
    }
  })
  .catch(() => {
    exitToLogin();
  });

setInterval(() => {
  if (!dashboard.hidden) refreshAll();
}, 30000);
