const grid = document.querySelector('#stay-grid');
const stayDialog = document.querySelector('#stay-dialog');
const requestDialog = document.querySelector('#request-dialog');
const searchForm = document.querySelector('#search-form');
const searchFeedback = document.querySelector('#search-feedback');
const searchReset = document.querySelector('#search-reset');
const quickStaySelect = document.querySelector('#quick-stay-select');
const siteHeader = document.querySelector('#site-header');
const scrollProgress = document.querySelector('#scroll-progress');
const ambientCursor = document.querySelector('#ambient-cursor');
const cursorLabel = ambientCursor?.querySelector('.cursor-label');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

let stays = [];
let unavailableRanges = [];
let selectedStay = null;
let activePhoto = 0;

let activeFilters = {
  category: 'all',
  checkin: '',
  checkout: '',
  guests: 1
};

document.querySelector('#year').textContent = new Date().getFullYear();

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function nextDay(value) {
  const d = new Date(`${value}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDate(value) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

/* =========================================
   CINEMATIC MOTION ENGINE
   ========================================= */
function initMotionEngine() {
  // 1. Scroll-triggered reveals
  const revealTargets = document.querySelectorAll('.reveal-up, .reveal-mask');
  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    revealTargets.forEach(el => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    revealTargets.forEach(el => revealObserver.observe(el));
  }

  // 2. Animated stat counters
  const counters = document.querySelectorAll('.counter');
  function animateCounter(el) {
    if (el.dataset.counted) return;
    el.dataset.counted = '1';
    const target = parseFloat(el.dataset.target || '0');
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const suffix = el.dataset.suffix || '';
    if (prefersReducedMotion) {
      el.textContent = `${target.toFixed(decimals)}${suffix}`;
      return;
    }
    const duration = 1200;
    const start = performance.now();
    function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = `${(target * eased).toFixed(decimals)}${suffix}`;
      if (progress < 1) requestAnimationFrame(tick);
      else el.textContent = `${target.toFixed(decimals)}${suffix}`;
    }
    requestAnimationFrame(tick);
  }

  if ('IntersectionObserver' in window) {
    const counterObs = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.4 });
    counters.forEach(c => counterObs.observe(c));
  } else {
    counters.forEach(animateCounter);
  }

  // 3. Header scroll state, progress bar, parallax & active section spy
  const sections = ['stays', 'categories', 'highlights', 'story', 'reviews', 'faq', 'contact']
    .map(id => document.getElementById(id))
    .filter(Boolean);
  const navLinks = document.querySelectorAll('.main-nav a[data-nav]');
  const parallaxEls = document.querySelectorAll('[data-parallax]');

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      siteHeader?.classList.toggle('scrolled', y > 36);

      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollProgress && docHeight > 0) {
        scrollProgress.style.transform = `scaleX(${Math.min(Math.max(y / docHeight, 0), 1)})`;
      }

      if (!prefersReducedMotion) {
        parallaxEls.forEach(el => {
          const speed = parseFloat(el.dataset.parallax || '0');
          const rect = el.getBoundingClientRect();
          const offset = (rect.top - window.innerHeight / 2) * speed;
          el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
        });
      }

      let currentId = '';
      for (const sec of sections) {
        if (sec.getBoundingClientRect().top <= 160) currentId = sec.id;
      }
      navLinks.forEach(link => {
        link.classList.toggle('active', link.dataset.nav === currentId);
      });

      ticking = false;
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // 4. Magnetic buttons & 3D tilt (desktop fine pointer only)
  if (hasFinePointer && !prefersReducedMotion) {
    bindInteractiveEffects(document);
    initAmbientCursor();
  }
}

function bindInteractiveEffects(root) {
  if (!hasFinePointer || prefersReducedMotion) return;

  root.querySelectorAll('.magnetic').forEach(btn => {
    if (btn.dataset.magBound) return;
    btn.dataset.magBound = '1';
    btn.addEventListener('mousemove', e => {
      const rect = btn.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.18;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.18;
      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = 'translate3d(0, 0, 0)';
    });
  });

  root.querySelectorAll('.tilt-card').forEach(card => {
    if (card.dataset.tiltBound) return;
    card.dataset.tiltBound = '1';
    card.addEventListener('mousemove', e => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-y * 4.5).toFixed(2)}deg) rotateY(${(x * 4.5).toFixed(2)}deg) translateY(-3px)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
}

function initAmbientCursor() {
  if (!ambientCursor) return;
  let cx = -100;
  let cy = -100;
  let tx = -100;
  let ty = -100;

  document.addEventListener('mousemove', e => {
    tx = e.clientX;
    ty = e.clientY;
    ambientCursor.classList.add('visible');

    const target = e.target.closest('[data-cursor]');
    if (target) {
      ambientCursor.classList.add('expanded');
      if (cursorLabel) cursorLabel.textContent = target.dataset.cursor || 'View';
    } else {
      ambientCursor.classList.remove('expanded');
      if (cursorLabel) cursorLabel.textContent = '';
    }
  });

  document.addEventListener('mouseleave', () => {
    ambientCursor.classList.remove('visible');
  });

  function renderCursor() {
    cx += (tx - cx) * 0.18;
    cy += (ty - cy) * 0.18;
    const size = ambientCursor.classList.contains('expanded') ? 34 : 12;
    ambientCursor.style.transform = `translate3d(${(cx - size).toFixed(1)}px, ${(cy - size).toFixed(1)}px, 0)`;
    requestAnimationFrame(renderCursor);
  }
  requestAnimationFrame(renderCursor);
}

/* =========================================
   LISTINGS, SEARCH & AVAILABILITY
   ========================================= */
function hasConflict(propertyId, checkin, checkout) {
  if (!checkin || !checkout || checkout <= checkin) return null;
  return unavailableRanges.find(r => r.propertyId === propertyId && checkin < r.end && r.start < checkout) || null;
}

function renderListings() {
  const { category, checkin, checkout, guests } = activeFilters;
  const hasDates = Boolean(checkin && checkout && checkout > checkin);

  const filtered = stays.filter(stay => {
    if (category !== 'all' && !stay.category.toUpperCase().includes(category.toUpperCase())) return false;
    if (guests > 1 && stay.capacity < guests) return false;
    return true;
  });

  if (!filtered.length) {
    grid.innerHTML = '<p class="load-error">No stays match your selected filters. Try adjusting your guest count or category.</p>';
    return;
  }

  grid.innerHTML = filtered.map((stay, index) => {
    const conflict = hasDates ? hasConflict(stay.id, checkin, checkout) : null;
    const availBadge = hasDates
      ? `<span class="card-avail-badge ${conflict ? 'unavailable' : 'available'}">${conflict ? 'Dates Unavailable' : 'Available'}</span>`
      : '';

    return `
      <article class="stay-card tilt-card reveal-up is-visible" data-id="${escapeHtml(stay.id)}">
        <div class="card-image" role="button" tabindex="0" data-cursor="Explore" aria-label="View details for ${escapeHtml(stay.name)}">
          <img src="${stay.hero}" alt="${escapeHtml(stay.name)}" loading="${index > 1 ? 'lazy' : 'eager'}">
          <span class="card-number">0${index + 1} / 0${filtered.length}</span>
          ${availBadge}
        </div>
        <div class="card-info">
          <div class="card-topline">
            <span class="card-kind">${escapeHtml(stay.category)}</span>
            ${stay.rating ? `<span class="card-rating">★ ${stay.rating} (${stay.reviews})</span>` : '<span class="card-rating">Group Retreat</span>'}
          </div>
          <h3 class="card-title-trigger">${escapeHtml(stay.name)}</h3>
          <p class="card-specs">${stay.bedrooms} ${stay.bedrooms === 1 ? 'bedroom' : 'bedrooms'} · ${stay.bathrooms} ${stay.bathrooms === 1 ? 'bath' : 'baths'} · Up to ${stay.capacity} guests${stay.demoCapacity ? ' (demo)' : ''}</p>
          <p class="card-excerpt">${escapeHtml(stay.description)}</p>
          <div class="card-tags">
            ${(stay.tags || []).slice(0, 3).map(tag => `<span class="card-tag">${escapeHtml(tag)}</span>`).join('')}
          </div>
          <div class="card-footer">
            <p class="card-price">$${stay.nightlyRate} <span>/ night${stay.demoRate ? ' · demo' : ''}</span></p>
            <div class="card-btn-group">
              <button type="button" class="button button-outline view-details-btn">Details</button>
              <button type="button" class="button button-dark request-stay-btn magnetic">Request</button>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join('');

  bindInteractiveEffects(grid);
}

function populateQuickSelect() {
  if (!quickStaySelect) return;
  quickStaySelect.innerHTML = stays.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.shortName || s.name)} ($${s.nightlyRate}/night)</option>`).join('');
}

const minToday = todayIso();
if (searchForm) {
  const checkinEl = searchForm.elements.checkin;
  const checkoutEl = searchForm.elements.checkout;
  checkinEl.min = minToday;
  checkoutEl.min = nextDay(minToday);

  checkinEl.addEventListener('change', () => {
    if (checkinEl.value) {
      checkoutEl.min = nextDay(checkinEl.value);
      if (checkoutEl.value && checkoutEl.value <= checkinEl.value) checkoutEl.value = '';
    }
  });

  searchForm.addEventListener('submit', async event => {
    event.preventDefault();
    activeFilters = {
      category: searchForm.elements.category.value,
      checkin: checkinEl.value,
      checkout: checkoutEl.value,
      guests: Number(searchForm.elements.guests.value) || 1
    };

    if (activeFilters.checkin && activeFilters.checkout && activeFilters.checkout <= activeFilters.checkin) {
      searchFeedback.textContent = 'Check-out date must be after check-in date.';
      searchFeedback.hidden = false;
      return;
    }

    try {
      const availData = await api('/api/availability');
      unavailableRanges = availData.unavailable || [];
    } catch {
      // Fallback to existing state
    }

    renderListings();
    searchReset.hidden = false;

    const parts = [];
    if (activeFilters.category !== 'all') parts.push(activeFilters.category.toLowerCase());
    if (activeFilters.guests > 1) parts.push(`${activeFilters.guests}+ guests`);
    if (activeFilters.checkin && activeFilters.checkout) parts.push(`${formatDate(activeFilters.checkin)} – ${formatDate(activeFilters.checkout)}`);
    searchFeedback.textContent = parts.length ? `Showing stays filtered by: ${parts.join(' · ')}` : 'Showing all 4 stays.';
    searchFeedback.hidden = false;
    document.querySelector('#stays')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  searchReset.addEventListener('click', () => {
    searchForm.reset();
    activeFilters = { category: 'all', checkin: '', checkout: '', guests: 1 };
    searchReset.hidden = true;
    searchFeedback.hidden = true;
    renderListings();
  });
}

document.querySelectorAll('[data-filter-cat]').forEach(btn => {
  btn.addEventListener('click', () => {
    const cat = btn.dataset.filterCat;
    if (searchForm) searchForm.elements.category.value = cat;
    activeFilters.category = cat;
    if (searchReset) searchReset.hidden = false;
    if (searchFeedback) {
      searchFeedback.textContent = `Showing stays filtered by: ${cat.toLowerCase()}`;
      searchFeedback.hidden = false;
    }
    renderListings();
    document.querySelector('#stays')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});

/* =========================================
   MODALS: PROPERTY DETAILS & BOOKING REQUEST
   ========================================= */
function iconSvg(key) {
  const k = String(key || 'check').toLowerCase();
  const paths = {
    bedroom: '<path d="M4 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M2 21h20M12 12h.01"/>',
    bed: '<path d="M3 7v11m18-4v4M3 14h18v-3a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2Zm3-4V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v3m2 0V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v3"/>',
    bath: '<path d="M4 12h16a1 1 0 0 1 1 1v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5v-2a1 1 0 0 1 1-1Zm3 0V6a2 2 0 0 1 2-2h1"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>',
    ac: '<path d="M12 2v20M4.93 4.93l14.14 14.14M2 12h20M19.07 4.93 4.93 19.07"/>',
    heating: '<path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0Z"/>',
    kitchen: '<path d="M6 13h12l-1 7H7l-1-7Zm-2-3h16M9 10V7a3 3 0 0 1 6 0v3"/>',
    coffee: '<path d="M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8Zm3-4v2m4-2v2m4-2v2"/>',
    fridge: '<path d="M5 3h14v18H5V3Zm0 7h14M9 6v2m0 5v3"/>',
    oven: '<path d="M4 4h16v16H4V4Zm3 4h10v8H7V8Zm2-2h.01M12 6h.01M15 6h.01"/>',
    stove: '<path d="M4 6h16v14H4V6Zm3 4a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm6 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z"/>',
    dishes: '<path d="M7 3v18M4 3v6a3 3 0 0 0 6 0V3m7 0v18m0-12a3 3 0 0 0 3-3V3"/>',
    water: '<path d="M12 2.7s6 6.8 6 11.3a6 6 0 1 1-12 0C6 9.5 12 2.7 12 2.7Z"/>',
    shampoo: '<path d="M9 6h6v14H9V6Zm1-3h4v3h-4V3Zm2 0V1"/>',
    door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M4 21h16M14 12h.01"/>',
    patio: '<path d="M3 12h18M5 12v8m14-8v8M9 12v8m6-8v8M4 8h16"/>',
    garden: '<path d="M12 22v-9m0 0c-3.5 0-6-2.5-6-6 3.5 0 6 2.5 6 6Zm0 0c3.5 0 6-2.5 6-6-3.5 0-6 2.5-6 6Z"/>',
    parking: '<circle cx="12" cy="12" r="9"/><path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3"/>',
    grill: '<path d="M5 10a7 7 0 0 0 14 0H5Zm3 6-2 5m10-5 2 5M10 5V3m4 2V3"/>',
    smoke: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    detector: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="12" cy="12" r="3"/>',
    pool: '<path d="M2 16c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M2 20c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M6 12V6a2 2 0 0 1 4 0v6m4 0V6a2 2 0 0 1 4 0v6"/>',
    hottub: '<path d="M3 13h18v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-5Zm4-5c0 1.5 1 2 1 3m4-4c0 1.5 1 2 1 3m4-3c0 1.5 1 2 1 3"/>',
    dryer: '<path d="M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-4 4v5m-2 0h4"/>',
    iron: '<path d="M3 17h18l-2-6H8a5 5 0 0 0-5 5v1Z"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6l-8-3Z"/>',
    pets: '<circle cx="7" cy="8" r="1.5"/><circle cx="12" cy="6" r="1.5"/><circle cx="17" cy="8" r="1.5"/><path d="M7.5 16.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4c0 1.4-1.2 2.5-2.5 2.5h-4c-1.3 0-2.5-1.1-2.5-2.5Z"/>',
    'no-smoking': '<circle cx="12" cy="12" r="9"/><path d="m5 5 14 14M7 13h7m3 0h1"/>',
    'no-parties': '<circle cx="12" cy="12" r="9"/><path d="m5 5 14 14M9 15l6-6"/>',
    children: '<circle cx="9" cy="8" r="2.5"/><circle cx="16" cy="9" r="2"/><path d="M4 19a5 5 0 0 1 10 0m2 0a4 4 0 0 1 4-4"/>',
    infant: '<circle cx="12" cy="9" r="4"/><path d="M7 19a5 5 0 0 1 10 0"/>',
    quiet: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>'
  };
  return `<svg class="spec-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[k] || paths.check}</svg>`;
}

function openStay(id) {
  selectedStay = stays.find(stay => stay.id === id);
  if (!selectedStay) return;
  activePhoto = 0;
  renderStayDetails();
  stayDialog.showModal();
}

function renderStayDetails() {
  const photos = selectedStay.photos || [selectedStay.hero];
  const index = Math.min(activePhoto, Math.max(photos.length - 1, 0));
  const minDate = todayIso();
  const features = selectedStay.features || [];
  const amenities = selectedStay.amenities || [];
  const houseRules = selectedStay.houseRules || [];
  const initialAmenitiesLimit = 12;

  document.querySelector('#dialog-content').innerHTML = `
    <div class="detail-layout">
      <div class="detail-gallery-wrap">
        <div class="detail-gallery">
          <img src="${photos[index] || selectedStay.hero}" alt="${escapeHtml(selectedStay.name)}, photo ${index + 1}">
          <span class="gallery-count">${String(index + 1).padStart(2, '0')} / ${String(photos.length).padStart(2, '0')}</span>
          <button type="button" class="gallery-control gallery-prev" aria-label="Previous photo" ${photos.length < 2 ? 'hidden' : ''}>←</button>
          <button type="button" class="gallery-control gallery-next" aria-label="Next photo" ${photos.length < 2 ? 'hidden' : ''}>→</button>
        </div>
        ${photos.length > 1 ? `
          <div class="gallery-thumbs">
            ${photos.map((src, i) => `
              <button type="button" class="gallery-thumb ${i === index ? 'active' : ''}" data-photo-index="${i}" aria-label="View photo ${i + 1}">
                <img src="${src}" alt="" loading="lazy">
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <div class="detail-copy">
        <p class="eyebrow"><span class="eyebrow-line"></span> ${escapeHtml(selectedStay.category)}</p>
        <h2>${escapeHtml(selectedStay.name)}</h2>
        <p class="detail-location">${escapeHtml(selectedStay.location)} · ${selectedStay.bedrooms} bed · ${selectedStay.bathrooms} bath · Sleeps up to ${selectedStay.capacity}${selectedStay.demoCapacity ? ' (demo)' : ''}</p>
        <p>${escapeHtml(selectedStay.description)}</p>

        <div class="detail-divider"></div>
        <div class="detail-facts">
          ${(selectedStay.tags || []).map(tag => `<span>✳ ${escapeHtml(tag)}</span>`).join('')}
        </div>
        <div class="detail-divider"></div>

        <div class="detail-estimator">
          <div class="estimator-inputs">
            <label>Check-in
              <input type="date" id="modal-checkin" min="${minDate}" value="${escapeHtml(activeFilters.checkin)}">
            </label>
            <label>Check-out
              <input type="date" id="modal-checkout" min="${activeFilters.checkin ? nextDay(activeFilters.checkin) : nextDay(minDate)}" value="${escapeHtml(activeFilters.checkout)}">
            </label>
          </div>
          <div class="estimator-status" id="modal-avail-status">
            <strong>$${selectedStay.nightlyRate} / night</strong>${selectedStay.demoRate ? ' (demo rate)' : ''} · Select dates to check availability &amp; total.
          </div>
        </div>

        <button type="button" class="button button-dark request-open" style="width:100%">Request These Dates <span>→</span></button>
      </div>
    </div>

    ${(features.length || amenities.length || houseRules.length) ? `
      <div class="detail-specs-wrap">
        ${features.length ? `
          <section class="spec-section">
            <h3>Property features</h3>
            <div class="features-grid">
              ${features.map(f => `
                <div class="feature-item">
                  ${iconSvg(f.icon)}
                  <span>${escapeHtml(f.label)}</span>
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}

        ${amenities.length ? `
          <section class="spec-section">
            <h3>Amenities</h3>
            <div class="amenities-grid" id="modal-amenities-grid">
              ${amenities.map((a, i) => `
                <div class="amenity-item ${i >= initialAmenitiesLimit ? 'extra-amenity' : ''}" ${i >= initialAmenitiesLimit ? 'hidden' : ''}>
                  ${iconSvg(a.icon)}
                  <span>${escapeHtml(a.label)}</span>
                </div>
              `).join('')}
            </div>
            ${amenities.length > initialAmenitiesLimit ? `
              <button type="button" class="spec-toggle-btn" id="toggle-amenities-btn">Show all ${amenities.length} amenities</button>
            ` : ''}
          </section>
        ` : ''}

        ${houseRules.length ? `
          <section class="spec-section">
            <h3>House rules</h3>
            <div class="rules-grid">
              ${houseRules.map((r, i) => `
                <div class="rule-item">
                  <div class="rule-head">
                    ${iconSvg(r.icon)}
                    <span>${escapeHtml(r.label)}</span>
                  </div>
                  ${r.detail ? `
                    <button type="button" class="rule-detail-toggle" data-rule-idx="${i}">More details</button>
                    <p class="rule-detail-box" id="rule-detail-${i}" hidden>${escapeHtml(r.detail)}</p>
                  ` : ''}
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}
      </div>
    ` : ''}
  `;

  document.querySelector('#toggle-amenities-btn')?.addEventListener('click', e => {
    const btn = e.currentTarget;
    const extras = document.querySelectorAll('#modal-amenities-grid .extra-amenity');
    const showingAll = btn.dataset.expanded === '1';
    extras.forEach(el => { el.hidden = showingAll; });
    btn.dataset.expanded = showingAll ? '0' : '1';
    btn.textContent = showingAll ? `Show all ${amenities.length} amenities` : 'Show less';
  });

  document.querySelectorAll('.rule-detail-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const box = document.querySelector(`#rule-detail-${btn.dataset.ruleIdx}`);
      if (!box) return;
      const isHidden = box.hidden;
      box.hidden = !isHidden;
      btn.textContent = isHidden ? 'Less details' : 'More details';
    });
  });

  document.querySelector('.gallery-prev')?.addEventListener('click', () => {
    activePhoto = (activePhoto - 1 + photos.length) % photos.length;
    renderStayDetails();
  });
  document.querySelector('.gallery-next')?.addEventListener('click', () => {
    activePhoto = (activePhoto + 1) % photos.length;
    renderStayDetails();
  });
  document.querySelectorAll('.gallery-thumb').forEach(btn => {
    btn.addEventListener('click', () => {
      activePhoto = Number(btn.dataset.photoIndex);
      renderStayDetails();
    });
  });

  const modalIn = document.querySelector('#modal-checkin');
  const modalOut = document.querySelector('#modal-checkout');
  const statusEl = document.querySelector('#modal-avail-status');

  async function checkModalAvailability() {
    const ci = modalIn.value;
    const co = modalOut.value;
    if (!ci || !co || co <= ci) {
      statusEl.className = 'estimator-status';
      statusEl.innerHTML = `<strong>$${selectedStay.nightlyRate} / night</strong>${selectedStay.demoRate ? ' (demo rate)' : ''} · Select valid check-in and check-out dates.`;
      return;
    }
    try {
      const data = await api(`/api/properties?propertyId=${encodeURIComponent(selectedStay.id)}&checkin=${encodeURIComponent(ci)}&checkout=${encodeURIComponent(co)}`);
      const av = data.availability;
      if (av?.available) {
        statusEl.className = 'estimator-status ok';
        statusEl.innerHTML = `<strong>Available!</strong> ${av.nights} ${av.nights === 1 ? 'night' : 'nights'} · Estimated total: <strong>$${av.estimate}</strong>${av.demoRate ? ' (demo rate)' : ''}`;
      } else {
        statusEl.className = 'estimator-status bad';
        statusEl.textContent = av?.reason === 'blocked'
          ? 'Those dates are currently blocked by the host. Please try different dates.'
          : 'Those dates overlap a confirmed reservation. Please try different dates.';
      }
    } catch (err) {
      statusEl.className = 'estimator-status bad';
      statusEl.textContent = err.message;
    }
  }

  modalIn.addEventListener('change', () => {
    if (modalIn.value) {
      modalOut.min = nextDay(modalIn.value);
      if (modalOut.value && modalOut.value <= modalIn.value) modalOut.value = '';
    }
    checkModalAvailability();
  });
  modalOut.addEventListener('change', checkModalAvailability);
  if (modalIn.value && modalOut.value) checkModalAvailability();

  document.querySelector('.request-open')?.addEventListener('click', () => {
    const chosenIn = modalIn.value || activeFilters.checkin;
    const chosenOut = modalOut.value || activeFilters.checkout;
    stayDialog.close();
    openRequest(selectedStay, chosenIn, chosenOut);
  });
}

function openRequest(stay, prefillIn = activeFilters.checkin, prefillOut = activeFilters.checkout) {
  selectedStay = stay;
  renderRequestForm(prefillIn, prefillOut);
  requestDialog.showModal();
}

function renderRequestForm(prefillIn = '', prefillOut = '') {
  const minDate = todayIso();
  const initialGuests = Math.min(activeFilters.guests || 1, selectedStay.capacity);

  document.querySelector('#request-content').innerHTML = `
    <div class="request-inner">
      <p class="eyebrow"><span class="eyebrow-line"></span> A NOTE TO YOUR HOST</p>
      <h2>Ask about <em>${escapeHtml(selectedStay.shortName || selectedStay.name)}.</em></h2>
      <p>Send your preferred dates and contact details to Marlena. She will check availability and follow up with the final rate and advance payment details.</p>

      <form class="request-form" id="enquiry-form">
        <input name="propertyId" type="hidden" value="${escapeHtml(selectedStay.id)}">
        <label>Check-in
          <input name="checkin" type="date" min="${minDate}" value="${escapeHtml(prefillIn)}" required>
        </label>
        <label>Check-out
          <input name="checkout" type="date" min="${prefillIn ? nextDay(prefillIn) : nextDay(minDate)}" value="${escapeHtml(prefillOut)}" required>
        </label>
        <label>Guests
          <select name="guests" required>
            ${Array.from({ length: selectedStay.capacity }, (_, i) => `
              <option value="${i + 1}" ${i + 1 === initialGuests ? 'selected' : ''}>${i + 1} ${i === 0 ? 'guest' : 'guests'}</option>
            `).join('')}
          </select>
          <span class="field-note">Max ${selectedStay.capacity}${selectedStay.demoCapacity ? ' · demo capacity' : ''}</span>
        </label>
        <label>Your Name
          <input name="name" autocomplete="name" placeholder="Full name" required maxlength="100">
        </label>
        <label class="wide">Mobile Number
          <input name="phone" type="tel" autocomplete="tel" placeholder="+1 (555) 000-0000" required maxlength="30">
        </label>
        <label class="wide">Email Address <span>(optional)</span>
          <input name="email" type="email" autocomplete="email" placeholder="you@example.com" maxlength="150">
        </label>
        <label class="wide">Message for Marlena <span>(optional)</span>
          <textarea name="message" maxlength="1500" placeholder="Share arrival time or any questions…"></textarea>
        </label>

        <div class="wide estimate" id="live-estimate" hidden></div>
        <div class="wide request-footnote">This is a booking request, not a confirmed reservation. No payment is charged online.</div>
        <div class="wide form-error" role="alert" hidden></div>

        <button class="button button-dark wide" type="submit">Send Booking Request <span>→</span></button>
      </form>
    </div>
  `;

  const form = document.querySelector('#enquiry-form');
  const checkinEl = form.elements.checkin;
  const checkoutEl = form.elements.checkout;
  const estimateBox = document.querySelector('#live-estimate');

  function updateEstimate() {
    if (checkinEl.value && checkoutEl.value && checkoutEl.value > checkinEl.value) {
      const nights = Math.round((Date.parse(`${checkoutEl.value}T00:00:00Z`) - Date.parse(`${checkinEl.value}T00:00:00Z`)) / 86400000);
      estimateBox.textContent = `Estimated total: $${nights * selectedStay.nightlyRate} for ${nights} ${nights === 1 ? 'night' : 'nights'}${selectedStay.demoRate ? ' (demo rate)' : ''}`;
      estimateBox.hidden = false;
    } else {
      estimateBox.hidden = true;
    }
  }

  checkinEl.addEventListener('change', () => {
    checkoutEl.min = checkinEl.value ? nextDay(checkinEl.value) : nextDay(minDate);
    if (checkoutEl.value && checkoutEl.value <= checkinEl.value) checkoutEl.value = '';
    updateEstimate();
  });
  checkoutEl.addEventListener('change', updateEstimate);
  updateEstimate();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const errorBox = form.querySelector('.form-error');
    errorBox.hidden = true;

    if (checkoutEl.value <= checkinEl.value) {
      errorBox.textContent = 'Check-out date must be after check-in date.';
      errorBox.hidden = false;
      return;
    }

    button.disabled = true;
    button.textContent = 'Sending request…';
    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      const result = await api('/api/bookings', { method: 'POST', body: JSON.stringify(payload) });
      renderConfirmation(result);
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
      button.disabled = false;
      button.innerHTML = 'Send Booking Request <span>→</span>';
    }
  });
}

function renderConfirmation(result) {
  document.querySelector('#request-content').innerHTML = `
    <div class="request-result">
      <div class="result-icon">✳</div>
      <p class="eyebrow" style="justify-content:center">REQUEST RECEIVED · ${escapeHtml(result.reference)}</p>
      <h2>Thank you for reaching out.</h2>
      <p>Your request for <strong>${escapeHtml(result.property)}</strong> from ${formatDate(result.checkin)} to ${formatDate(result.checkout)} is now with Marlena. It is currently <strong>pending review</strong>—not yet a confirmed reservation.</p>
      <p class="estimate">Estimated total: $${result.estimatedTotal} for ${result.nights} ${result.nights === 1 ? 'night' : 'nights'}${result.demoRate ? ' · demo rate' : ''}</p>
      <button type="button" class="button button-dark result-close">Back to the Stays <span>→</span></button>
    </div>
  `;
  document.querySelector('.result-close').addEventListener('click', () => requestDialog.close());
}

/* Card & Dialog Event Listeners */
grid.addEventListener('click', event => {
  const card = event.target.closest('.stay-card');
  if (!card) return;
  const stay = stays.find(s => s.id === card.dataset.id);
  if (!stay) return;

  if (event.target.closest('.request-stay-btn')) {
    openRequest(stay);
  } else if (event.target.closest('.view-details-btn, .card-image, .card-title-trigger')) {
    openStay(stay.id);
  }
});

grid.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.card-image')) {
    event.preventDefault();
    const card = event.target.closest('.stay-card');
    if (card) openStay(card.dataset.id);
  }
});

document.querySelector('#quick-request-btn')?.addEventListener('click', () => {
  const stay = stays.find(s => s.id === quickStaySelect?.value) || stays[0];
  if (stay) openRequest(stay);
});

document.querySelectorAll('.dialog-close').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
});

/* Mobile Navigation */
const menuToggle = document.querySelector('#menu-toggle');
const mainNav = document.querySelector('#main-nav');
menuToggle?.addEventListener('click', () => {
  const open = mainNav.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(open));
});
document.querySelectorAll('.main-nav a').forEach(link => {
  link.addEventListener('click', () => {
    mainNav.classList.remove('open');
    menuToggle?.setAttribute('aria-expanded', 'false');
  });
});

/* Boot */
initMotionEngine();
Promise.all([api('/api/properties'), api('/api/availability').catch(() => ({ unavailable: [] }))])
  .then(([propData, availData]) => {
    stays = propData.properties || [];
    unavailableRanges = availData.unavailable || [];
    renderListings();
    populateQuickSelect();
  })
  .catch(() => {
    grid.innerHTML = '<p class="load-error">The property list is unavailable right now. Please refresh the page.</p>';
  });
